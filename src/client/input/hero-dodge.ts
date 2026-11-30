import type { SceneHud } from "@/client/scenes/hud-scene";
import type { SceneMain } from "@/client/scenes/main-scene";
import { canDodge } from "@/rules/movement";
import { isTypableFieldActive } from "./typable-field";
import { updateDodgeCooldown } from "./hero-cooldowns";
import { getHeadingAngle } from "./tap-aim";

/**
 * Dodge button (Shift, or the mobile button): rolls when it's let go, like every action, the way
 * you're moving, or straight back when standing still. It isn't aimed. The hero starts rolling
 * right away; the server checks and may correct.
 */
export function addDodgeListeners(scene: SceneHud) {
  const mainScene = scene.scene.manager.getScene("SceneMain") as SceneMain;

  window.addEventListener("HERO_DODGE", () => {
    const hero = mainScene?.hero;
    /* Aiming doesn't stop a roll: it only drops a held charge (below) */
    const isBusy = hero?.isCasting || hero?.state.isDead;
    if (!hero || isTypableFieldActive() || isBusy) return;
    const now = Date.now();
    if (!canDodge({ state: hero.state, isStunned: hero.hasBuff("stun"), now })) return;
    /* Rolling drops a held charge, as the server does */
    if (hero.state.chargeStartedAt !== undefined) hero.state.chargeStartedAt = now;
    const isMoving = !!(hero.vx || hero.vy);
    const angle = getHeadingAngle(hero) + (isMoving ? 0 : Math.PI);
    hero.state.lastDodge = now;
    hero.state.dodgeAngle = angle;
    /* Keep facing the way you were, so rolling backwards reads as a step back */
    hero.state.dodgeFacing = hero.direction;
    updateDodgeCooldown();
    scene.socket.emit("dodge", { angle });
  });
}
