import { characterHitBox, type CharacterShapeInput } from "@/rules/spells";
import type { Shape } from "@/rules/movement";
import type { ServerWorld } from "./server-world";

/** Send the shapes behind every hit to the clients, so they can draw what the server saw. */
const DEBUG_HITS = process.env.DEBUG === "true";

/** With `DEBUG` on, tells the room's clients the spell's shape and each victim's hit box. */
export function emitHitShapes(
  world: ServerWorld,
  roomName: string,
  shape: Shape | null,
  victims: (CharacterShapeInput & { id: string })[],
) {
  if (!DEBUG_HITS || !shape) return;
  for (const victim of victims) {
    world.events.emit("spellHitShapes", {
      roomName,
      spell: shape,
      victim: characterHitBox(victim),
    });
  }
}
