/**
 * Holding attack charges the swing: released early it hits for the weapon's min damage, held the
 * full charge time it hits for max. Attack speed is separate: it only sets how soon the next swing
 * can go. Charge time is the swinging weapon's `chargeTime`, sped up by `chargeSpeed` (a percent).
 */

/** Ms to reach full charge with a weapon that sets no `chargeTime`, and no `chargeSpeed`. */
export const BASE_CHARGE_TIME = 1000;

/** Ms to reach full charge for a swing with these stats (the swinging hand's, see `getSwingStats`). */
export function getChargeTime(stats: { chargeTime?: number; chargeSpeed?: number } | null = {}) {
  const base = stats?.chargeTime || BASE_CHARGE_TIME;
  return base / (1 + Math.max(0, stats?.chargeSpeed ?? 0) / 100);
}

/** 0 to 1: how far a charge begun at `startedAt` has filled by `now`. Nothing held is 0. */
export function getCharge(startedAt: number | undefined, now: number, chargeTime: number) {
  if (startedAt === undefined) return 0;
  if (chargeTime <= 0) return 1;
  return Math.min(1, Math.max(0, (now - startedAt) / chargeTime));
}

/**
 * How much longer than the server timed a charge its client may say it was held. Press and release
 * (or the cast's start and its echo) cross the network with different lag, so the two clocks differ.
 */
export const CHARGE_LAG_ALLOWANCE_MS = 150;

/**
 * The hold the server goes by: its client's timing, which matches the bar the player let go at, but
 * never more than the server's own plus `CHARGE_LAG_ALLOWANCE_MS`. Without a client timing, the
 * server's. Swings and charged spells both go through this.
 */
export function trustHeldMs(serverHeldMs: number | undefined, clientHeldMs?: number | null) {
  if (serverHeldMs === undefined) return undefined;
  if (clientHeldMs == null) return serverHeldMs;
  return Math.max(0, Math.min(clientHeldMs, serverHeldMs + CHARGE_LAG_ALLOWANCE_MS));
}
