import type { AbilitySlot } from "@/rules/spells";
import {
  calculateElementalDamage,
  calculateDrains,
  isBehind,
  isInStealthGrace,
  type ElementalDamages,
  rollAttack,
  rollTriggers,
  getProcScale,
  getShieldBlockHeal,
  SHIELD_BLOCK_BUFF,
  type Hand,
} from "@/rules/combat";
import { isDodgeInvulnerable } from "@/rules/movement";
import {
  breaksCover,
  rollSpellCrit,
  rollSpellDamage,
  strikesWithWeapon,
  type AbilityDetails,
  rollSpellBuff,
} from "@/rules/spells";
import type { ServerCharacter } from "./character";
import { isAlly } from "./allegiance-adapter";

/**
 * Legacy adapters for the pure combat and spell damage rules: roll the dice with the world RNG (`world.rng`),
 * then apply the outcome to the live characters (hp, buffs, aggro, death) in the same order as
 * before. Delete in Phase 4 when entities become plain data.
 *
 */

/**
 * Rolling (and just after), or just after going into stealth: hits miss. Judged at `hitAt`, when
 * the hit landed, for one held back for the victim's lag (see `npc-hits.ts`); else now.
 */
function cannotBeHit(victim: ServerCharacter, hitAt = victim.world.now()) {
  return isDodgeInvulnerable(victim.state, hitAt) || isInStealthGrace(victim.state, hitAt);
}

/** Self or anyone on its side (party, owned NPCs, fellow wild NPCs): holy heals instead of hurts. */
function isAllyOf(attacker: ServerCharacter, victim: ServerCharacter) {
  return attacker === victim || isAlly(attacker.world, attacker, victim);
}

/**
 * A hit caught on a raised shield (the shield block spell): it heals the blocker for what it would
 * have dealt plus its bonus percent on top, and spends the block. Undefined when the victim isn't blocking.
 */
function blockHit(attacker: ServerCharacter, victim: ServerCharacter, damage: number) {
  if (attacker === victim || isAllyOf(attacker, victim)) return undefined;
  if (!victim.hasBuff(SHIELD_BLOCK_BUFF)) return undefined;
  const amount = getShieldBlockHeal(damage, Number(victim.stats.blockHealBonus || 0));
  victim.expireBuff(SHIELD_BLOCK_BUFF);
  victim.modifyStat("hp", amount);
  return [
    { type: "block", amount: 0, from: attacker.id, to: victim.id },
    { type: "hp", amount, from: attacker.id, to: victim.id },
  ] as Array<Hit>;
}

export function applyElementalDamage(eleDamages: ElementalDamages, victim: ServerCharacter) {
  return calculateElementalDamage(eleDamages, victim.stats, victim.world.rng);
}

/** What happens to a victim that took damage: combat flag, dispels, and the mob targeting its attacker. */
function markHurt(attacker: ServerCharacter, victim: ServerCharacter, amount: number) {
  victim.state.lastCombat = victim.world.now();
  victim.dispelBuffsByProperty("dispelInCombat");
  /* The first hit pulls an NPC; after that its threat table decides who it fights. */
  /* Players are filed under their socket id, NPCs under their id. */
  const attackerId = attacker.socketId || attacker.id;
  /* Who last hurt it, for plates: kept even when it doesn't fight back (a bird that flees) */
  victim.state.hurtBy = attackerId;
  if (!victim.state.lockedPlayerId && attacker !== victim) victim.setLockedPlayerId(attackerId);
  victim.world?.events?.emit("characterDamaged", {
    victimId: victim.id,
    attackerId,
    amount,
  });
}

