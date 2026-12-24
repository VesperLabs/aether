import Phaser from "phaser";
import { DEVICE_USER_SETTINGS } from "@/client/net/device-settings";
import type { UserSettings } from "@/rules/world";
import type { ClientGameSocket, PartyMessage } from "@/network";
import type { Season } from "@/content";
import type { Player } from "@/client/views/player";
import { netInterp } from "@/client/net/scene-interpolation";
import { applyPose } from "@/client/net/apply-pose";
import { easeHeroCorrection } from "@/client/net/position-correction";
import { bindSceneSocket } from "@/client/net/scene-socket";
import { changeMusic, setMusicVolume } from "@/client/audio/music";
import { getPlayer, getNpc, getNpcs, getPlayers } from "./scene-entities";
import { enableDoors, initCamera } from "./main-map";
import { fitTourCamera } from "./observer-tour";
import { checkProximities } from "./proximity";
import { createDaylight, updateDaylight } from "./daylight";
import { updateClouds } from "./clouds";
import { updateFog } from "./fog";
import { updateOvercast } from "./overcast";
import { updateStormStrength } from "./storm-strength";
import { updatePrecipitation } from "./precipitation";
import { updateRainSplashes } from "./rain-splashes";
import { animateMinimap, layoutMinimap, placeMinimap, updateMinimap } from "./minimap";
import { checkHeroArea } from "./area-changed";

/** A remote player close enough to the hero to video chat with. */
export interface NearbyPlayer {
  socketId: string;
  peerId?: string | null;
}

export class SceneMain extends Phaser.Scene {
  /** Set by `heroInit`; absent while observing from the login screen. */
  declare hero: Player;
  lastUpdateTime: number;
  declare loots: Phaser.Physics.Arcade.Group;
  declare npcs: Phaser.Physics.Arcade.Group;
  declare players: Phaser.Physics.Arcade.Group;
  declare doors: Phaser.Physics.Arcade.StaticGroup;
  declare signs: Phaser.Physics.Arcade.StaticGroup;
  declare map: Phaser.Tilemaps.Tilemap;
  declare animatedTiles?: { init(map: Phaser.Tilemaps.Tilemap): void };
  declare roomName: string;
  /** The world's season; the room may show its own (see `map-season`). */
  season: Season = "summer";
  declare minimap?: Phaser.Cameras.Scene2D.Camera;
  /** The hero's party. Lives here, not on the hero, which is rebuilt in every room. */
  party?: PartyMessage | null;
  nearbyRemotePlayers: NearbyPlayer[];
  /** The next observed room is revealed over the login cover rather than faded in. */
  isTourHidden = true;
  socket: ClientGameSocket;
  /** The wiki login ticket this page arrived with, until it is sent. */
  ticket: string | null;
  userSettings: UserSettings;
  constructor(socket: ClientGameSocket, ticket: string | null) {
    super({ key: "SceneMain" });
    this.socket = socket;
    this.ticket = ticket;
    this.lastUpdateTime = 0;
    this.userSettings = DEVICE_USER_SETTINGS;
    this.nearbyRemotePlayers = [];
  }

  create() {
    const scene = this;

    createDaylight(scene);

    bindSceneSocket(scene);
    /* Logged in on the wiki. Only now: `heroInit` before the scene listens would never draw it */
    if (scene.ticket) scene.socket.emit("ticketLogin", { ticket: scene.ticket });
    scene.ticket = null;

    const onVideoChatStreamReady = () => {
      for (const { peerId, socketId } of scene.nearbyRemotePlayers ?? []) {
        if (peerId && socketId) {
          window.dispatchEvent(
            new CustomEvent("HERO_NEAR_PLAYER", { detail: { peerId, socketId } }),
          );
        }
      }
    };
    window.addEventListener("VIDEO_CHAT_STREAM_READY", onVideoChatStreamReady);
    scene.events.once("shutdown", () => {
      window.removeEventListener("VIDEO_CHAT_STREAM_READY", onVideoChatStreamReady);
    });

    // Add event listener for window resize
    this.scale.on(
      "resize",
      () => {
        if (scene.hero) initCamera(scene, scene.hero);
        else fitTourCamera(scene);
        /* Kept in the corner, and smaller on a small screen */
        placeMinimap(scene);
      },
      this,
    );
  }
  // user setting functions
  toggleMusic(value: boolean) {
    return value ? changeMusic(this) : this.sound.stopAll();
  }
  setMusicVolume(value: number) {
    setMusicVolume(this, value);
  }
  toggleMinimap(value: boolean) {
    // Before the map and hero load it is still unplaced at the top-left; layoutMinimap shows it then
    if (this.map && this.hero) {
      /* Built on first show, so it needs placing and following first */
      if (value && !this.minimap) {
        /* Hidden again, so it grows out of its centre rather than popping in whole */
        layoutMinimap(this, this.hero)?.setVisible(false);
      }
      animateMinimap(this, value);
    } else this.minimap?.setVisible(false);
  }
  toggleCharLevels() {
    const scene = this;
    [...getPlayers(scene), ...getNpcs(scene)].forEach((a) => a.updateUserName());
  }
  update(time: number, delta: number) {
    const elapsedTime = time - this.lastUpdateTime;
    if (!this.socket) return;
    const hero = this.hero?.body ? this.hero : undefined;

    if (hero) easeHeroCorrection(hero, delta);

    /* Remote characters only: the hero is predicted locally. */
    const poses = netInterp.sample(performance.now());
    if (poses) {
      for (const [id, pose] of poses.players) {
        const player = getPlayer(this, id);
        if (player && !player.isHero) applyPose(player, pose);
      }
    }

    if (hero) {
      enableDoors(this);
      updateMinimap(this);
      checkProximities(this, time);
      checkHeroArea(hero.x, hero.y);
    }

    updateDaylight(this);
    updateClouds(this, delta);
    updateFog(this, delta);
    updateStormStrength(this, delta);
    updateOvercast(this, delta);
    updatePrecipitation(this, delta);
    updateRainSplashes(this, delta);

    if (poses) {
      for (const [id, pose] of poses.npcs) {
        const npc = getNpc(this, id);
        if (npc) applyPose(npc, pose);
      }
    }

    /* Send an update to the UI every 2 seconds.
    This is really only for the PARTY UI hud.
    Probably can check if the hero is in a party before we do this
    to save some resources */
    if (elapsedTime >= 1000 && this.party) {
      window.dispatchEvent(
        new CustomEvent("UPDATE_ROOM_PLAYERS", {
          detail: { players: this?.players?.getChildren?.() },
        }),
      );
      this.lastUpdateTime = time;
    }
  }
}
