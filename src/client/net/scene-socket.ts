import { refreshHud } from "@/client/hud-refresh";
import { forThisDevice, localName } from "./device-settings";
import { setControlScheme } from "@/client/input/control-scheme";
import type { UserSettings } from "@/rules/world";
import {
  decodeRoomPoses,
  decodeTickVitals,
  type CharacterStatus,
  type FullCharacterWire,
} from "@/network/sync";
import { hideWorld, revealWorldWhenSettled } from "@/client/scenes/world-reveal";
import { enterRoom, whenRoomLoaded } from "@/client/scenes/enter-room";
import { changeSeason } from "@/client/scenes/map-season";
import { setWeather } from "@/client/scenes/clouds";
import { setDayClock } from "@/client/scenes/world-clock";
import { LOGIN_FADE_MS } from "@/client/scenes/login-fade";
import type { ServerToClientEvents } from "@/network";
import { onRoomObserved, stopObserverTour } from "@/client/scenes/observer-tour";
import { netInterp } from "@/client/net/scene-interpolation";
import { getOneWayLatency } from "@/client/net/latency";
import { nameShot, playShotImpacts, stickShotIn } from "@/client/views/shot-impact";
import { burstFuseBomb } from "@/client/views/fuse-bomb";
import { nameLyingSpell, placeLyingSpell, strikeLyingSpell } from "@/client/views/struck-spells";
import { getWindupSeenMs } from "@/rules/movement";
import { recordPoseArrival } from "@/client/net/net-stats";
import { idOfNetId } from "@/client/net/net-ids";
import { correctHeroPosition } from "@/client/net/position-correction";
import { playCritShake, playHitImpact } from "@/client/views/hit-impact";
import { playDrainRing } from "@/client/views/drain-ring";
import type { DrainResource } from "@/rules/combat";
import { beginCast, drawCastStrike, endCast, landCast } from "@/client/views/player-actions";
import { playCastBar } from "@/client/views/cast-bar";
import { drawHitShapes } from "@/client/views/hit-shapes";
import { playLeaveDissolve, playSpawnDissolve } from "@/client/views/dissolve";
import { bindNpcSocket, settleNpcLives } from "./npc-socket";
import { bindLootSocket } from "./loot-socket";
import { bindConnectionSocket } from "./connection-socket";
import {
  addPlayer,
  getCharacter,
  getPlayer,
  removePlayer,
  getNpc,
  addNpc,
} from "@/client/scenes/scene-entities";
import type { SceneMain } from "@/client/scenes/main-scene";
import { startEffect } from "./effects";
import { bindTabResync, pausableSocket } from "./tab-resync";
import { playLevelUp } from "@/client/views/level-up";
import { initCamera, initPlayerCollision } from "@/client/scenes/main-map";

/** What a tick's vitals update on a player or npc sprite. */
interface VitalsHolder {
  stats?: Record<string, unknown> | null;
  isHero?: boolean;
  updateHpBar(): void;
}

/** What a status updates on a player or npc sprite. */
interface StatusHolder extends VitalsHolder {
  updateState(state: Record<string, unknown>): void;
  doRegen(): void;
}

/**
 * Takes the server's hp and mp from a tick. Regen and hit effects still play from their own
 * messages; this keeps the numbers right however many of those were missed or merged.
 */
function applyTickVitals(character: VitalsHolder, v: unknown) {
  const vitals = decodeTickVitals(v);
  const stats = character.stats;
  if (!vitals || !stats) return;
  const keys = Object.keys(vitals) as (keyof typeof vitals)[];
  if (keys.every((key) => stats[key] === vitals[key])) return;
  Object.assign(stats, vitals);
  character.updateHpBar();
  if (character.isHero) refreshHud();
}

