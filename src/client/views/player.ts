import { followHabitat, pulseShadow } from "./shadow";
import type { Habitat } from "@/rules/movement";
import Phaser from "phaser";
import { getBody } from "@/content";
import { leaveWater, updateWading } from "./wading";
import { updateFootprints } from "./footprints";
import { updateNockedArrow } from "./nocked-arrow";
import { updateReadyGlint } from "./ready-glint";
import type { FullCharacterWire } from "@/network";
import type { BuffCharacterWire } from "@/network/sync";
import { findHealOverTimeBuff } from "@/rules/buffs";
import type { SceneMain } from "@/client/scenes/main-scene";
import { Character, type CharacterArgs } from "./character";
import type { AbilitySlot } from "@/rules/spells";
import { doAttack, doCast, doGrab, type AttackArgs, type CastArgs } from "./player-actions";
import { fadeStealth } from "./player-stealth";
import { CHARACTER_DIED } from "./end-on-death";
import { applyDodge } from "./player-dodge";
import { fadeBar } from "./overhead-bars";
import { applyAppearance, createSpriteLayers } from "./player-layers";
import { applyHit, type HitEffect } from "./player-hit";
import { toTint } from "./tint";
import type { Bubble } from "./bubble";
import { showCharge, stepCastBar, type CastBar } from "./cast-bar";
import type { HpBar } from "./hp-bar";
import type { CaptureBall } from "./capture-ball";
import type { StunStars } from "./stun-stars";
import type { WeaponSprite } from "./weapon-sprite";
import type { Crosshair } from "@/client/input/crosshair";
import { playPoisonTick } from "./poison-bubbles";
import { playBleedTick } from "./blood-drops";
import { playBurnTick } from "./burn-flames";
import { updateUserName } from "./player-name";
import { checkIsFlash, drawFrame, hackFrameRates, updateCurrentSpeed } from "./player-animation";
const BLANK_TEXTURE = "human-blank";

/** Status flags the server raises for one regen tick (poison, bleed, burn, regen buff). */
const REGEN_FLAGS = ["doBuffPoison", "doBuffBleed", "doBuffBurn", "doHpBuffRegen"] as const;

type Sprite = Phaser.GameObjects.Sprite;

/** The part of a character that changes with its buffs. */
type BuffUpdate = BuffCharacterWire | FullCharacterWire;

