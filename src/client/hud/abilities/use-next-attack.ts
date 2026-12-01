import { useEffect, useState } from "react";
import { isBareHanded, isDualWielding, type Hand } from "@/rules/combat";
import { filterVisibleEquipment } from "@/rules/character";
import type { HudCharacter } from "@/client/hud/app/context";

/** The hand of the hero's next swing: a dual-wielder's hand that is ready first, or fists in turn. */
export function useNextAttack(hero: HudCharacter | null | undefined) {
  const [nextCount, setNextCount] = useState<number>();

  useEffect(() => {
    const onAttack = (e: WindowEventMap["HERO_ATTACK_COUNT"]) => setNextCount(e.detail);
    window.addEventListener("HERO_ATTACK_COUNT", onAttack);
    return () => window.removeEventListener("HERO_ATTACK_COUNT", onAttack);
  }, []);

  const visibleEquipment = filterVisibleEquipment(hero ?? {});
  const holder = { profile: hero?.profile ?? {}, visibleEquipment };
  /* Gear may have changed since the last swing: only two hands can take a second swing */
  const hasTwoHands = isDualWielding(holder) || isBareHanded(holder);
  const count = nextCount === 2 && hasTwoHands ? 2 : 1;
  /* Count 1 is the right hand, or the left when only the left holds something */
  const hand: Hand =
    count === 2 || (!visibleEquipment?.handRight && visibleEquipment?.handLeft)
      ? "handLeft"
      : "handRight";
  return { hand };
}
