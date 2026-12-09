import {
  characterHitBox,
  getSpell,
  getStrikableBody,
  getStrikeRange,
  getStrikeVelocity,
  toSpellVictims,
} from "@/rules/spells";
import { circleOverlapsBox, isSolidAt, shapesOverlap } from "@/rules/movement";
import { distanceTo, entitiesInRoom } from "@/rules/world";
import { isAlly } from "./allegiance-adapter";
import type { ServerCharacter } from "./character";
import type { Spell } from "./spell";

/** Where a struck spell was struck, and how far it flies from there. */
interface Flight {
  from: { x: number; y: number };
  range: number;
}

const flights = new WeakMap<Spell, Flight>();
const placed = new WeakSet<Spell>();

/**
 * Tells the room, once, where a spell lying in the world (a dropped bomb) really is: each client put
 * it down from where it saw its caster, a little off from where the server did.
 */
export function announcePlaced(spell: Spell) {
  if (placed.has(spell)) return;
  placed.add(spell);
  spell.world.events.emit("spellPlaced", {
    roomName: spell.room.name,
    spellId: spell.id,
    x: spell.x,
    y: spell.y,
  });
}

/** Whether a strikable spell (`SpellDefinition.strikable`) has been struck and sent flying. */
const isStruck = (spell: Spell) => flights.has(spell);

/**
 * Strikes a strikable spell lying in the world if its caster's swing is going through it
 * now (or its arrow or bolt): it flies along the swing's aim or the shot's flight, faster and further the fuller the swing's charge, and
 * the room is told. Whether it was struck.
 */
export function strikeIfSwung(spell: Spell): boolean {
  const { strikable } = getSpell(spell.spellName);
  if (!strikable || isStruck(spell)) return false;
  const body = getStrikableBody(strikable, spell);
  for (const swing of Object.values(spell.world.spells)) {
    if (swing === spell || swing.room !== spell.room || swing.state.isExpired) continue;
    const isArrow = swing.spellName === "attack-ranged";
    if (!isArrow && getSpell(swing.spellName).delivery.type !== "swing") continue;
    /* Only its own caster can strike it */
    const swinger = swing.caster;
    if (swinger !== spell.caster) continue;
    const shape = swing.getShape();
    if (!shape || !shapesOverlap(shape, body)) continue;
    const charge = swing.ability?.charge ?? swinger.state.swingCharge;
    /* An arrow or bolt sends it on the way it was flying, away from where it came from */
    const angle = isArrow ? Math.atan2(swing.velocityY, swing.velocityX) : swing.castAngle;
    const velocity = getStrikeVelocity(strikable, angle, charge);
    if (isArrow) swing.hitObject();
    spell.velocityX = velocity.x;
    spell.velocityY = velocity.y;
    const range = getStrikeRange(strikable, charge);
    flights.set(spell, { from: { x: spell.x, y: spell.y }, range });
    spell.world.events.emit("spellStruck", {
      roomName: spell.room.name,
      spellId: spell.id,
      x: spell.x,
      y: spell.y,
      vx: velocity.x,
      vy: velocity.y,
      range,
    });
    return true;
  }
  return false;
}

/**
 * Flies a struck spell's flight on for a tick, if it is in one: `lying` when it isn't, `flying`
 * while it goes on, `stopped` once it has flown its range (it lies there again, and can be struck
 * again), and `met` when it ran into a living foe of its caster, or a wall. It stops where it ends.
 */
export function flyStruck(spell: Spell): "lying" | "flying" | "stopped" | "met" {
  const flight = flights.get(spell);
  const { strikable } = getSpell(spell.spellName);
  if (!flight || !strikable) return "lying";
  const grid = spell.room.map?.grid;
  const met =
    (!!grid && isSolidAt(grid, spell.x, spell.y)) ||
    meetsFoe(spell, getStrikableBody(strikable, spell));
  if (!met && distanceTo(spell, flight.from) < flight.range) return "flying";
  spell.velocityX = 0;
  spell.velocityY = 0;
  flights.delete(spell);
  return met ? "met" : "stopped";
}

/** Whether `body` touches a living foe of the spell's caster. */
function meetsFoe(spell: Spell, body: { x: number; y: number; radius: number }) {
  const { world } = spell;
  const characters = [
    ...entitiesInRoom(world.npcs, spell.room.name),
    ...entitiesInRoom(world.players, spell.room.name),
  ] as unknown as ServerCharacter[];
  const foes = characters.filter(
    (c) => c !== spell.caster && !c.state?.isDead && !isAlly(world, spell.caster, c),
  );
  return toSpellVictims(foes).some((foe) => circleOverlapsBox(body, characterHitBox(foe)));
}
