import {
  characterHitBox,
  getSpell,
  getStrikableBody,
  getStrikeRange,
  getStrikeVelocity,
  toSpellVictims,
} from "@/rules/spells";
import { circleOverlapsBox, isSolidAt, shapesOverlap, type Shape } from "@/rules/movement";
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

const swingMeets = (swing: Spell, body: Shape) => {
  const shape = swing.getShape();
  return !!shape && shapesOverlap(shape, body);
};

/** Steps the last tick's flight is checked in, so a fast shot can't skip over a small bomb. */
const SHOT_SAMPLES = 6;
/** How far back along its flight a shot is checked, in seconds: a tick, at its longest. */
const MAX_SHOT_STEP_SECONDS = 0.1;

/**
 * Whether a shot (an arrow, a bolt) went over a bomb this tick: its shadow on the ground, along the
 * whole step it flew, since it flies at chest height while the bomb lies at its feet.
 */
function shotMeets(shot: Spell, bomb: Spell, bombRadius: number) {
  const shape = shot.getShape();
  const radius = shape?.kind === "circle" ? shape.radius : 0;
  const reach = radius + bombRadius;
  const groundY = shot.y + shot.groundOffset;
  const step = MAX_SHOT_STEP_SECONDS;
  for (let i = 0; i <= SHOT_SAMPLES; i++) {
    const back = (step * i) / SHOT_SAMPLES;
    const x = shot.x - shot.velocityX * back;
    const y = groundY - shot.velocityY * back;
    if (Math.hypot(x - bomb.x, y - bomb.y) <= reach) return true;
  }
  return false;
}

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
    if (isArrow ? !shotMeets(swing, spell, strikable.radius) : !swingMeets(swing, body)) continue;
    const charge = swing.ability?.charge ?? swinger.state.swingCharge;
    /* An arrow or bolt sends it on the way it was flying, away from where it came from */
    const angle = isArrow ? Math.atan2(swing.velocityY, swing.velocityX) : swing.castAngle;
    const velocity = getStrikeVelocity(strikable, angle, charge);
    const stuck = isArrow && swing.hitObject() === "landed";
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
      ...(stuck && { stuckShotId: swing.id }),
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
