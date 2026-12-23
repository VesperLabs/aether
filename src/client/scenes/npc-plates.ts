import type { Player } from "@/client/views/player";

/**
 * The NPCs the HUD shows plates for beside the hero's: the hero's pets and followers, the ones
 * fighting the hero, the one under the cursor, and the target. Sent on every proximity check while
 * there are any, so their bars and buffs stay live, then once more, empty, when there are none.
 */
export const NPC_PLATES_EVENT = "NPC_PLATES";

/** What an NPC's plate draws. */
export type PlateNpc = Pick<
  Player,
  "id" | "kind" | "profile" | "stats" | "buffs" | "equipment" | "activeItemSlots" | "charClass"
> & {
  /** Its saved pet entry's id, when it's one of the hero's pets. */
  petId?: string;
  /** A foe past what the hero can hit from here: its plate is dimmed. */
  isOutOfRange?: boolean;
  /** A foe that just fell: its plate fades out where it was, then goes. */
  isFallen?: boolean;
  /** The target's side, for the colour it's marked in. */
  targetTone?: TargetTone;
};

/** A selected target's side, as its marks are coloured: red, the party's teal, or gold. */
export type TargetTone = "foe" | "ally" | "neutral";

export interface NpcPlates {
  /** The hero's own NPCs: pets first, then followers. */
  owned: PlateNpc[];
  /** Fighting the hero, in the order they joined the fight, so plates keep their places. */
  foes: PlateNpc[];
  /** How many more foes are fighting the hero than have plates. */
  moreFoes: number;
  /** Under the cursor, unless it already has a plate. */
  hovered: PlateNpc | null;
  /** The selected target (point and click, Tab), for its own frame beside the hero's plate. */
  target: PlateNpc | null;
  /** Adventurers in the room, live: the HUD draws the ones in the hero's party as its members. */
  adventurers: PlateNpc[];
}

/** Most foes given plates at once. */
const MAX_FOES = 4;
/** How long a fallen foe's plate stays, fading, ms. */
export const FALLEN_MS = 900;

let wasShowing = false;
/** What was last sent, so an unchanged report re-renders nothing. */
let lastSent = "";
/** Foes by when they joined the fight: plates keep this order, not nearest first. */
let foeOrder: string[] = [];
/** Foes that just fell, their last plate and when it goes. */
const fallen = new Map<string, { plate: PlateNpc; until: number }>();
/** The foes last given plates, to know a fallen one had one. */
let lastFoeIds = new Set<string>();

const plateOf = (npc: Player, extra?: Partial<PlateNpc>): PlateNpc => ({
  id: npc.id,
  kind: npc.kind,
  profile: npc.profile,
  stats: { ...npc.stats },
  buffs: [...(npc.buffs ?? [])],
  equipment: npc.equipment,
  activeItemSlots: npc.activeItemSlots,
  charClass: npc.charClass,
  petId: npc.state?.petId,
  ...extra,
});

/** What a plate shows that can change: equipment and profile don't while it stays the same NPC. */
const plateKey = (plates: PlateNpc | PlateNpc[] | null) =>
  [plates ?? []]
    .flat()
    .map(({ id, stats, buffs, petId, isOutOfRange, isFallen, targetTone }) => [
      targetTone,
      id,
      stats,
      buffs,
      petId,
      isOutOfRange,
      isFallen,
    ]);

/** Who the HUD gives plates to, as `checkProximities` finds them. */
export interface PlateReport {
  owned: Player[];
  /** Fighting the hero, in any order. */
  foes: Player[];
  /** Dead NPCs in the room, for the fade of a foe that had a plate. */
  dead: Player[];
  hovered?: Player;
  adventurers: Player[];
  target?: Player;
  /** The target's side. */
  targetTone?: TargetTone;
  /** Whether the hero can hit a foe from where it stands. */
  isInRange: (npc: Player) => boolean;
  now: number;
}

/** Tells the HUD which NPCs get plates. Call on every proximity check. */
export function reportNpcPlates({
  owned,
  foes,
  dead,
  hovered,
  adventurers,
  target,
  targetTone,
  isInRange,
  now,
}: PlateReport) {
  /* Newcomers join the end; ones out of the fight drop out, so the rest keep their places */
  const ids = new Set(foes.map((foe) => foe.id));
  foeOrder = foeOrder.filter((id) => ids.has(id));
  for (const foe of foes) if (!foeOrder.includes(foe.id)) foeOrder.push(foe.id);
  const ordered = [...foes].sort((a, b) => foeOrder.indexOf(a.id) - foeOrder.indexOf(b.id));
  const shown = ordered.slice(0, MAX_FOES);

  for (const npc of dead) {
    if (lastFoeIds.has(npc.id) && !fallen.has(npc.id)) {
      fallen.set(npc.id, { plate: plateOf(npc, { isFallen: true }), until: now + FALLEN_MS });
    }
  }
  for (const [id, { until }] of fallen) if (until <= now) fallen.delete(id);
  lastFoeIds = new Set(shown.map((foe) => foe.id));
  /* A fallen one fades out in the place it had, among the rest */
  const fading = [...fallen.values()].map(({ plate }) => plate);

  const isShowing =
    owned.length > 0 ||
    shown.length > 0 ||
    fading.length > 0 ||
    !!hovered ||
    !!target ||
    adventurers.length > 0;
  if (!isShowing && !wasShowing) return;
  wasShowing = isShowing;
  const detail: NpcPlates = {
    owned: owned.map((npc) => plateOf(npc)),
    foes: [
      ...shown.map((npc) => plateOf(npc, { isOutOfRange: !isInRange(npc) })),
      ...fading.filter((plate) => !ids.has(plate.id)),
    ],
    moreFoes: Math.max(0, ordered.length - MAX_FOES),
    /* Only ever shown in the target's frame, while nothing is targeted */
    hovered: hovered && !target ? plateOf(hovered) : null,
    target: target ? plateOf(target, { targetTone }) : null,
    adventurers: adventurers.map((npc) => plateOf(npc)),
  };
  /* Checks run several times a second; most find the same plates, so only send a change */
  const key = JSON.stringify([
    ...[detail.owned, detail.foes, detail.hovered, detail.target, detail.adventurers].map(plateKey),
    detail.moreFoes,
  ]);
  if (key === lastSent) return;
  lastSent = key;
  window.dispatchEvent(new CustomEvent(NPC_PLATES_EVENT, { detail }));
}
