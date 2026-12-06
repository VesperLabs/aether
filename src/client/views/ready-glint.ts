import Phaser from "phaser";
import { isRangedType } from "@/content";
import type { Player } from "./player";
import { glintLight } from "./glint-light";
import { WeaponSprite } from "./weapon-sprite";

/** The sparkle loot on the ground plays, glints and pauses alike, tinted gold. */
const SPARKLE = "loot-anim-sparkle";
const TINT = 0xffe066;
const HANDS = ["handLeft", "handRight"] as const;

const glints = new WeakMap<
  Player,
  Partial<Record<(typeof HANDS)[number], Phaser.GameObjects.Sprite>>
>();

/** Whether the hand holds something with a tip: a weapon or a bow, not a shield or a fist. */
function holdsBlade(p: Player, hand: (typeof HANDS)[number]) {
  const type = p.visibleEquipment?.[hand]?.type;
  return type === "weapon" || isRangedType(type);
}

/**
 * While a backstab is readied, the tip of each weapon in hand sparkles gold, as loot on the ground
 * glints, so everyone sees the next hit coming. Gone once a hit spends it.
 */
export function updateReadyGlint(p: Player) {
  let own = glints.get(p);
  const isReady = p.hasBuff("backstab") && p.visible && p.alpha > 0;
  for (const hand of HANDS) {
    const weapon = p[hand];
    const shows =
      isReady && weapon instanceof WeaponSprite && weapon.visible && holdsBlade(p, hand);
    let glint = own?.[hand];
    if (!shows) {
      glint?.destroy();
      if (own) delete own[hand];
      continue;
    }
    if (!glint?.active) {
      glint = p.scene.add.sprite(0, 0, SPARKLE).setTint(TINT);
      /* Each tip starts at its own point, so two blades never sparkle in step */
      glint.play({ key: SPARKLE, startFrame: Phaser.Math.Between(0, 6) });
      own ??= {};
      own[hand] = glint;
      glints.set(p, own);
      /* A little gold light at night, with the star */
      const unlight = glintLight(glint, TINT);
      const sparkle = glint;
      sparkle.once(Phaser.GameObjects.Events.DESTROY, unlight);
      p.once(Phaser.GameObjects.Events.DESTROY, () => sparkle.destroy());
    }
    const tip = (weapon as WeaponSprite).bladePoint(1);
    glint
      .setPosition(tip.x, tip.y)
      .setDepth(p.depth + 1)
      .setAlpha(p.alpha);
  }
}
