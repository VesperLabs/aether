import { isRangedType } from "@/content";
import { gearScore, type ScoredGear } from "./gear-score";

/*
 * What an NPC holds in its hands, picked from everything it wears or carries, as a player sizes up
 * their kit: the loadout with the best main weapon (see `gearScore`), and with the same one, both
 * hands beat one. When the main weapons are close it goes with the style it favours (rolled once
 * per NPC), so a crowd of adventurers fights all three ways, bows included, though a bow alone
 * gives less than a blade and a shield.
 */

/** Main weapons within this share of the best count as close: its favourite style wins among them. */
const CLOSE_SHARE = 0.25;

/** A piece that goes in a hand, as far as choosing goes. */
export interface HandItem extends ScoredGear {
  id: string;
  type?: string;
}

/** How it likes to fight when the options are otherwise even. */
export type HandStyle = "ranged" | "shield" | "dual";

const HAND_STYLES: readonly HandStyle[] = ["ranged", "shield", "dual"];

/** How likely each class is to favour each style: rogues shoot more, since dexterity powers bows. */
const STYLE_WEIGHTS: Readonly<Record<string, Readonly<Record<HandStyle, number>>>> = {
  rogue: { ranged: 2, shield: 1, dual: 1 },
};

/** A style for a character of `charClass` to favour, rolled from `roll` in [0, 1). */
export function rollHandStyle(roll: number, charClass?: string): HandStyle {
  const weights = STYLE_WEIGHTS[charClass ?? ""];
  const weightOf = (style: HandStyle) => weights?.[style] ?? 1;
  let left = roll * HAND_STYLES.reduce((sum, style) => sum + weightOf(style), 0);
  for (const style of HAND_STYLES) {
    left -= weightOf(style);
    if (left < 0) return style;
  }
  return HAND_STYLES[HAND_STYLES.length - 1];
}

/** Ids for each hand; `null` leaves it empty. */
export interface Loadout {
  handRight: string | null;
  handLeft: string | null;
}

interface Option {
  style: HandStyle | "single";
  pieces: HandItem[];
  loadout: Loadout;
}

/** How strong a piece is: what its stats give, and what its open slots could (see `gearScore`). */
const handStrength = (item: HandItem, charClass?: string) => gearScore(item, charClass);

/**
 * The loadout to hold, from the hand pieces it can use. `twoHands` is false for a body with one
 * hand to hold things (it takes the strongest piece there). Undefined when it has nothing.
 */
export function chooseLoadout(
  items: HandItem[],
  style: HandStyle,
  twoHands = true,
  charClass?: string,
): Loadout | undefined {
  const strength = (item: HandItem) => handStrength(item, charClass);
  const strongestFirst = (list: HandItem[]) => [...list].sort((a, b) => strength(b) - strength(a));
  const ranged = strongestFirst(items.filter((item) => isRangedType(item.type)));
  const blades = strongestFirst(items.filter((item) => item.type === "weapon"));
  const shields = strongestFirst(items.filter((item) => item.type === "shield"));
  if (!twoHands) {
    const best = strongestFirst([...ranged, ...blades])[0];
    return best && { handRight: best.id, handLeft: null };
  }
  const options: Option[] = [];
  const [bow] = ranged;
  const [blade, second] = blades;
  const [shield] = shields;
  if (bow) {
    options.push({
      style: "ranged",
      pieces: [bow],
      loadout: { handRight: bow.id, handLeft: null },
    });
  }
  if (blade && shield) {
    options.push({
      style: "shield",
      pieces: [blade, shield],
      loadout: { handRight: blade.id, handLeft: shield.id },
    });
  }
  if (blade && second) {
    options.push({
      style: "dual",
      pieces: [blade, second],
      loadout: { handRight: blade.id, handLeft: second.id },
    });
  }
  if (blade) {
    options.push({
      style: "single",
      pieces: [blade],
      loadout: { handRight: blade.id, handLeft: null },
    });
  }
  const main = (option: Option) => strength(option.pieces[0]);
  const total = (option: Option) => option.pieces.reduce((sum, item) => sum + strength(item), 0);
  const ranked = options.sort((a, b) => main(b) - main(a) || total(b) - total(a));
  const [best] = ranked;
  if (!best) return undefined;
  const favourite = ranked.find(
    (option) => option.style === style && main(option) >= main(best) * (1 - CLOSE_SHARE),
  );
  return (favourite ?? best).loadout;
}