/** Registers every server message the main scene reacts to. */
export function bindSceneSocket(scene: SceneMain) {
  /* Paused while the tab is hidden; back, it rebuilds from a fresh `heroInit` */
  bindTabResync(scene.socket, () => !!scene.hero);
  const socket = pausableSocket(scene.socket);

  /* Arriving with a ticket, the hero's own room is next: touring one first only competes for its art */
  bindConnectionSocket(scene);
  socket.on("roomObserved", (state) => onRoomObserved(scene, state));

  socket.on("poses", (data) => {
    const now = performance.now();
    recordPoseArrival(now);
    const poses = decodeRoomPoses(data, idOfNetId);
    settleNpcLives(scene, poses);
    netInterp.add(poses, now);
  });

  socket.on("statuses", ({ p = [], n = [] }) => {
    const apply = (character: StatusHolder | undefined | null, s: CharacterStatus) => {
      if (!character) return;
      character.updateState(s.state);
      character.doRegen();
      applyTickVitals(character, s.v);
    };
    for (const s of n) apply(getNpc(scene, s.id), s);
    for (const s of p) apply(getPlayer(scene, s.id), s);
  });

  socket.on("seasonChanged", (season) => changeSeason(scene, season));
  socket.on("hourSet", setDayClock);
  socket.on("weatherChanged", setWeather);

  socket.on("partyUpdate", ({ party }) => {
    scene.party = party;
  });

  /* The first room may still be loading its art (boot loads none); every later one is there */
  const initHero: ServerToClientEvents["heroInit"] = (args, meta) => {
    const roomName = args?.players?.find((p) => p.socketId === args.socketId)?.roomName as string;
    whenRoomLoaded(scene, roomName, args?.season ?? scene.season, () => buildHeroRoom(args, meta));
  };

  const buildHeroRoom: ServerToClientEvents["heroInit"] = (args, { isRespawn, isLogin } = {}) => {
    const {
      socketId,
      players = [],
      npcs = [],
      loots = [],
      effects = [],
      season,
      hour,
    } = args ?? {};
    if (args && Object.prototype.hasOwnProperty.call(args, "userSettings")) {
      scene.userSettings = forThisDevice(args.userSettings);
      setControlScheme(scene.userSettings.controlScheme);
    }
    if (isLogin) {
      stopObserverTour(scene);
      hideWorld(scene);
    }
    const roomName = players.find((p) => p.socketId === socketId)?.roomName as string;
    const { collideLayer } = enterRoom(
      scene,
      roomName,
      { players, npcs, loots, effects, season, hour },
      socketId,
    );
    const { hero } = scene;
    if (!hero) return;
    // tell the client we are not currently entering a door.
    // this tells the hud not to send x/y events
    hero.state.isEnteringDoor = false;
    initPlayerCollision(scene, hero, [collideLayer]);
    initCamera(scene, hero);
    if (isRespawn) playSpawnDissolve(hero);
    if (isLogin) revealWorldWhenSettled(scene);
  };

  /* Who came and went since the login snapshot, while the cover closed */
  interface LoginFade {
    left: string[];
    joined: FullCharacterWire[];
  }
  let loginFade: LoginFade | null = null;
  socket.on("remove", (id) => loginFade?.left.push(id));
  socket.on("playerJoin", (user) => loginFade?.joined.push(user));

  /* The login cover closes over the observed world first, so the swap is never seen.
  Not scene.time: that fires mid-step, and the swap destroys sprites still due their update. */
  const initHeroAfterFade: ServerToClientEvents["heroInit"] = (args, meta) => {
    const fade: LoginFade = { left: [], joined: [] };
    loginFade = fade;
    setTimeout(() => {
      loginFade = null;
      initHero(args, meta);
      for (const user of fade.joined) {
        if (!getPlayer(scene, user.socketId)) addPlayer(scene, user);
      }
      for (const id of fade.left) removePlayer(scene, id);
    }, LOGIN_FADE_MS);
  };

  socket.on("heroInit", (args, meta) => {
    if (meta?.isLogin) initHeroAfterFade(args, meta);
    else initHero(args, meta);
  });

  socket.on("playerJoin", (user, { isRespawn } = {}) => {
    const player = getPlayer(scene, user.socketId);
    if (player) {
      /* TODO: Maybe update the entire player here too */
      /* Put there now; its poses hold it there until they catch up (`isJumping`) */
      player.x = user.x;
      player.y = user.y;
      if (isRespawn) {
        player?.respawn();
        playSpawnDissolve(player);
      }
    } else {
      addPlayer(scene, user);
    }
  });

  /* The server rejected our position (too fast, or inside a wall): go back to its position. */
  socket.on("positionCorrection", ({ x, y }) => {
    if (scene.hero?.body) correctHeroPosition(scene.hero, x, y);
  });

  /* Whole characters: a player's, or an NPC's that changed its gear */
  socket.on("playerUpdate", (userData, meta) => {
    const player = getCharacter(scene, userData.socketId || userData.id);
    if (!player) return;
    player.updateData(userData);
    player.updateExtas();
    if (meta?.didLevel) playLevelUp(player, userData.stats?.level);
  });

  socket.on("buffUpdate", (payload = {}) => {
    const { npcs = [], players = [], playerIdsThatLeveled = [], npcIdsThatLeveled = [] } = payload;
    for (const p of players) {
      const player = getPlayer(scene, p.id);
      if (!player) continue;
      player.updateBuffData(p);
      player.updateExtas();
      if (playerIdsThatLeveled.includes(p.id)) playLevelUp(player, p.stats?.level);
    }
    for (const n of npcs) {
      const npc = getNpc(scene, n.id);
      if (!npc) continue;
      npc.updateBuffData(n);
      npc.updateExtas();
      if (npcIdsThatLeveled.includes(n.id)) playLevelUp(npc, n.stats?.level);
    }
  });

  socket.on("characterAttack", ({ id, count, castAngle, direction, abilitySlot, ...shot }) => {
    const c = getCharacter(scene, id);
    if (!c) return;
    if (castAngle != null) c.state.lastAngle = castAngle;
    c.doAttack({
      count: count as number,
      castAngle: castAngle ?? undefined,
      direction: direction ?? undefined,
      abilitySlot: abilitySlot ?? undefined,
      ...shot,
    });
  });

  socket.on("shotFired", ({ shotKey, shotId, pierces }) => {
    nameShot(shotKey, shotId, pierces);
    nameLyingSpell(shotKey, shotId);
  });

  socket.on("knockedBack", ({ angle }) => {
    const hero = scene.hero;
    if (!hero || hero.state.isDead) return;
    hero.state.knockbackAt = Date.now();
    hero.state.knockbackAngle = angle;
  });

  socket.on("playerDodge", ({ socketId, angle }) => {
    /* A player's roll, or an NPC's (named by its id) */
    const p = getCharacter(scene, socketId);
    if (!p || p.isHero) return;
    p.state.lastDodge = Date.now();
    p.state.dodgeAngle = angle;
  });

  socket.on("characterCastSpell", ({ id, abilitySlot, castAngle, shotId }) => {
    getCharacter(scene, id)?.doCast?.({
      abilitySlot: abilitySlot ?? undefined,
      castAngle: castAngle ?? undefined,
      shotId,
    });
  });

  socket.on("characterCastStarted", ({ id, kind, castMs, isCharged }) => {
    const player = getPlayer(scene, id);
    if (player) return beginCast(player, castMs, isCharged);
    const npc = getNpc(scene, id);
    if (!npc) return;
    /* An NPC's tell fills from empty to end when the hit lands as we see it, the last moment a
     * dodge beats it */
    const oneWayMs = getOneWayLatency();
    const viewLagMs = oneWayMs + netInterp.getDelay();
    playCastBar(npc, getWindupSeenMs({ windupMs: castMs, oneWayMs, viewLagMs }), kind, isCharged);
  });

  socket.on("characterCastCancelled", ({ id }) => {
    const c = getCharacter(scene, id);
    if (!c) return;
    endCast(c);
    if (c.isHero) window.dispatchEvent(new CustomEvent("HERO_CAST_ENDED"));
  });

  socket.on("characterCastLanded", ({ id, abilitySlot, castAngle, isFollowUp, shotId }) => {
    const c = getCharacter(scene, id);
    if (!c) return;
    /* A dual-wielder's second swipe: just drawn, the cast and its cooldown are done */
    if (isFollowUp) return drawCastStrike(c, { abilitySlot, castAngle, shotId });
    landCast(c, { abilitySlot, castAngle, shotId });
    if (c.isHero) window.dispatchEvent(new CustomEvent("HERO_CAST_ENDED", { detail: abilitySlot }));
  });

  socket.on("effectStarted", (effect) => startEffect(scene, effect));

  socket.on("spellPlaced", (placed) => placeLyingSpell(scene, placed));
  socket.on("spellStruck", (struck) => {
    strikeLyingSpell(scene, struck);
    /* An arrow that struck it without piercing sticks in it */
    if (struck.stuckShotId) stickShotIn(struck.stuckShotId, struck.spellId);
  });
  socket.on("fuseBombBurst", (burst) => burstFuseBomb(scene, burst));
  socket.on("spellHitShapes", ({ spell, victim }) => {
    /* Only with this client's own debug view on: the server's DEBUG setting can differ */
    if (scene.physics.world.drawDebug) drawHitShapes(scene, spell, victim);
  });

  socket.on("characterStatChanged", ({ amount, type, id }) => {
    getCharacter(scene, id)?.takeHit({ type, amount });
  });

  socket.on("assignDamage", (hitList = []) => {
    /* The shots that carried them stick or glance off as the server says */
    playShotImpacts(hitList);
    for (const hit of hitList) {
      const victim = getNpc(scene, hit?.to) ?? getPlayer(scene, hit?.to);
      const attacker = getNpc(scene, hit?.from) ?? getPlayer(scene, hit?.from);
      playHitImpact(victim, attacker, hit);
      playCritShake(victim, attacker, hit, !!scene.userSettings.screenShake);
      /* A drain pulses a ring on the one who drank it (`to`) */
      if (hit?.isDrain) playDrainRing(victim, hit.type as DrainResource);
      victim?.takeHit?.(hit, true, attacker);
    }
  });

  bindNpcSocket(scene);
  bindLootSocket(scene);

  /* Spawned, caught, or a pet or follower following its owner in: it dissolves in */
  socket.on("npcJoin", (npc) => {
    if (!getNpc(scene, npc.id)) playSpawnDissolve(addNpc(scene, npc));
  });

  /* Put away, cleared, or gone to another room: it dissolves away, as it dissolved in */
  socket.on("npcRemove", (id) => {
    const npc = getNpc(scene, id);
    if (!npc) return;
    playLeaveDissolve(npc);
    npc.destroy();
  });

  socket.on("remove", (socketId) => removePlayer(scene, socketId));

  socket.on("updateUserSetting", (setting) => {
    const name = localName(setting.name) as keyof UserSettings | undefined;
    if (!name) return;
    const value = setting.value as never;
    scene.userSettings[name] = value;
    if (name === "musicVolume") {
      scene.setMusicVolume(value);
    }
    if (name === "controlScheme") setControlScheme(value);
    if (name === "showMinimap") {
      scene.toggleMinimap(value);
    }
    if (name === "playMusic") {
      scene.toggleMusic(value);
    }
    if (name === "charLevels") {
      scene.toggleCharLevels();
    }
  });
}