export class Player extends Character {
  declare scene: SceneMain;
  /** NPCs only: attacks on sight. */
  aggressive?: boolean;
  /** NPCs only: players can talk to it. */
  talks?: boolean;
  /** NPCs only: a boss, its name in `BOSS_NAME_TINT`. */
  boss?: boolean;
  /** `air`: flies, so water and snow leave it alone. */
  habitat?: Habitat;
  declare skin: Sprite;
  declare chest: Sprite;
  declare face: Sprite;
  declare whiskers: Sprite;
  declare hair: Sprite;
  declare armor: Sprite;
  declare helmet: Sprite;
  declare boots: Sprite;
  declare gloves: Sprite;
  declare pants: Sprite;
  declare accessory: Sprite;
  /** Humans get an elemental border on their weapons, everything else a plain sprite. */
  declare handLeft: Sprite | WeaponSprite;
  declare handRight: Sprite | WeaponSprite;
  /** The oval at its feet, sized to its body (see `shadow.ts`). */
  declare shadow: Phaser.GameObjects.Image;
  declare bubble: Bubble;
  declare crosshair: Crosshair;
  declare hpBar: HpBar;
  declare castBar: CastBar;
  declare userName: Phaser.GameObjects.BitmapText;
  declare stunStars: StunStars;
  declare captureBall: CaptureBall;
  declare corpse: Sprite;
  /** The body, gear, hands, name and bars: everything that moves together when the body is nudged. */
  declare rig: Phaser.GameObjects.Container;
  declare overheadBars: Phaser.GameObjects.Container;
  declare layerOrderKey?: string; // the direction, shield and drawn bow the rig was last stacked for
  declare talkMenu: Sprite;
  /** The attack frame a cast holds, and until when. A pose only: it locks nothing, unlike a swing. */
  /** The attack pose a cast holds until `until`: a dash's (`isDash`) even while moving. */
  declare castPose?: { action: string; until: number; isDash?: boolean };
  /** A timed spell to start as soon as the hero has stopped: let go of, or a charged one pressed. */
  declare queuedCastSlot?: AbilitySlot;
  /** When `queuedCastSlot` was set, so a cast that never starts can be dropped. */
  declare queuedCastAt?: number;
  /** A charged spell let go before its cast could start: it fires the moment it starts. */
  declare isQueuedCastReleased?: boolean;
  /** The ability key whose press was taken; only letting go of that key uses it. */
  declare pressedAbilitySlot?: AbilitySlot;
  /** A timed spell is counting down. */
  declare isCasting?: boolean;
  /** When this client saw the timed spell start: the moment its bar began to fill. */
  declare castStartedAt?: number;
  constructor(scene: SceneMain, args: CharacterArgs) {
    super(scene, args);
    this.aggressive = (args as { aggressive?: boolean }).aggressive;
    this.talks = (args as { talks?: boolean }).talks;
    this.boss = (args as { boss?: boolean }).boss;
    this.habitat = (args as { habitat?: Habitat }).habitat;

    if (this.hasBuff("stealth")) {
      this.setAlpha(0);
    }

    this.updateData(args);
    this.initSpriteLayers();
    this.drawCharacterFromUserData();
    this.updateHpBar();

    if (this.state.isDead) this.doDeath();
    if (this.hidesName()) this.userName.setVisible(false);
    scene.events.on("update", this.update, this);
    scene.events.once("shutdown", this.destroy, this);
  }
  /** An NPC that neither talks nor leaves a grave (its body's `leavesGrave`). */
  isMob() {
    return this.kind === "npc" && !this.talks && !getBody(this.profile?.race).leavesGrave;
  }
  /** Mobs show their name only in combat or on hover; pets and followers always do. */
  hidesName() {
    return this.isMob() && !this.state?.ownerId;
  }
  /** Regen flags the last status turned on: each is one tick to play. */
  risenRegenFlags = new Set<string>();
  updateState(state: Record<string, unknown> | undefined) {
    if (!state) return;
    const patch = (key: string) => {
      if (state[key] !== undefined) this.state[key] = state[key];
    };
    patch("lockedPlayerId");
    patch("ownerId");
    patch("bubbleMessage");
    /* Which block of its sheet a body with several habitats shows (a bird in the air) */
    patch("habitat");
    /* A regen flag only counts as a tick when it turns on: the server can resend one that stayed
       on (an npc retreating skips its regen) with every other status change */
    this.risenRegenFlags.clear();
    for (const key of REGEN_FLAGS) {
      if (state[key] === true && this.state[key] !== true) this.risenRegenFlags.add(key);
      patch(key);
    }
    patch("buffHealed");
    patch("lastCombat");
    patch("hurtBy");

    if (!this.isHero) {
      patch("lastAngle");
      patch("isAiming");
      patch("isHoldingAttack");
      patch("aimingBall");
    }
  }
  updateData(data: FullCharacterWire) {
    if (data?.peerId !== undefined) this.peerId = data.peerId;
    this.activeItemSlots = data?.activeItemSlots;
    // filter out equipment slotNames that are not in activeItemsSlots array
    this.equipment = data.equipment;
    this.abilities = data?.abilities;
    this.inventory = data?.inventory;
    this.profile = data?.profile;
    this.stats = data?.stats;
    this.offHandStats = data?.offHandStats;
    this.gold = data?.gold;
    this.npcKills = data?.npcKills;
    this.updateSide(data);
    this.quests = data?.quests;
    this.buffs = data?.buffs;
    // update states individually
    this.state.setPieces = data?.state?.setPieces;
    this.updateVisibleEquipment();
  }
  updateBuffData(data: BuffUpdate) {
    this.activeItemSlots = data?.activeItemSlots;
    // Update properties within stats object, excluding hp and mp
    this.buffs = data?.buffs;
    this.stats = data?.stats;
    this.offHandStats = data?.offHandStats;
    this.state.setPieces = data?.state?.setPieces;
    // filter out equipment slotNames that are not in activeItemsSlots array
    this.updateVisibleEquipment();
    this.updateExtas();
  }
  updateExtas() {
    this.drawCharacterFromUserData();
    this.updateHpBar();
  }
  /** Regen effects from the tick flags. The hp/mp totals themselves come with the tick's vitals. */
  doRegen() {
    if (this.risenRegenFlags.has("doBuffPoison")) {
      const poisonBuff = this.getBuff("poison");
      if (poisonBuff) {
        this.takeHit({ type: "hp", amount: -(poisonBuff?.stats?.poisonDamage || 0) });
        playPoisonTick(this);
      }
    }
    if (this.risenRegenFlags.has("doBuffBleed")) {
      const bleedBuff = this.getBuff("bleed");
      if (bleedBuff) {
        this.takeHit({ type: "hp", amount: -(bleedBuff?.stats?.bleedDamage || 0) });
        playBleedTick(this);
      }
    }
    if (this.risenRegenFlags.has("doBuffBurn")) {
      const burnBuff = this.getBuff("burn");
      if (burnBuff) {
        this.takeHit({
          type: "hp",
          amount: -(burnBuff?.stats?.burnDamage || 0),
          elements: ["fire"],
        });
        playBurnTick(this);
      }
    }
    if (this.risenRegenFlags.has("doHpBuffRegen")) {
      /* What the server healed (maybe 0, its fraction carried); holy light only for holy magic */
      const [regenBuff, amount] = [findHealOverTimeBuff(this.buffs), Number(this.state.buffHealed)];
      if (regenBuff && amount > 0)
        this.takeHit({
          type: "hp",
          amount,
          elements: regenBuff.name === "regeneration" ? ["holy"] : undefined,
        });
    }
  }
  initSpriteLayers() {
    createSpriteLayers(this);
  }
  updateUserName() {
    updateUserName(this);
  }
  drawCharacterFromUserData() {
    applyAppearance(this);
    /* Appearance shows hair, face and accessory again; the dead and the away stay hidden */
    if (this.state.isDead) this.setBodyVisible(false);
  }
  /** Whether the hero has the SP for this attack (weapon plus attack-spell cost). */
  doAttack(args: AttackArgs) {
    doAttack(this, args);
  }
  doCast(args: CastArgs) {
    doCast(this, args);
  }
  doGrab() {
    doGrab(this);
  }
  setBubbleMessage() {
    const inputString = this.state.bubbleMessage ?? "";
    const regex = /^0x[0-9A-Fa-f]+/; // Match the color hex at the beginning
    const colorHex = inputString.match(regex)?.[0];
    const remainingString = inputString.replace(regex, "");
    this.bubble.setTint(toTint(colorHex ?? "0xFFFFFF"));
    this.bubble.setMessage(remainingString);
  }
  /** A windup is filling, and (a stealthed player's cast stays hidden from others) it shows. */
  showsWindup() {
    if (!this.castBar.isFilling) return false;
    return this.kind !== "player" || this.isHero || !this.hasBuff("stealth");
  }
  updateHpBar() {
    const { stats } = this;
    const percent = stats?.maxHp > 0 ? stats?.hp / stats?.maxHp : 0;
    this.hpBar.setPercent(percent);
  }
  /** Shows or hides the body layers (not the bars, bubble or corpse). */
  private setBodyVisible(visible: boolean) {
    const layers = [
      this.shadow,
      this.chest,
      this.face,
      this.whiskers,
      this.hair,
      this.accessory,
      this.armor,
      this.helmet,
      this.boots,
      this.gloves,
      this.pants,
      this.handLeft,
      this.handRight,
      this.skin,
    ];
    for (const layer of layers) layer.setVisible(visible);
  }
  doDeath() {
    this.setAlpha(1);
    this.body.setVelocity(0, 0);
    this.state.isDead = true;
    this.state.isAttacking = false;
    this.setBodyVisible(false);
    /* Its update stops now, so the faded part under the waterline would stay behind */
    leaveWater(this);
    this.hpBar.setVisible(false);
    this.bubble.setVisible(false);
    this.castBar.draw(false);
    this.emit(CHARACTER_DIED);
    /* Only players leave a grave; everyone else just dissolves, name and all */
    const leavesGrave = this.kind === "player";
    this.corpse.setVisible(leavesGrave);
    if (!leavesGrave) this.userName.setVisible(false);
    if (this.isHero) window.dispatchEvent(new Event("HERO_DEAD"));
  }
  respawn() {
    this.state.isDead = false;
    this.stats.hp = this.stats.maxHp;
    this.updateHpBar();
    this.setBodyVisible(true);
    this.hpBar.setVisible(false);
    this.corpse.setVisible(false);
    this.drawCharacterFromUserData();
    if (this.isHero) {
      window.dispatchEvent(new Event("HERO_RESPAWN"));
    }
  }
  /** Tints the body. `fill` paints it solid (a white hit frame); otherwise the tint multiplies. */
  doFlashAnimation(color = 0xffffff, fill = false) {
    const mode = fill ? Phaser.TintModes.FILL : Phaser.TintModes.MULTIPLY;
    const layers = [this.hair, this.skin, this.chest, this.armor, this.helmet, this.boots];
    layers.push(this.gloves, this.accessory, this.face, this.whiskers);
    for (const layer of layers) layer.setTint(color).setTintMode(mode);
  }
  showHideNameAndBars() {
    const { state } = this ?? {};
    const now = Date.now();
    if (this.isHero) showCharge(this, now);
    stepCastBar(this.castBar, now);
    /* An NPC locked on to a target is fighting even before anyone hurts it (a companion attacking) */
    const isEngaged = this.kind !== "player" && !!state?.lockedPlayerId;
    const shouldShow = !this.checkOutOfCombat() || isEngaged || state?.isHovering;
    const showsWindup = this.showsWindup() && !state?.isDead;
    /*
     * Each bar shows while it has something to show, then hangs a moment and fades. The hp bar
     * stays up as long as the cast bar does, so the cast bar is always read as the one under it.
     * The cast bar keeps drawing until hidden, so a drained bar fades out empty.
     */
    const { delta } = this.scene.game.loop;
    const hasCastBar = showsWindup || this.castBar.visible;
    fadeBar(this.hpBar, (shouldShow || hasCastBar) && !state?.isDead, delta);
    if (hasCastBar) this.castBar.draw(true);
    fadeBar(this.castBar, showsWindup, delta);
    /* Every frame, so it follows changes like a mob becoming a pet */
    this.userName.setVisible(!this.hidesName() || shouldShow);
  }
  checkDeath() {
    /* Ensures the textures and depth have been updated for death state */
    if (this.state.isDead) {
      if (this.skin.texture.key !== "icons") {
        this.doDeath();
      }
      this.setDepth(100 + this.y);
      return true;
    }
  }
  takeHit(hit: HitEffect, showDamage = true, attacker?: { x: number; y: number }) {
    applyHit(this, hit, showDamage, attacker);
  }
  update() {
    if (this.checkDeath()) return;
    hackFrameRates(this, Math.round(80 + 2500 / (this.currentSpeed + 10)));
    updateCurrentSpeed(this);
    drawFrame(this);
    followHabitat(this);
    pulseShadow(this, this.scene.time.now);
    updateWading(this);
    updateFootprints(this);
    updateNockedArrow(this);
    updateReadyGlint(this);
    applyDodge(this);
    checkIsFlash(this);
    this.showHideNameAndBars();
    this.setBubbleMessage();
    this.setTalkMenu();
    /* By the bottom of the shadow under the feet, where props sort by their base too */
    this.setDepth(100 + this.y + this.shadow.y + this.shadow.displayHeight / 2);
    this.checkAttackReady();
    fadeStealth(this, this.scene.game.loop.delta);
    if (this.isHero) {
      this.checkPotionCooldown();
    }
  }
  //
  playAnim(sprite: Sprite, parts: Array<string | undefined>) {
    let animKey = parts?.join("-");
    /* If a part is missing, clear the texture */
    if (parts?.some((p) => !p)) animKey = `${BLANK_TEXTURE}-${this?.direction}-${this?.action}`;
    /* Otherwise try to play the texture animation */
    const currentKey = sprite?.anims?.currentAnim?.key;
    if (animKey !== currentKey) {
      sprite.play(animKey, true);
    }
  }
  setTalkMenu() {
    const show = !this.state.lockedPlayerId && this.scene.hero?.state.targetNpcId === this.id;
    return this.talkMenu.setVisible(show);
  }
}
