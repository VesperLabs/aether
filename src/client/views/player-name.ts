import Phaser from "phaser";
import type { SceneMain } from "@/client/scenes/main-scene";
import type { Player } from "./player";
import { toTint } from "./tint";

/** A boss's name: a light warning orange, so players see what they take on before they do. */
const BOSS_NAME_TINT = 0xffc58f;

/** The level after a name, quieter than the name. */
const LEVEL_TINT = 0xc8c8c8;

/** The name over a character, in its tint, then its level in gray when levels are shown. */
export function updateUserName(player: Player) {
  const { profile, scene, stats, userName } = player;
  const mainScene = scene.scene.manager.getScene("SceneMain") as SceneMain;
  const name = `${profile?.userName}`;
  const level = mainScene?.userSettings?.charLevels ? ` lv. ${stats.level}` : "";
  userName.setText(`${name}${level}`);
  userName.setX(-userName.width / 2);
  userName.setTint(player.boss ? BOSS_NAME_TINT : toTint(profile?.userNameTint));
  if (level) userName.setCharacterTint(name.length, -1, Phaser.TintModes.MULTIPLY, LEVEL_TINT);
}
