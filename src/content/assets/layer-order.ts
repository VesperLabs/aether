type CharacterLayer =
  | "shadow"
  | "skin"
  | "chest"
  | "pants"
  | "boots"
  | "gloves"
  | "armor"
  | "accessory"
  | "hair"
  | "face"
  | "whiskers"
  | "helmet"
  | "handLeft"
  | "handRight";

/**
 * Back to front, per facing direction. Hands on the far side go behind the body; side on, the near
 * glove goes over the weapon it holds, so the grip shows.
 */
const LAYER_ORDER: Record<string, CharacterLayer[]> = {
  up: [
    "shadow",
    "handRight",
    "handLeft",
    "skin",
    "chest",
    "pants",
    "boots",
    "gloves",
    "armor",
    "accessory",
    "hair",
    "face",
    "whiskers",
    "helmet",
  ],
  down: [
    "shadow",
    "skin",
    "hair",
    "pants",
    "boots",
    "chest",
    "armor",
    "gloves",
    "face",
    "whiskers",
    "accessory",
    "helmet",
    "handRight",
    "handLeft",
  ],
  left: [
    "shadow",
    "handRight",
    "skin",
    "pants",
    "boots",
    "chest",
    "armor",
    "hair",
    "face",
    "whiskers",
    "accessory",
    "helmet",
    "handLeft",
    "gloves",
  ],
  right: [
    "shadow",
    "handLeft",
    "skin",
    "pants",
    "boots",
    "chest",
    "armor",
    "hair",
    "face",
    "whiskers",
    "accessory",
    "helmet",
    "handRight",
    "gloves",
  ],
};

/** Which hands hold a shield. */
interface ShieldHands {
  handLeft?: boolean;
  handRight?: boolean;
}

/** The hand nearest the viewer side on: the left facing left, the right facing right. */
const NEAR_HAND: Record<string, "handLeft" | "handRight"> = {
  left: "handLeft",
  right: "handRight",
};

export function getLayerOrder(direction: string, shields: ShieldHands = {}) {
  const order = [...(LAYER_ORDER[direction] ?? LAYER_ORDER.down)];
  /* Facing down, a shield is held in front of the weapon */
  if (direction === "down" && shields.handLeft) order.push("handRight");
  /* Side on, the near glove grips a weapon but goes behind a shield */
  const near = NEAR_HAND[direction];
  if (near && shields[near]) {
    order.splice(order.indexOf("gloves"), 1);
    order.splice(order.indexOf(near), 0, "gloves");
  }
  return order;
}
