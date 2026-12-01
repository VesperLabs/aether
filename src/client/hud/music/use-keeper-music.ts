import { useEffect } from "react";
import { changeMusic } from "@/client/audio/music";
import type { SceneMain } from "@/client/scenes/main-scene";

/** Plays a keeper's own track while its chat is open, and the room's music again once it closes. */
export function useKeeperMusic(game: Phaser.Game, track: string | undefined) {
  useEffect(() => {
    const scene = game.scene.getScene("SceneMain") as SceneMain | null;
    if (scene?.hero) changeMusic(scene, track);
  }, [game, track]);
}
