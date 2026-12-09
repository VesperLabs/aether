import Phaser from "phaser";
import { getOneWayLatency } from "@/client/net/latency";
import { playAudio } from "@/client/audio/play-audio";
import { isBallSpell, tumbleStart } from "./ball-sheet";
import { takeHeldBall } from "./ball-in-hand";
import { getAngleFromDirection, type Point } from "@/rules/world";
import type { Player } from "./player";
import { toTint } from "./tint";
import { endOnDeath } from "./end-on-death";
import { addSpellLight } from "./lights";
import { PunchBurst } from "./punch-burst";
import { SwingArc } from "./swing-arc";
import { SwingDebug } from "./swing-debug";
import { takeNockedArrow } from "./nocked-arrow";
import { droopSpentArrow, endSpentShot } from "./spell-ending";
import { followFlight, hasStoppedOnSomeone } from "./spell-stop";
import { distanceFlown, flyRicocheting, rollWithFlight, spinTurn } from "./spell-ricochet";
import { lightShot } from "./shot-element";
import { swingColor } from "./swing-element";
import { addFuseBomb } from "./fuse-bomb";
import { trackLyingSpell } from "./struck-spells";
import { getShotIcon } from "@/rules/combat";
import {
  getMeleeSwing,
  getSpell,
  getSpellArea,
  getSpellShape,
  getSpellFlight,
  isSpellExpired,
  isSwingClockwise,
  planSwing,
  getSwingVisibleMs,
  ridesCaster,
  usesLeftHand,
  usesRightHand,
  getSpawnPoint,
} from "@/rules/spells";
import { HAND_REACH, WEAPON_GRIP, getWeaponTip } from "@/content";
const Sprite = Phaser.GameObjects.Sprite;
const BLANK_TEXTURE = "human-blank";
/** A shot leaving a drawn bow is drawn from the nocked arrow, sliding onto its real path over this long, ms. */
const NOCK_BLEND_MS = 120;
/** A flying spell's shadow: its sprite in black, this see-through. */
const SHADOW_ALPHA = 0.12;

/** Which way a weapon's art points, in degrees on screen, from its tip. */
function getBladeDegrees(texture: string | undefined) {
  const tip = getWeaponTip(texture);
  return Phaser.Math.RadToDeg(Math.atan2(tip.y - WEAPON_GRIP.y, tip.x - WEAPON_GRIP.x));
}

/** What a spell is cast from: an ability's details, or the plain attack of a swing. */
export interface SpellArgs {
  id?: string | null;
  caster: Player;
  spellName: string;
  action?: string;
  castAngle?: number;
  rank?: number;
  /** Where it left its caster, when the server says (they may have moved since). */
  spawnPoint?: Point;
  /** How long ago it was cast, in ms: it starts that far along (see `sync/effects`). */
  ageMs?: number;
  /** A shot whose pierce went off: how many foes it goes on through. */
  pierces?: number;
}