export function applySpellDamage(
  attacker: ServerCharacter,
  victim: ServerCharacter,
  abilityDetails: AbilityDetails | undefined,
  hitAt?: number,
): Array<Hit> {
  if (victim?.state?.isDead) return [];
  if (attacker !== victim && cannotBeHit(victim, hitAt)) {
    return [{ type: "miss", amount: 0, from: attacker.id, to: victim.id }];
  }
  const hits: Array<Hit> = [];
  const {
    effects = {},
    buffs,
    buffChance,
    charge,
  } = abilityDetails ?? ({} as Partial<AbilityDetails>);

  /* A charged cast hits and procs as hard as it was held */
  const rolled = rollSpellDamage(
    effects,
    attacker?.stats,
    victim.stats,
    victim.world.rng,
    charge,
    abilityDetails?.spell?.scalesWith,
  );
  const elements = rolled.elements as Elements[];
  let { eleDamage, holyDamage } = rolled;

  /* The spell's buffs land with it, unless it killed: the dead take no debuffs */
  const addSpellBuffs = () => {
    if (!rollSpellBuff(buffChance, victim.world.rng, charge)) return;
    for (const [name, level] of Object.entries((buffs ?? {}) as Record<string, number>)) {
      hits.push({ type: "buff", from: attacker.id, buffName: name, elements, to: victim.id });
      victim.addBuff({ name, level, caster: attacker, from: abilityDetails?.origin });
    }
  };

  // the spell doesnt do damage,
  if (!Object.entries(effects)?.length) {
    addSpellBuffs();
    return hits;
  }

  // Spell Crits
  const crit = rollSpellCrit({ eleDamage, holyDamage }, attacker.stats, victim.world.rng);
  const { isCritical } = crit;
  eleDamage = crit.eleDamage;
  holyDamage = crit.holyDamage;

  /* Holy heals allies; on enemies it hurts like any other element (ignoring resistances) */
  if (holyDamage > 0 && isAllyOf(attacker, victim)) {
    victim.modifyStat("hp", holyDamage);
    hits.push({
      type: "hp",
      amount: holyDamage,
      elements: ["holy"],
      from: attacker.id,
      to: victim.id,
      isCritical,
    });
  } else if (holyDamage > 0) {
    eleDamage += holyDamage;
    elements.push("holy");
  }
  /* A damaging spell that lands always hurts a little: a 0 would show nothing, like a miss */
  if (!(holyDamage > 0 && isAllyOf(attacker, victim))) eleDamage = Math.max(eleDamage, 1);
  const blocked = eleDamage > 0 ? blockHit(attacker, victim, eleDamage) : undefined;
  if (blocked) return [...hits, ...blocked];
  if (Math.abs(eleDamage) > 0) {
    victim.modifyStat("hp", -eleDamage);
    markHurt(attacker, victim, Math.abs(eleDamage));
    /* Victim killed */
    if (victim.stats.hp <= 0) {
      victim.setDead();
      victim.stats.hp = 0;
      hits.push({
        type: "death",
        amount: -eleDamage,
        elements,
        from: attacker.id,
        to: victim.id,
        isCritical,
      });
      return hits;
    }
    hits.push({
      type: "hp",
      amount: -eleDamage,
      elements,
      from: attacker.id,
      to: victim.id,
      isCritical,
    });
  }

  addSpellBuffs();
  return hits;
}

