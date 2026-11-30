import type Phaser from "phaser";
import { weaponEffects, type ItemEffect } from "@/content";
import { usesLeftHand, usesRightHand } from "@/rules/spells";
import type { Player } from "./player";
import { WeaponSprite } from "./weapon-sprite";

/** A shot in flight: the container it flies in and the sprite that draws it. */
interface Shot {
  scene: Phaser.Scene;
  caster: Player;
  action: string;
  spell: Phaser.GameObjects.Sprite;
  add(child: Phaser.GameObjects.GameObject): unknown;
}

/**
 * An arrow loosed from an elemental bow carries the bow's elements: the same outline and pixels
 * as the bow in hand. It's drawn by a WeaponSprite that copies the shot's own (hidden) sprite each
 * frame, so the flight, droop and fade code keeps moving that sprite as before.
 */
export function lightShot(shot: Shot) {
  const { scene, spell } = shot;
  const elements = shotElements(shot);
  if (elements.length === 0) return;
  const arrow = elementalArrow(scene, spell, elements);
  const follow = () => {
    if (!spell.active) return;
    arrow
      .setPosition(spell.x, spell.y)
      .setRotation(spell.rotation)
      .setScale(spell.scaleX, spell.scaleY)
      .setAlpha(spell.alpha);
  };
  /* Copied before the arrow draws its pixels this frame, so they don't lag a frame behind */
  scene.events.on("preupdate", follow);
  spell.once("destroy", () => {
    scene.events.off("preupdate", follow);
    arrow.destroy();
  });
  follow();
  spell.setVisible(false);
  shot.add(arrow);
}

/** The elements of the bow that loosed a shot: none from a plain one. */
export function shotElements({ caster, action }: { caster: Player; action: string }) {
  const hand = usesLeftHand(action) && !usesRightHand(action) ? "handLeft" : "handRight";
  return weaponEffects(caster.visibleEquipment?.[hand]);
}

/** A copy of an arrow sprite showing `elements`, held by its fletching like a weapon by its grip. */
export function elementalArrow(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Sprite,
  elements: ItemEffect[],
) {
  const { width, height } = sprite.frame;
  /* Icon art points up and to the right: it's held at the bottom-left */
  const arrow = new WeaponSprite(scene, 0, 0, sprite.texture.key, sprite.frame.name).setGrip(
    -width / 2,
    height / 2,
  );
  arrow.setTint(sprite.tintTopLeft);
  arrow.setElements(elements);
  return arrow;
}
