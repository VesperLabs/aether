/** What `isCatchable` reads off a server character. Adventurers (`party`) are people: never caught. */
export function catchTargetOf(c: {
  kind?: string;
  boss?: boolean;
  behaviors?: { party?: unknown };
  state: { ownerId?: string | null; isDead?: boolean; catchable?: boolean };
}) {
  const { ownerId, isDead } = c.state;
  const catchable = c.behaviors?.party ? false : c.state.catchable;
  return { isPlayer: c.kind === "player", ownerId, isDead, catchable, boss: c.boss };
}
