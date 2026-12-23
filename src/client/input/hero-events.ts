import type Phaser from "phaser";
import type { SceneHud } from "@/client/scenes/hud-scene";
import type { SceneMain } from "@/client/scenes/main-scene";
import { playAudio } from "@/client/audio/play-audio";
import { getSpinDirection } from "@/client/input/spin-direction";
import { CONSUMABLES_BASES, POTION_BASES } from "@/rules/inventory";
import { isThrowable } from "@/rules/capture";
import {
  getHeldCharge,
  getHeldMs,
  getSwingCooldown,
  isDoubleStrike,
  otherHand,
  SWING_MS,
} from "@/rules/combat";
import {
  getCastReadyAt,
  getSpellCooldown,
  isAimed,
  isChannelledAbility,
  isChargedAbility,
  swingsBlade,
  type AbilitySlot,
} from "@/rules/spells";
import type { Player } from "@/client/views/player";
import { releaseHeroCast } from "@/client/views/player-actions";
import {
  updateAttackCooldown,
  updatePotionCooldown,
  updateSpellCooldown,
  updateThrowCooldown,
} from "./hero-cooldowns";
import { getSwingAngle } from "./swing-aim";
import { addClickMoveListeners, clientToWorld } from "./click-move";
import { pickClickGoal } from "./click-pick";
import { addTargetKeyListeners } from "./target-keys";
import { isTypableFieldActive } from "./typable-field";
import { getHeadingAngle, isTap } from "./tap-aim";
import {
  bufferCast,
  clearBufferedCast,
  isHeroBusy,
  isReadyToCast,
  releaseBufferedCast,
} from "./cast-buffer";

