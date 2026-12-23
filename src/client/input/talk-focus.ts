/**
 * The keeper or sign picked with a click (point and click). Talking goes to it while it's in reach,
 * even with another nearer, so clicking the farther of two keepers opens that one. Proximity picks
 * the nearest again once it's out of reach.
 */
let pinnedId: string | undefined;

export function pinTalkTarget(id: string) {
  pinnedId = id;
}

export function unpinTalkTarget() {
  pinnedId = undefined;
}

export const getPinnedTalkTarget = () => pinnedId;
