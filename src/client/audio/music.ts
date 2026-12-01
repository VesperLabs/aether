import { getMapByName } from "@/content";
import { DEFAULT_USER_SETTINGS } from "@/rules/world";
import type { SceneMain } from "@/client/scenes/main-scene";

/** Loudest the music gets (slider at 100%): the same ceiling as sound effects, since both are mastered to about -14 LUFS. */
const MAX_MUSIC_GAIN = 0.5;

/** Slider position (0 to 1) → Phaser volume. Squared so the low end has fine control. */
const musicGain = (sliderValue = DEFAULT_USER_SETTINGS.musicVolume) =>
  Math.min(1, Math.max(0, sliderValue)) ** 2 * MAX_MUSIC_GAIN;

const FADE_IN_MS = 1500;
const FADE_OUT_MS = 600;

const isMusic = (sound: Phaser.Sound.BaseSound) => sound.key.includes("/music/");
const playingMusic = (scene: SceneMain) =>
  scene.sound.getAllPlaying().filter(isMusic) as Phaser.Sound.WebAudioSound[];

const fadeTo = (
  scene: SceneMain,
  sound: Phaser.Sound.WebAudioSound,
  volume: number,
  duration: number,
  onComplete?: () => void,
) => {
  scene.tweens.killTweensOf(sound);
  /* Not sound.volume: it reads the gain node, which stays at 1 until the audio thread catches up. */
  const { currentConfig } = sound as unknown as { currentConfig: Phaser.Types.Sound.SoundConfig };
  const from = currentConfig.volume ?? 0;
  scene.tweens.add({ targets: sound, volume: { from, to: volume }, duration, onComplete });
};

export function setMusicVolume(scene: SceneMain, sliderValue: number) {
  playingMusic(scene).forEach((s) => {
    scene.tweens.killTweensOf(s);
    s.setVolume(musicGain(sliderValue));
  });
}

const ASSETS_BASE = process.env.ASSETS_URL || "";
const assetUrl = (src: string) =>
  ASSETS_BASE ? src.replace(/^\.\/assets\//, ASSETS_BASE + "/") : src;

/**
 * The track each scene should be playing. Loads finish out of order, so a load only plays its track
 * if it is still the one wanted: otherwise two tracks end up playing at once.
 */
const wantedTrack = new WeakMap<SceneMain, string>();

const fadeOutAllBut = (scene: SceneMain, track: string) =>
  playingMusic(scene)
    .filter((s) => s.key !== track)
    .forEach((s) => fadeTo(scene, s, 0, FADE_OUT_MS, () => s.stop()));

/** Fades `track` in over whatever was playing, once it has loaded, if it is still wanted. */
const playWanted = (scene: SceneMain, track: string) => {
  if (wantedTrack.get(scene) !== track || !scene.userSettings.playMusic) return;
  fadeOutAllBut(scene, track);
  const gain = musicGain(scene.userSettings.musicVolume);
  const sound = (scene.sound.get(track) ??
    scene.sound.add(track, { volume: 0, loop: true })) as Phaser.Sound.WebAudioSound;
  /* Already playing, though it may be fading out from a moment ago */
  if (!sound.isPlaying) {
    sound.setVolume(0);
    sound.play();
  }
  fadeTo(scene, sound, gain, FADE_IN_MS);
};

/** Plays `track`, or the room's music when none is given, fading out whatever was playing. */
export function changeMusic(scene: SceneMain, track = getMapByName(scene?.roomName)?.music) {
  if (!scene.userSettings.playMusic) return; // user does not want music
  if (!track) {
    wantedTrack.delete(scene);
    return;
  }
  wantedTrack.set(scene, track);
  if (scene.cache.audio.exists(track)) return playWanted(scene, track);
  /* Faded out now, so nothing plays over the gap while it loads */
  fadeOutAllBut(scene, track);
  scene.load.audio(track, [assetUrl(track)]);
  scene.load.once(`filecomplete-audio-${track}`, () => playWanted(scene, track));
  scene.load.start();
}
