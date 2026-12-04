import type { GameEventBus } from "@/rules/world";
import type { GameIo } from "@/network";
import { dayAt, msUntilNextDay } from "@/rules/seasons";
import { buildShop, type ShopSlot } from "./npc-build";
import type { Npc } from "./npc";
import type { ServerWorld } from "./server-world";

/** Fills the keeper's shelves anew, with freshly rolled gear, once a new game day has started. */
export function restockIfNewDay(world: ServerWorld, npc: Npc) {
  const today = dayAt(world.now(), world.calendar);
  if (!npc.shopEntries || npc.shopStockedOn === today) return;
  npc.shopStockedOn = today;
  npc.services.shop = buildShop(world.dice, npc.shopEntries);
}

/** Real ms until the keeper's shelves restock, for a keeper with a shop. */
export function restockInMs(world: ServerWorld, npc: Npc) {
  return npc.shopEntries ? msUntilNextDay(world.now(), world.calendar) : undefined;
}

/** Takes `amount` off a shelf slot; an empty one shows nothing until the next restock. */
export function takeStock(slot: ShopSlot, amount: number) {
  slot.stock = Math.max(0, slot.stock - amount);
  if (slot.stock === 0) slot.item = null;
}

/** Sends the keeper's shelves to everyone talking to it, so they see what sold or restocked. */
function sendShopToTalkers(io: GameIo, npc: Npc) {
  for (const id of npc.talkingIds) {
    io.to(id).emit("npcShop", {
      npcId: npc.id,
      shop: npc.services.shop,
      restockInMs: restockInMs(npc.world, npc),
    });
  }
}

/** Shows browsers a keeper's shelves whenever they change. */
export function subscribeShopMessages(bus: GameEventBus, world: ServerWorld) {
  return bus.on("shopStockChanged", ({ npcId }) => {
    const npc = world.npcs[npcId];
    if (npc) sendShopToTalkers(world.io, npc);
  });
}
