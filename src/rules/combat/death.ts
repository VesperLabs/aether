/** A player who dies keeps this share of their experience. */
const DEATH_EXP_KEPT = 0.9;

/** Anyone who dies, player or NPC, drops this share of their gold where they fell. */
const DEATH_GOLD_DROPPED = 0.1;

/** The gold that falls when someone carrying `gold` dies: 10% of it, whole coins. */
export function goldDroppedOnDeath(gold: number | undefined) {
  return gold && gold > 0 ? Math.floor(gold * DEATH_GOLD_DROPPED) : 0;
}

/** Experience after dying: 10% is lost (only if there is any). */
export function expAfterDeath(exp: number) {
  return exp > 0 ? Math.floor(exp * DEATH_EXP_KEPT) : exp;
}

export interface RespawnInput {
  deadTime: number;
  respawnTime: number;
  now: number;
}

/** True once a dead mob has waited out its respawn time. */
export function isRespawnDue({ deadTime, respawnTime, now }: RespawnInput) {
  return now - deadTime >= respawnTime;
}