export function applyAttackDamage(
  attacker: ServerCharacter,
  victim: ServerCharacter,
  abilityDetails: AbilityDetails | undefined,
  hand?: Hand,
  hitAt?: number,
): Array<Hit> {
  if (victim?.state?.isDead) return [];
  if (cannotBeHit(victim, hitAt)) {
    return [{ type: "miss", amount: 0, from: attacker.id, to: victim.id }];
  }

  /* A dual-wielder's left-hand swing uses that weapon's stats, never both weapons' */
  const swingStats = (hand === "handLeft" && attacker.offHandStats) || attacker.stats;
  /* Players and NPCs alike hit as hard as they charged: a charged cast (flame slash) by its hold */
  const charge = abilityDetails?.charge ?? attacker.state.swingCharge;
  /* A readied backstab hits harder from behind */
  const fromBehind = isBehind(attacker, victim);
  const roll = rollAttack(
    swingStats,
    victim.stats,
    abilityDetails?.effects,
    victim.world.rng,
    charge,
    fromBehind,
  );
  if (roll.outcome === "miss") {
    return [{ type: "miss", amount: 0, from: attacker.id, to: victim.id }];
  }
  if (roll.outcome === "block") {
    return [{ type: "block", amount: 0, from: attacker.id, to: victim.id }];
  }
  const { isCritical } = roll;
  /* A readied backstab that landed where it counts: from behind */
  const isBackstab = fromBehind && Number(swingStats.backstabBonus) > 0 ? true : undefined;
  /* A pierced arrow hits each foe past the first with less (see `landPierced`) */
  const share = attacker.state.hitDamageShare ?? 1;
  const totalDamage =
    share < 1 ? Math.max(1, Math.round(roll.totalDamage * share)) : roll.totalDamage;
  const elements = roll.elements as Elements[];
  const blocked = blockHit(attacker, victim, totalDamage);
  if (blocked) return blocked;

  const hits: Array<Hit> = [];
  /* What the hit really took: no more than the victim had left */
  const dealtDamage = Math.min(totalDamage, Math.max(0, victim.stats.hp ?? 0));
  victim.modifyStat("hp", -totalDamage);

  if (totalDamage > 0) markHurt(attacker, victim, totalDamage);
  /* A killing blow procs nothing on the victim: the dead take no buffs or debuffs */
  const isKilled = victim.stats.hp <= 0;

  /* Buffs the attack-spell casts (tackle's stun) land with the hit, as a spell's do */
  const landsBuffs =
    !isKilled && rollSpellBuff(abilityDetails?.buffChance, victim.world.rng, charge);
  for (const [name, level] of Object.entries(
    (landsBuffs ? (abilityDetails?.buffs ?? {}) : {}) as Record<string, number>,
  )) {
    hits.push({ type: "buff", from: attacker.id, buffName: name, elements, to: victim.id });
    victim.addBuff({ name, level, caster: attacker });
  }

  /* Procs on both sides: a tap rarely sets them off, a full charge as written */
  const procScale = getProcScale(charge);
  for (const { name, level, target } of rollTriggers(
    swingStats?.triggers,
    "onAttackHit",
    victim.world.rng,
    procScale,
  )) {
    const to = target === "self" ? attacker : victim;
    if (isKilled && to === victim) continue;
    hits.push({ type: "buff", from: attacker.id, buffName: name, elements, to: to.id });
    to.addBuff({ name, level, caster: attacker });
  }
  /* The victim's onHurt procs roll as written: the attacker's charge is not theirs */
  const victimTriggers = isKilled ? [] : victim?.stats?.triggers;
  for (const { name, level } of rollTriggers(victimTriggers, "onHurt", victim.world.rng)) {
    hits.push({ type: "buff", from: attacker.id, buffName: name, elements, to: victim.id });
    victim.addBuff({ name, level, caster: attacker });
  }

  /* Drained hp and mp flow from the victim to the attacker */
  for (const { resource, amount } of calculateDrains(dealtDamage, swingStats)) {
    attacker.modifyStat(resource, amount);
    hits.push({ type: resource, amount, isDrain: true, from: victim.id, to: attacker.id });
  }

  /* Victim killed */
  if (victim.stats.hp <= 0) {
    victim.setDead();
    victim.stats.hp = 0;
    hits.push({
      type: "death",
      isCritical,
      isBackstab,
      amount: -totalDamage,
      elements,
      from: attacker.id,
      to: victim.id,
    });
    return hits;
  }
  hits.push({
    type: "hp",
    isCritical,
    isBackstab,
    amount: -totalDamage,
    elements,
    from: attacker.id,
    to: victim.id,
  });
  return hits;
}

/**
 * An attack (no ability slot, a melee attack-spell or a lunge) or a spell hitting `victim`. A spell
 * that carries its own `ability` (a thrown item) is never a plain attack, slot or not.
 */
export function applyDamage(
  attacker: ServerCharacter,
  victim: ServerCharacter,
  abilitySlot?: AbilitySlot,
  hand?: Hand,
  ability?: AbilityDetails,
  hitAt?: number,
): Array<Hit> {
  if (victim?.state?.isDead) return [];
  const abilityDetails = ability ?? attacker.getAbilityDetails(abilitySlot);
  const isPlainAttack = !abilitySlot && !ability;
  let hitList: Array<Hit>;
  /* Plain attacks (arrows too) and the spells that swing or dash with the weapon */
  const isWeaponHit = isPlainAttack || strikesWithWeapon(abilityDetails.spell);
  if (isWeaponHit) {
    hitList = applyAttackDamage(attacker, victim, abilityDetails, hand, hitAt);
  } else {
    hitList = applySpellDamage(attacker, victim, abilityDetails, hitAt);
  }
  /* Only an attack spends what an attack spends (stealth): a buff cast on yourself or a friend
   * leaves them, or it would spend itself as it lands */
  if (breaksCover(abilityDetails.spell)) {
    attacker.dispelBuffsByProperty("dispelOnHit");
    if (!isAlly(attacker.world, attacker, victim)) {
      attacker.world.events.emit("characterStruck", {
        attackerId: attacker.id,
        victimId: victim.id,
      });
    }
  }
  /* A readied backstab is spent only by the weapon it readied, never a spell (a shuriken) */
  if (isWeaponHit) attacker.dispelBuffsByProperty("dispelOnWeaponHit");
  return hitList;
}
