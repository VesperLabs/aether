import type { SceneHud } from "@/client/scenes/hud-scene";
import type { SceneMain } from "@/client/scenes/main-scene";
import { isTypableFieldActive } from "./typable-field";
import { updateDodgeCooldown } from "./hero-cooldowns";
import { getAngleFromDirection } from "@/rules/world";

/**
 * The dodge spell's slot (Shift by default): rolls when it's let go, like every action, always
 * straight back from where the hero faces, a quick shuffle of the feet. It isn't aimed, and as an
 * instant spell it cuts in mid-cast. The hero starts rolling right away; the server checks and may
 * correct.
 */
export function addDodgeListeners(scene: SceneHud) {
  const mainScene = scene.scene.manager.getScene("SceneMain") as SceneMain;

  window.addEventListener("HERO_DODGE", (e) => {
    const hero = mainScene?.hero;
    const abilitySlot = e.detail;
    if (!hero || isTypableFieldActive() || hero.state.isDead) return;
    if (!hero.canCastSpell(abilitySlot)) return;
    const now = Date.now();
    /* Rolling drops a held charge, as the server does; it restarts a held cast's bar too */
    if (hero.state.chargeStartedAt !== undefined) hero.state.chargeStartedAt = now;
    /* Straight back from the way the body faces, never from how it moves: strafing while swinging
     * or aiming, a crowd's push or ice can move it any way, and back from that may be forwards */
    const angle = (getAngleFromDirection(hero.direction) * Math.PI) / 180 + Math.PI;
    hero.state.lastDodge = now;
    hero.state.dodgeAngle = angle;
    /* Keep facing the way you were, so the roll reads as a step back */
    hero.state.dodgeFacing = hero.direction;
    updateDodgeCooldown();
    scene.socket.emit("castSpell", { abilitySlot, castAngle: angle });
  });
}
