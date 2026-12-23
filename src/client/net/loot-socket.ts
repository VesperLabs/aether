import { getCharacter, getLoot, addLoot, getNpc, getPlayer } from "@/client/scenes/scene-entities";
import type { SceneMain } from "@/client/scenes/main-scene";
import type { FullCharacterWire } from "@/network/sync";
import { playAudio } from "@/client/audio/play-audio";
import { popLootFrom } from "@/client/views/loot-pop";
import { spillCoinsFrom } from "@/client/views/coin-pile-pop";
import { gatherCoinsTo } from "@/client/views/coin-pile-gather";
import { flyLootTo } from "@/client/views/loot-gather";
import { isGold } from "@/rules/loot";
import { pausableSocket } from "./tab-resync";

/** Loot on the ground: dropped, grabbed and expired. */
export function bindLootSocket(scene: SceneMain) {
  const socket = pausableSocket(scene.socket);

  socket.on("lootExpired", (id) => getLoot(scene, id)?.destroy());

  socket.on("lootGrabbed", ({ id, loot, player: userData }) => {
    const lootId = loot?.id;
    const player = getCharacter(scene, id);
    const lootItem = getLoot(scene, lootId);
    const snapshot = player?.isHero ? lootItem?.screenSnapshot() : undefined;
    if (snapshot) window.dispatchEvent(new CustomEvent("LOOT_FLY", { detail: snapshot }));
    /* A gold pile's coins fly into whoever picked it up */
    const pile = lootItem?.releaseCoinPile();
    if (pile && player) gatherCoinsTo(pile, player);
    else pile?.destroy();
    /* Someone else's pickup flies into them; yours flies into your bag (above) */
    if (lootItem && !pile && player && !player.isHero) flyLootTo(lootItem, player);
    else lootItem?.destroy();
    if (player?.isHero) {
      playAudio({
        scene,
        audioKey: isGold(loot?.item) ? "item-sell" : "item-leather",
        caster: player,
      });
    }
    player?.updateData(userData as FullCharacterWire);
  });

  socket.on("lootSpawned", ({ loot, npcId, playerId }) => {
    /* A mob's drop pops out of its body as it dies; a player's is tossed out of them at once */
    const n = getNpc(scene, npcId);
    const p = getPlayer(scene, playerId ?? undefined);
    /* Gold spills coin by coin into a pile right where the server put it */
    if (isGold(loot.item)) {
      const pile = addLoot(scene, loot);
      /* Out of a dying mob after its death flash; out of a player who dropped it, at once */
      if (n && pile.coinPile) spillCoinsFrom(pile.coinPile, n);
      else if (p && pile.coinPile) spillCoinsFrom(pile.coinPile, p, 0);
      return;
    }
    const dropped = addLoot(scene, n ? { ...loot, x: n.x, y: n.y } : loot);
    if (n) popLootFrom(dropped, n);
    else if (p) popLootFrom(dropped, p, { delay: 0, scatter: false });
  });
}
