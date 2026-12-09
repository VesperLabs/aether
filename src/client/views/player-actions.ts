import { distanceTo } from "@/rules/world";
import { LUNGE_DURATION } from "@/rules/movement";
import { getCastAction, recordSwing } from "@/rules/combat";
import { getSpinDirection } from "@/client/input/spin-direction";
import type { Player } from "./player";
import { Spell } from "./spell";
import { playAttackLunge } from "./hit-impact";
import { playCastBar, releaseCastBar, stopCastBar } from "./cast-bar";
import { awaitShotId, nextShotKey } from "./shot-impact";
import { awaitLyingSpellId } from "./struck-spells";
import type { LootItem } from "./loot-item";

const PLAYER_GRAB_RANGE = 32;
/** How long an instant cast holds the attack frame, in ms. */
const CAST_POSE_MS = 300;
/** What an attack or a cast needs from the server message that triggered it. */
export interface CastArgs {
  castAngle?: number;
  abilitySlot?: number | string;
  /** The server's id for the shot it loosed: the hero's own instant one is told after (`shotFired`). */
  shotId?: string;
}

export interface AttackArgs extends CastArgs {
  count: number;
  direction?: string;
  /** How many foes the shot pierces: the hero's own is told after (`shotFired`). */
  pierces?: number;
  /** A double strike's second swipe: the server swings it on its own, so it's only drawn. */
  isFollowUp?: boolean;
  /** How long the hero held the charge, sent so the server times it the same (`trustHeldMs`). */
  heldMs?: number;
}

export function doAttack(
  player: Player,
  { count, castAngle, direction, abilitySlot, shotId, pierces, isFollowUp, heldMs }: AttackArgs,
) {
  const { state, isHero } = player;
  const { isDead, isAttacking, isHoldingAttack } = state ?? {};

  if (player?.hasBuff("stun")) return;
  if (isHero && !isFollowUp) {
    if (!player.canAttack() || isDead || isAttacking || !isHoldingAttack) return;
    if (!player.canCastSpell(abilitySlot)) return;
  }

  const { action, spellName } = player.getAttackActionName({ count, abilitySlot });

  Object.assign(state, recordSwing(count === 2 ? 2 : 1, Date.now()));
  if (isHero) {
    window.dispatchEvent(new CustomEvent("HERO_ATTACK_COUNT", { detail: player.getNextSwing() }));
  }
  state.isAttacking = true;
  player.action = action;
  player.direction = direction || player.direction;

  // If we are the hero, need to trigger the socket that we attacked
  const shotKey = isHero && !isFollowUp ? nextShotKey() : undefined;
  if (shotKey !== undefined) {
    player.scene.socket.emit("attack", {
      count,
      direction: player.direction,
      castAngle,
      abilitySlot,
      shotKey,
      heldMs,
    });
  }

  playAttackLunge(player, player.direction);
  // draw our physical animation.
  const shotArgs = { id: shotId, caster: player, spellName, castAngle, action, pierces };
  const shot = new Spell(player.scene, shotArgs);
  player.scene.add.existing(shot);
  if (shotKey !== undefined) awaitShotId(shotKey, shot);
}

/** Holds the cast's attack pose for `ms`; a dash's for just as long as it carries them. */
function holdCastPose(player: Player, ms: number, ability?: Record<string, any>) {
  const action = getCastAction(player, ability?.requirements?.weaponType === "shield");
  const isDash = ability?.spell?.delivery.type === "dash";
  if (action) {
    player.castPose = { action, until: Date.now() + (isDash ? LUNGE_DURATION : ms), isDash };
  }
}

/** A dash going off carries its caster: the hero moves itself, others just leave the trail. */
function startLunge(player: Player, ability: Record<string, any>, castAngle: number | undefined) {
  if (ability.spell?.delivery.type !== "dash") return;
  player.state.lungeAt = Date.now();
  player.state.lungeAngle = castAngle;
  /* Its full length, unless it stops on a foe (see `lungeReachesFoe`) */
  player.state.lungeMs = undefined;
  player.state.lungeSpell = ability.spellName;
}

/**
 * A timed spell began: the bar fills until it lands, or for a charged one, fills and holds full
 * until it is let go. The pose waits for the spell to go off.
 */
export function beginCast(player: Player, castMs: number, isCharged = false) {
  player.isCasting = true;
  player.castStartedAt = Date.now();
  playCastBar(player, castMs, "cast", isCharged);
}

/** Lets go of the hero's charged spell, held as long as its bar showed (a cast not yet started: a tap). */
export function releaseHeroCast(hero: Player) {
  const now = Date.now();
  const heldMs = now - (hero.castStartedAt ?? now);
  hero.scene.socket.emit("releaseCast", { castAngle: hero.state.lastAngle, heldMs });
}

/** The timed spell stopped: landed, its bar is spent; called off, it empties at once. */
export function endCast(player: Player, isLanded = false) {
  player.isCasting = false;
  player.castStartedAt = undefined;
  player.castPose = undefined;
  if (isLanded) releaseCastBar(player);
  else stopCastBar(player);
}

/** A timed spell fired. The server has charged for it, so this only draws it. */
export function landCast(player: Player, args: CastArgs) {
  endCast(player, true);
  /* The aim was faced for the whole cast; once it fires the hero is free to turn */
  drawCastStrike(player, args);
}

/** Draws a timed spell going off, holding the cast pose briefly as it does. */
export function drawCastStrike(player: Player, { abilitySlot, castAngle, shotId }: CastArgs) {
  const ability = player.getAbilityDetails(abilitySlot);
  holdCastPose(player, CAST_POSE_MS, ability);
  /* A charged or timed dash lunges as it lands, as an instant one does */
  startLunge(player, ability, castAngle);
  const args = { ...ability, id: shotId, castAngle, caster: player };
  player.scene.add.existing(new Spell(player.scene, args));
}

export function doCast(player: Player, { abilitySlot, castAngle, shotId }: CastArgs) {
  const { isHero } = player || {};
  const ability = player.getAbilityDetails(abilitySlot);

  const shotKey = isHero ? nextShotKey() : undefined;
  if (isHero) {
    if (!player.canCastSpell(abilitySlot)) return;
    if (player?.hasBuff("stun")) return;
    player.scene.socket.emit("castSpell", { abilitySlot, castAngle, shotKey });
  }
  holdCastPose(player, CAST_POSE_MS, ability);
  startLunge(player, ability, castAngle);

  const shot = new Spell(player.scene, { ...ability, id: shotId, castAngle, caster: player });
  player.scene.add.existing(shot);
  if (shotKey !== undefined) awaitShotId(shotKey, shot);
  if (shotKey !== undefined) awaitLyingSpellId(shotKey, shot);
}

export function doGrab(player: Player) {
  const { scene } = player;
  const loots = (scene.loots?.getChildren?.() ?? []) as LootItem[];

  let closestLoot: LootItem | undefined;
  let closestDistance = Infinity;
  /* Look for the nearest loots */
  loots.forEach((loot) => {
    const distance = distanceTo(loot, player);
    if (distance < closestDistance) {
      closestLoot = loot;
      closestDistance = distance;
    }
  });

  if (closestLoot && closestDistance <= PLAYER_GRAB_RANGE) {
    /* Spin hero toward the loot, send it all the API */
    player.direction = getSpinDirection(player, closestLoot);
    player.scene.socket.emit("grabLoot", {
      lootId: closestLoot?.id,
      direction: player.direction,
    });
  }
}