export class Spell extends Phaser.GameObjects.Container {
  /** Takes its light back out of the light map. */
  declare removeLight?: () => void;
  declare body: Phaser.Physics.Arcade.Body;
  declare id: string | null | undefined;
  declare spawnPoint: Point;
  declare caster: Player;
  declare spellName: string;
  declare spellState: { spawnTime: number; isExpired: boolean };
  declare velocityX: number;
  declare velocityY: number;
  declare spell: Phaser.GameObjects.Sprite;
  declare isMeleeAttack: boolean;
  /** Drawn under the caster, over the world, or (a punch) just over the caster. */
  declare layer: "below" | "above" | "ground" | "aboveCaster";
  declare maxVisibleTime: number;
  declare bodySize: number;
  declare maxDistance: number;
  declare action: string;
  declare stickToCaster: boolean;
  declare ageMs: number;
  /** Where the sprite starts off its real path (from the nocked arrow), shrinking to nothing. */
  declare nockOffset?: Point;
  /** A faint black copy of the sprite on the ground below it (`look.shadow`). */
  declare shadow?: Phaser.GameObjects.Sprite;
  /** How far below the sprite the ground is: from the caster's body centre down to its feet. */
  declare shadowDrop: number;
  /** Ran out of range or time and is playing its ending; no longer moved or checked. */
  declare isEnding?: boolean;
  /** Banks off walls (`ricochet`): flown by `spell-ricochet.ts`, not the physics body. */
  declare ricochet?: { depth: number; bounciness?: number };
  declare groundOffset: number;
  declare travelled: number;
  /** Which way the sprite is turned flying level, before an arrow dips at the end. */
  declare flightTurn: number;
  constructor(
    scene: Phaser.Scene,
    { id, caster, spellName, action, castAngle = 0, rank = 1, ...rest }: SpellArgs,
  ) {
    const spawnPoint =
      rest.spawnPoint ?? getSpawnPoint(getSpell(spellName), caster, caster.direction);
    super(scene, spawnPoint.x, spawnPoint.y);

    this.spawnPoint = spawnPoint;
    this.ageMs = rest.ageMs ?? 0;
    this.id = id;
    this.scene = scene;
    this.caster = caster;
    this.spellName = spellName;
    this.spellState = {
      spawnTime: Date.now(),
      isExpired: false,
    };
    this.velocityX = 0;
    this.velocityY = 0;
    this.spell = scene.add.existing(new Sprite(scene, 0, 0, BLANK_TEXTURE, 0));

    const spell = getSpell(spellName);
    const { delivery, look } = spell;
    const shape = getSpellShape(spell, rank);

    this.isMeleeAttack = delivery.type === "swing";
    this.ricochet = spell.ricochet;
    this.groundOffset = -caster.bodyCenterY;
    this.travelled = 0;
    this.stickToCaster = ridesCaster(spell);
    this.layer = look.layer;
    this.maxVisibleTime = this.isMeleeAttack
      ? getSwingVisibleMs(shape.visibleMs, action ?? "attack_right", (count) =>
          caster.getSwingPoseMs(count),
        )
      : shape.visibleMs;
    this.bodySize = shape.size;
    this.maxDistance = shape.maxDistance;
    this.action = action ?? "attack_right";
    this.spell.setTint(toTint(look.tint ?? "0xFFFFFF"));
    if (look.light) this.removeLight = addSpellLight(this, look.light);

    scene.physics.add.existing(this);
    scene.events.on("update", this.update, this);
    scene.events.once("shutdown", this.destroy, this);

    this.body.setCircle(this?.bodySize, -this?.bodySize, -this?.bodySize);

    if (this.isMeleeAttack) {
      const isLeft = usesLeftHand(this.action);
      const isRight = usesRightHand(this.action);
      /* npcs without attack animations use neither hand: they still swing, at body reach */
      const hand = isLeft && !isRight ? "handLeft" : "handRight";
      /* Characters without attack animations swing no weapon: their arc is their body's reach */
      const isWielded = isLeft || isRight;
      /* Non-humans count as armed, so this is a human's empty hand */
      const isPunching = isWielded && !caster.hasWeapon();
      const isUppercut = caster.visibleEquipment?.[hand]?.base === "fist";
      const bladeDegrees = getBladeDegrees(caster.visibleEquipment?.[hand]?.texture);
      const reach = caster.getWeaponRange(hand);
      const plan = this.planCasterSwing(hand, isPunching, isUppercut);
      /* The physics debug view shows the wedge the server sweeps, not the unused physics body */
      this.body.debugShowBody = false;
      if (scene.physics.world.drawDebug) {
        new SwingDebug(scene, plan, caster, Math.max(this.maxVisibleTime, plan.sweepMs));
      }
      /* A fist is in front of the body, unlike a blade's arc, which sweeps behind it */
      if (isPunching) this.layer = "aboveCaster";
      /* The hand, relative to this spell, which follows the caster's body centre */
      const getHand = () => ({ x: caster[hand].x, y: caster[hand].y - caster.bodyCenterY });
      const facing = getAngleFromDirection(caster?.direction);
      const color = swingColor(look, caster, hand, this.maxVisibleTime);
      const swing = isPunching
        ? new PunchBurst(scene, { fist: getHand, facing, color, duration: this.maxVisibleTime })
        : new SwingArc(scene, {
            /* Drawn along the blade, to its tip; the hit reaches the weapon's range from the body */
            reach:
              isWielded && caster.visibleEquipment?.[hand]?.stats?.range
                ? reach - HAND_REACH
                : reach,
            /* Turns around the hand holding the weapon */
            pivot: isWielded ? getHand : undefined,
            facing,
            /* The same turn the server sweeps its hit along */
            clockwise: isSwingClockwise(caster?.direction, this.action, isUppercut),
            wielder: isWielded ? { character: caster, hand, artDegrees: bladeDegrees } : undefined,
            color,
            duration: this.maxVisibleTime,
          });
      this.add(swing);
    } else {
      this.setScale(shape.scale);
    }

    const flight = getSpellFlight(spell, castAngle, this.action, (hand) =>
      caster.getWeaponRange(hand),
    );
    if (flight) {
      ({ x: this.velocityX, y: this.velocityY } = flight.velocity);
      this.maxDistance = flight.maxDistance;
    }
    const icon = look.sprite && "icon" in look.sprite ? look.sprite.icon : undefined;
    if (icon) this.spell.setTexture("icons", getShotIcon(caster, spellName, icon));
    if (look.sprite && "animation" in look.sprite)
      this.spell.play({ key: look.sprite.animation, startFrame: tumbleStart(spellName) });
    /* Projectiles face where they fly; icon art points up and to the right */
    if (flight && look.upright) this.spell.setFlipX(Math.cos(castAngle) < 0);
    else if (flight) {
      const iconTurn = look.sprite && "icon" in look.sprite ? Math.PI / 4 : 0;
      this.spell.setRotation(castAngle + iconTurn);
    }
    const area = getSpellArea(spell, rank);
    if (area.kind === "oval") this.body.setSize(area.halfWidth * 2, area.halfHeight * 2);
    if (area.kind === "oval") this.body.setOffset(-area.halfWidth, -area.halfHeight);
    if (area.kind === "oval") this.y = this.caster.y + 6;

    trackLyingSpell(this, spell);
    addFuseBomb(this, spell, this.maxVisibleTime, this.ageMs);
    if (look.fades) {
      scene.tweens.add({
        targets: this.spell,
        props: { alpha: { value: 0, ease: "Power4" } },
        duration: this.maxVisibleTime,
      });
    }

    this.flightTurn = this.spell.rotation;
    if (look.shadow && flight) this.addShadow();
    this.add(this.spell);
    if (flight && !this.stickToCaster && !isBallSpell(spellName)) lightShot(this);
    /* Followed by the server's id, which its hits name (see `shot-impact`) */
    if (flight && !this.stickToCaster) followFlight(this, { id, pierces: rest.pierces });
    /* Spells riding their caster (a lunge, a buff) end when the caster dies */
    if (this.stickToCaster) endOnDeath(caster, this);
    this.catchUpToServer();
    if (flight && !this.stickToCaster) this.leaveFromNock();
    this.adjustSpellPosition();
    playAudio({ scene, audioKey: look.sound ?? null, caster });
  }
  /**
   * The swing as the server plans it (`planSwing`): its arc is drawn as far out as it hits.
   */
  planCasterSwing(hand: "handLeft" | "handRight", isPunching: boolean, isUppercut: boolean) {
    const { caster } = this;
    const swing = getMeleeSwing(
      {
        y: caster.y,
        bodyCenterY: caster.bodyCenterY,
        direction: caster.direction,
        race: caster.profile?.race,
      },
      this.action,
      (side) => caster.getWeaponRange(side),
    );
    const plan = planSwing({
      direction: caster.direction,
      action: this.action,
      race: caster.profile?.race,
      reach: caster.getWeaponRange(hand),
      hasWeaponRange: !!caster.visibleEquipment?.[hand]?.stats?.range,
      isPunching,
      isUppercut,
      isEmptyHand: !caster.visibleEquipment?.[hand],
      bodyPivotY: swing.y - caster.y,
      bodyCenterY: caster.bodyCenterY,
      scale: caster.profile?.scale ?? 1,
      visibleMs: this.maxVisibleTime,
    });
    return plan;
  }
  /**
   * Someone else's projectile left the server about half a ping ago (plus its age, for one already
   * flying when we walked in), so start it that far along its flight. Otherwise it is drawn behind
   * where it really is and seems to hit from afar.
   */
  catchUpToServer() {
    if ((this.caster.isHero && !this.ageMs) || this.stickToCaster) return;
    if (!this.velocityX && !this.velocityY) return;
    const leadMs = getOneWayLatency() + this.ageMs;
    if (!flyRicocheting(this, leadMs / 1000)) {
      this.x += (this.velocityX * leadMs) / 1000;
      this.y += (this.velocityY * leadMs) / 1000;
    }
    this.spellState.spawnTime -= leadMs;
  }
  /** Copies the sprite as it is now (texture, frame, turn, scale) into a black shadow on the ground. */
  addShadow() {
    this.shadowDrop = -this.caster.bodyCenterY;
    this.shadow = new Sprite(
      this.scene,
      0,
      this.shadowDrop,
      this.spell.texture.key,
      this.spell.frame.name,
    )
      .setRotation(this.spell.rotation)
      .setScale(this.spell.scaleX, this.spell.scaleY)
      .setTint(0x000000)
      .setAlpha(SHADOW_ALPHA);
    this.add(this.shadow);
  }
  /** A shot starts where it was held: the bow's own shot on its string, a ball in the hand. */
  leaveFromNock() {
    const nock = isBallSpell(this.spellName)
      ? takeHeldBall(this.caster)
      : this.spellName === "attack-ranged" && takeNockedArrow(this.caster);
    if (!nock) return;
    this.nockOffset = { x: (nock.x - this.x) / this.scaleX, y: (nock.y - this.y) / this.scaleY };
    this.spell.setPosition(this.nockOffset.x, this.nockOffset.y);
    this.shadow?.setPosition(this.nockOffset.x, this.shadowDrop + this.nockOffset.y);
  }
  update(_time?: number, delta = 0) {
    if (this.isEnding) return;
    /* A ricochet flies by the rules, so it banks where the server's does */
    if (!this.stickToCaster && flyRicocheting(this, delta / 1000)) rollWithFlight(this);
    this.spellState.isExpired = isSpellExpired({
      maxDistance: this.maxDistance,
      distanceFromSpawn: distanceFlown(this),
      spawnTime: this.spellState.spawnTime,
      lifetime: this.maxVisibleTime,
      now: Date.now(),
    });
    if (!this.scene) return this.destroy();
    if (this.spellState.isExpired) return this.end();
    /* A spell riding its caster that was removed ends with it, not where it was */
    if (this.stickToCaster && !this.caster?.active) return this.destroy();
    /* One that doesn't pierce goes no further than whoever it stopped on */
    if (!this.stickToCaster && hasStoppedOnSomeone(this)) return this.destroy();
    this.adjustSpellPosition();
    this.blendFromNock();
    this.droop(delta);
  }
  /** How much longer it flies, ms: until its range or its lifetime runs out, whichever is first. */
  msLeft() {
    const speed = Math.hypot(this.velocityX, this.velocityY);
    const age = Date.now() - this.spellState.spawnTime;
    const byTime = this.maxVisibleTime - age;
    if (!speed || !this.maxDistance) return byTime;
    const byRange = ((this.maxDistance - distanceFlown(this)) / speed) * 1000;
    return Math.min(byTime, byRange);
  }
  /** An arrow comes down onto its shadow as its flight ends (see spell-ending.ts). */
  droop(delta = 0) {
    this.flightTurn += spinTurn(this, delta);
    if (!this.shadow) return;
    droopSpentArrow(this, {
      msLeft: this.msLeft(),
      y: this.spell.y,
      turn: this.flightTurn,
      shadowY: this.shadow.y,
      shadowAlpha: SHADOW_ALPHA,
    });
  }
  /** A flying shot that's spent ends gently (see spell-ending.ts); anything else just goes. */
  end() {
    const isFlying = !this.stickToCaster && (this.velocityX || this.velocityY);
    if (!isFlying) return this.destroy();
    this.isEnding = true;
    this.nockOffset = undefined;
    this.scene.physics.world.disable(this);
    const rolls = getSpell(this.spellName).look.spent === "rolls";
    endSpentShot(this, () => this.destroy(), { rolls });
  }
  blendFromNock() {
    if (!this.nockOffset) {
      /* Level again each frame, for an arrow's droop to dip from */
      if (this.shadow) this.spell.y = 0;
      return;
    }
    const left = 1 - Math.min(1, (Date.now() - this.spellState.spawnTime) / NOCK_BLEND_MS);
    this.spell.setPosition(this.nockOffset.x * left, this.nockOffset.y * left);
    this.shadow?.setPosition(this.spell.x, this.shadowDrop + this.spell.y);
    if (!left) this.nockOffset = undefined;
  }
  adjustSpellPosition() {
    if (this.layer === "below") this.setDepth(this.caster.depth - 20);
    if (this.layer === "aboveCaster") this.setDepth(this.caster.depth + 1);
    if (this.layer === "above") this.setDepth(100 + this.y + this.bodySize);
    if (this.layer === "ground") this.setDepth(100 + this.y);
    if (this.stickToCaster) {
      this.x = this.caster.x + this.caster.rig.x;
      this.y = this.caster.y + this.caster.bodyCenterY + this.caster.rig.y;
      return;
    }
    /* A ricochet is flown by the rules (see `update`), not the body */
    if (this.ricochet) this.body.setVelocity(0, 0);
    else this.body.setVelocity(this.velocityX, this.velocityY);
  }
  destroy() {
    this.removeLight?.();
    if (this.scene) this.scene.events.off("update", this.update, this);
    if (this.scene) this.scene.physics.world.disable(this);
    super.destroy();
  }
}
