import Phaser from "phaser";
import { isDodging, isLunging } from "@/rules/movement";
import { skidDust, trailDust } from "./lunge-dust";
import { updateVortex } from "./lunge-vortex";
import type { Player } from "./player";

/** The roll each player last scuffed dust for, by its start, so each scuffs once. */
const scuffedAt = new WeakMap<Player, number | undefined>();

const POSED_LAYERS = [
  "skin",
  "chest",
  "face",
  "whiskers",
  "hair",
  "armor",
  "helmet",
  "boots",
  "gloves",
  "pants",
  "accessory",
] as const;

/**
 * While a roll lasts: hold the walk pose, and scuff a little dust from the feet as it starts.
 * Lunges trail dust instead, behind a vortex in front. Run after `drawFrame`.
 */
export function applyDodge(p: Player) {
  const now = Date.now();
  const rolling = isDodging(p.state, now);
  /* An attack out of a roll plays its swing */
  const lunging = isLunging(p.state, now);
  /* A pounce is a leap: held mid-stride, without a lunge's dust and dome */
  const pouncing = lunging && !!p.state.isPounce;
  const posed = (rolling && !p.state.isAttacking) || pouncing;
  if (posed) holdPose(p);
  else if (p.state.isDodgePosed) releasePose(p);
  if (rolling && scuffedAt.get(p) !== p.state.lastDodge) {
    scuffedAt.set(p, p.state.lastDodge);
    /* The feet push the other way to the step: ahead, where the body faces */
    skidDust(p, (p.state.dodgeAngle ?? 0) + Math.PI);
  }
  if (lunging && !pouncing) trailDust(p, now);
  updateVortex(p, lunging && !pouncing);
}

function releasePose(p: Player) {
  p.state.isDodgePosed = false;
  for (const layer of POSED_LAYERS) p[layer]?.anims?.resume();
}

function holdPose(p: Player) {
  p.state.isDodgePosed = true;
  for (const layer of POSED_LAYERS) {
    const sprite = p[layer] as Phaser.GameObjects.Sprite | undefined;
    /* The walk's last frame, held through the roll so it reads as a leap, not a run */
    const frame = sprite?.anims?.currentAnim?.frames?.at(-1);
    if (!sprite || !frame) continue;
    if (sprite.anims.isPaused && sprite.anims.currentFrame === frame) continue;
    sprite.anims.pause(frame);
  }
}
