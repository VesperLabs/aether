import type { MoveItemCommand } from "@/network";
import { moveItemCommand } from "@/rules/inventory";
import type { ServerCharacter } from "../character";
import type { Npc } from "../npc";
import type { ShopSlot } from "../npc-build";
import { restockIfNewDay, takeStock } from "../shop-stock";

/**
 * Moves an item for a player or an NPC: between its own slots, or to and from `keeper`'s shop
 * (buying and selling), the result landing on the exact slot it was dropped on. A shop move needs a
 * keeper with a shop, which the caller has found next to the character.
 */
export function moveItem(
  character: ServerCharacter,
  { from, to }: NonNullable<MoveItemCommand>,
  keeper: Npc | null | undefined,
) {
  const isShopMove = from?.location === "shop" || to?.location === "shop";
  if (isShopMove && !keeper?.services?.shop) return { ok: false as const };
  const { world } = character;
  if (keeper) restockIfNewDay(world, keeper);
  const shopSlot: ShopSlot | undefined =
    from?.location === "shop" ? keeper?.services?.shop?.[from?.slot as number] : undefined;
  const goldBefore = character.gold;
  const result = moveItemCommand(
    character,
    { from, to },
    { shop: { npcId: keeper?.id, slot: shopSlot }, newId: world.dice.newId },
  );
  if (!result.ok) return result;

  /* A purchase takes it off the shelf: gear sells once, stackables count down to their daily limit */
  if (keeper && shopSlot?.item && character.gold < goldBefore) {
    const isStackable = shopSlot.item.type === "stackable";
    takeStock(shopSlot, isStackable ? Math.abs(parseInt(String(from?.amount))) || 1 : 1);
    world.events.emit("shopStockChanged", { npcId: keeper.id });
  }
  character.calculateStats();
  world.events.emit("characterInventoryChanged", { characterId: character.characterId });
  return result;
}