/** Wires window and canvas events (attack, aim, abilities, items, dragging) to the hero. */
export function addGlobalEventListeners(scene: SceneHud) {
  const isTouch = scene.sys.game.device.input.touch;
  const mainScene = scene.scene.manager.getScene("SceneMain") as SceneMain;
  const socket = scene.socket;
  const gameElement = document.getElementById("game") as HTMLElement;

  /* No browser menu anywhere in the game: right-click is the game's own (attacks, aiming) */
  document.addEventListener("contextmenu", (e) => {
    e.preventDefault();
  });
  addTargetKeyListeners(mainScene);
  addClickMoveListeners(
    gameElement,
    (client) => (mainScene?.hero ? clientToWorld(mainScene, client) : undefined),
    (point) => pickClickGoal(mainScene, point),
  );
  /* Desktop click attack: pressed on the canvas, released anywhere (a HUD modal can open over the
   * canvas mid-press, or the window can lose focus) so the hero never stays stuck attacking. */
  let isCanvasAttackHeld = false;
  gameElement.addEventListener("mousedown", function (event) {
    if (!isTouch && event.button !== 0) {
      isCanvasAttackHeld = true;
      window.dispatchEvent(new CustomEvent("HERO_ATTACK_START"));
    }
  });
  window.addEventListener("mouseup", function (event) {
    if (!isCanvasAttackHeld || event.button === 0) return;
    isCanvasAttackHeld = false;
    const hero = mainScene?.hero;
    if (!hero) return;
    const pointer = scene.input.activePointer;
    const cursorPoint = pointer.positionToCamera(mainScene.cameras.main) as Phaser.Math.Vector2;
    hero.direction = getSpinDirection(hero, cursorPoint);
    window.dispatchEvent(new CustomEvent("HERO_ATTACK"));
  });
  window.addEventListener("blur", () => {
    if (!isCanvasAttackHeld) return;
    isCanvasAttackHeld = false;
    window.dispatchEvent(new CustomEvent("HERO_ATTACK"));
  });
  window.addEventListener("HERO_AIM_START", (e) => {
    const hero = mainScene?.hero;
    if (!hero) return;
    if (isTypableFieldActive()) return;
    const { spell, spellName, base } = hero.getAbilityDetails(e?.detail);
    const slot = e?.detail;
    if (slot === undefined) return;
    /* One action at a time: a press while another is held, cast or aimed is dropped, leaving that
     * one alone, so letting go of it still fires or ends it */
    if (isHeroBusy(hero)) return;
    /* A spell pressed on cooldown waits and goes once it can (see cast-buffer.ts) */
    if (!isThrowable(base) && !isReadyToCast(hero, slot)) return bufferCast(slot);
    /* A ball aims like a ranged shot: hold to aim, let go to throw */
    if (isThrowable(base)) {
      hero.pressedAbilitySlot = e?.detail;
      hero.state.isAiming = true;
      hero.state.aimingBall = base;
      gameElement.style.cursor = "none";
      scene.socket.emit("updateState", { isAiming: true, aimingBall: base });
      return;
    }
    /* A charged spell or a buff starts filling on the press, rooting the hero: letting go fires
     * the charged one, the buff lands on its own */
    if (startsOnPress(hero, slot) && hero.canCastSpell(slot, false)) {
      hero.queuedCastSlot = slot;
      hero.queuedCastAt = Date.now();
      hero.isQueuedCastReleased = false;
    }
    if (!isAimed(spell)) {
      hero.pressedAbilitySlot = e?.detail;
      return;
    }

    /* A spell on cooldown, or too dear, can't be aimed, and letting go of it won't cast it */
    if (hero.canCastSpell(e?.detail, false)) {
      hero.pressedAbilitySlot = e?.detail;
      hero.state.isAiming = true;
      hero.state.aimingSpellName = spellName;
      /* A lunge taps like a dodge: a tap goes the way you're heading, a hold aims */
      hero.state.aimPressedAt = spell.delivery.type === "dash" ? Date.now() : undefined;
      gameElement.style.cursor = "none";
      scene.socket.emit("updateState", { isAiming: hero.state.isAiming });
    }
  });
  window.addEventListener(
    "HERO_ATTACK", // we let go of the attack button
    (e) => {
      const hero = mainScene?.hero;
      if (!hero) return;

      /* Only the release of a press that was taken: one dropped while busy leaves the aim alone */
      if (!hero.state.isHoldingAttack) return;
      gameElement.style.cursor = "default";

      /* Every attack lands on release, so holding can't spam swings (and can later charge one) */
      releaseAttack(hero);
      hero.state.chargeStartedAt = undefined;

      // release these states
      hero.state.isAiming = false;
      hero.state.isHoldingAttack = false;

      scene.socket.emit("updateState", {
        isAiming: hero.state.isAiming,
        isHoldingAttack: hero.state.isHoldingAttack,
      });
    },
  );
  window.addEventListener("HERO_ATTACK_START", (e) => {
    if (!mainScene?.hero) return;
    const hero = mainScene?.hero;

    clearBufferedCast();
    /* Attacking while aiming or casting a spell calls the spell off, and the attack starts
     * charging in its place (the server hears the cancel first) */
    if (hero.isCasting) scene.socket.emit("cancelCast");
    if (hero.queuedCastSlot !== undefined || hero.pressedAbilitySlot !== undefined) {
      hero.queuedCastSlot = undefined;
      hero.pressedAbilitySlot = undefined;
      stopAiming(hero);
    }

    /* The bar's charge; the server times the real one from when it hears this press. A weapon
     * spell (flame slash) can't be drawn before it's ready, as a bow can't: it fills from then */
    if (!hero.state.isHoldingAttack) {
      const spellName = e?.detail ? hero.getAbilityDetails(e.detail).spellName : undefined;
      const readyAt = spellName
        ? getCastReadyAt({
            spellName,
            lastCast: hero.state.lastCast,
            castDelay: hero.stats?.castDelay,
          })
        : 0;
      hero.state.chargeStartedAt = Math.max(Date.now(), readyAt);
    }
    hero.state.isHoldingAttack = true;
    hero.state.lastAbilitySlot = e?.detail;
    hero.state.aimingSpellName = null;

    if (hero.hasRangedWeapon()) {
      hero.state.isAiming = true;
      gameElement.style.cursor = "none";
    }
    scene.socket.emit("updateState", {
      isAiming: hero.state.isAiming,
      isHoldingAttack: hero.state.isHoldingAttack,
    });
  });
  const releaseAttack = (hero: NonNullable<SceneMain["hero"]>) => {
    const { lastAbilitySlot: abilitySlot } = hero.state;
    if (hero.hasRangedWeapon()) {
      updateAttackCooldown(hero);
      const castAngle = hero.state.lastAngle;
      return hero.doAttack?.({ count: 1, castAngle, direction: hero.direction });
    }
    /* A melee swing goes the way you aim or push, never a stale aim (it sends what it strikes) */
    const castAngle = getSwingAngle(hero, scene.joystick);
    if (!hero.canAttack() || hero.state.isAttacking) return;
    const count = hero.getNextSwing();
    /* A little after the server's own readiness, so it never turns the swing down */
    const { stats, state } = hero;
    if (getSwingCooldown(state, stats, Date.now() - 60).timeRemaining > 0) return;
    if (abilitySlot) {
      updateSpellCooldown(hero, abilitySlot);
      if (hero.canCastSpell(abilitySlot, false)) updateAttackCooldown(hero);
    } else {
      updateAttackCooldown(hero);
    }
    const now = Date.now();
    const charge = getHeldCharge(hero, count, now);
    const heldMs = getHeldMs(hero, now);
    hero.doAttack?.({ count, castAngle, direction: hero.direction, abilitySlot, heldMs });
    /* A charge past a tap with two blades swipes the other one too, a weapon spell's too; the
       server swings it on its own */
    if (isDoubleStrike(charge, hero) && swingsBlade(hero.getAbilityDetails(abilitySlot).spell)) {
      const followUp = {
        count: otherHand(count),
        castAngle,
        direction: hero.direction,
        abilitySlot,
      };
      hero.scene.time.delayedCall(SWING_MS, () =>
        hero.doAttack?.({ ...followUp, isFollowUp: true }),
      );
    }
  };
  /** A thrown ball stays in the hand until its flight takes it (see ball-in-hand.ts). */
  const stopAiming = (hero: NonNullable<SceneMain["hero"]>, isThrown = false) => {
    hero.state.isAiming = false;
    hero.state.aimingSpellName = null;
    if (isThrown || !hero.state.aimingBall) {
      scene.socket.emit("updateState", { isAiming: false });
    } else {
      hero.state.aimingBall = null;
      scene.socket.emit("updateState", { isAiming: false, aimingBall: null });
    }
    gameElement.style.cursor = "default";
  };
  /* Thrown, it flies as a spell the server starts; whatever it hits struggles in `capturing` */
  let lastThrowAt: number | undefined;
  const throwBall = (
    hero: NonNullable<SceneMain["hero"]>,
    item: { id?: string; base?: string },
    location: string,
  ) => {
    /* Too soon: the server would refuse it anyway */
    const cooldown = getSpellCooldown(item?.base);
    if (!item?.id || Date.now() - (lastThrowAt ?? -Infinity) < cooldown) return false;
    lastThrowAt = Date.now();
    updateThrowCooldown(item.base as string);
    socket.emit("throwItem", { location, item: { id: item.id }, angle: hero.state.lastAngle ?? 0 });
    return true;
  };
  window.addEventListener("HERO_ABILITY", (e) => {
    const hero = mainScene?.hero;
    const abilitySlot = e?.detail;
    if (releaseBufferedCast(abilitySlot, Date.now())) return;
    /* Only the release of a press that was taken: not one made mid-cast, nor one an attack called off */
    if (!hero || hero.pressedAbilitySlot !== abilitySlot) return;
    hero.pressedAbilitySlot = undefined;
    const { type, spell, cast, base, id } = hero.getAbilityDetails(abilitySlot);
    /* A charged spell fires now, as full as the server timed it; one still starting fires as it starts */
    if (isChargedAbility(hero.getAbilityDetails(abilitySlot))) {
      if (hero.isCasting) releaseHeroCast(hero);
      else if (hero.queuedCastSlot === abilitySlot) hero.isQueuedCastReleased = true;
      else stopAiming(hero);
      return;
    }
    /* A channelled spell (a bandage) works while held: letting go ends it */
    if (isChannelledAbility(hero.getAbilityDetails(abilitySlot))) {
      if (hero.isCasting) releaseHeroCast(hero);
      return;
    }
    /* A buff started on the press and lands on its own: letting go must not cast it again */
    if (startsOnPress(hero, abilitySlot)) return;
    /* Instant spells cut in mid-cast; a timed one waits its turn */
    if (hero.isCasting && cast?.castTime) return;

    if (isThrowable(base)) {
      return stopAiming(hero, throwBall(hero, { id, base }, "abilities"));
    }

    if (type === "spell" && cast?.castTime) {
      /*
       * Letting go starts the cast, once the hero has stopped (see hero-movement.ts), so a tap
       * still works while slowing down. Aiming stays on: the spell fires where you aim at the end.
       */
      if (hero.canCastSpell(abilitySlot, false)) {
        hero.queuedCastSlot = abilitySlot;
        hero.queuedCastAt = Date.now();
      }
    } else if (type === "spell") {
      /* Tell the UI to update the cooldown */
      updateSpellCooldown(hero, abilitySlot);

      const isTapped = spell.delivery.type === "dash" && isTap(hero.state, Date.now());
      hero?.doCast?.({
        abilitySlot,
        castAngle: isTapped ? getHeadingAngle(hero) : hero?.state?.lastAngle,
      });

      stopAiming(hero);
    }
  });
  window.addEventListener("HERO_CAST_ENDED", (e) => {
    const hero = mainScene?.hero;
    if (!hero) return;
    if (e.detail != null) {
      /* The server landed it: the cooldown starts now, whatever the hero guessed */
      updateSpellCooldown(hero, e.detail, true);
      const spellName = hero.abilities?.[e.detail]?.base;
      const now = Date.now();
      hero.state.lastCast.global = now;
      if (spellName) hero.state.lastCast[spellName] = now;
    }
    stopAiming(hero);
  });
  /* TODO: Move to server and create a consumeItemFunction */
  window.addEventListener("HERO_USE_ITEM", (e) => {
    const hero = mainScene?.hero;
    const { item, location } = e?.detail ?? {};

    /* One action at a time: nothing is used mid-charge, mid-cast or mid-aim */
    if (!hero || isHeroBusy(hero)) return;
    if (isThrowable(item?.base)) return throwBall(hero, item, location);
    if (!hero.checkCastReady()) return;

    /* If it is food we are trying to consume it */
    if (CONSUMABLES_BASES?.includes(item?.base)) {
      /* Tell the UI to update the cooldowns */
      if (item.base === "food") {
        const abilitySlot = Object.keys(hero.abilities ?? {}).find(
          (slot) => hero.abilities?.[slot]?.id === item?.id,
        );
        if (location === "abilities" && abilitySlot) {
          updateSpellCooldown(hero, abilitySlot);
        }
      }
      if (POTION_BASES.includes(item.base)) {
        if (hero.state.isPotioning) return; /* TODO: Needs to happen serverside */
        updatePotionCooldown(hero);
      }
    }

    socket.emit("consumeItem", { item: { ...item }, location });

    window.dispatchEvent(
      new CustomEvent("AUDIO_ITEM_CONSUME", {
        detail: item,
      }),
    );
  });
  window.addEventListener("HERO_GRAB", () => {
    const hero = mainScene?.hero;
    hero?.doGrab?.();
  });
  window.addEventListener("AUDIO_ITEM_CONSUME", (e) => {
    const hero = mainScene?.hero;
    playAudio({ scene: mainScene, audioKey: "item-bubble", caster: hero });
  });
  window.addEventListener("AUDIO_ITEM_SELL", (e) => {
    const hero = mainScene?.hero;
    playAudio({ scene: mainScene, audioKey: "item-sell", caster: hero });
  });
  window.addEventListener("ITEM_DRAG", (e) => {
    const hero = mainScene?.hero;
    const pointer = scene.input.activePointer;
    pointer.x = e?.detail.x;
    pointer.y = e?.detail.y;
    const cursorPoint = pointer.positionToCamera(mainScene.cameras.main) as Phaser.Math.Vector2;
    const direction = getSpinDirection({ x: hero.x, y: hero.y + hero.bodyOffsetY }, cursorPoint);

    if (hero?.direction !== direction) {
      hero.direction = direction;
      scene.socket.emit("changeDirection", { direction });
    }
  });
}

/** Whether a spell starts casting on the press: a charged one, or a timed one aimed at no one (a buff). */
function startsOnPress(hero: Player, slot: AbilitySlot) {
  const ability = hero.getAbilityDetails(slot);
  if (isChargedAbility(ability)) return true;
  return ability.type === "spell" && !!ability.cast?.castTime && !isAimed(ability.spell);
}
