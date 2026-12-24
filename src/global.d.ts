interface Item {
  id: string;
  key: string;
  level: number;
  rank?: number;
  rarity: string;
  stats?: Record<string, number>;
  name: string;
  base: string;
  slot: string;
  texture: string;
  tint?: string;
  attackTint?: string;
  amount?: number;
  type?: string;
  requirements?: Record<string, any>;
  cost?: number;
  effects?: Record<string, any>;
  buffs?: Record<string, any>;
  triggers?: Array<Trigger>;
  percentStats?: Record<string, number>;
  setName?: string;
  tier?: number;
  mods?: (string | null)[];
  fixedMod?: string;
  space?: number;
  items?: Array<Item>;
}

interface Loot {
  id: string;
  roomName: string;
  x: number;
  y: number;
  item: Item;
  dropTime: number;
  expiredSince?: number;
  texture?: string;
  grabMessage?: boolean;
  isPermanent?: boolean;
  ownerIds?: string[];
}

interface Drop {
  item: string | { key: string; slots?: number };
  chance: integer;
  amount?: readonly [number, number];
}

interface ServerMetrics {
  totalPlayers: number;
  playersOnline: number;
  npcsLoaded: number;
  doorsLoaded: number;
  lootsOnGround: number;
  serverSpawnTime: number;
  serverTime: string;
  upTime: number;
  ping: number;
}

interface Coordinate {
  x: number;
  y: number;
}

type Room = import("@/rules/world").RoomData;

type Elements = "earth" | "fire" | "water" | "light" | "physical" | "holy";

interface Hit {
  type: string;
  isCritical?: boolean;
  /** Landed from behind with a backstab readied. */
  isBackstab?: boolean;
  /** Taken from `from` and given to `to` by an attack's steal stats. */
  isDrain?: boolean;
  /** A death that was a catch: the body goes into a ball instead of dissolving. */
  isCaught?: boolean;
  amount?: number;
  buffName?: string;
  elements?: Array<Elements>;
  from: string;
  to: string;
}

interface Buff {
  name: string;
  level: number;
  duration: number;
  stats: Record<string, any>;
  percentStats?: Record<string, any>;
  spawnTime: any;
  isExpired?: boolean;
  dispelInCombat?: boolean;
  dispelOnHit?: boolean;
  dispelOnWeaponHit?: boolean;
  dispelBeforeAttack?: boolean;
  dispelAfterAttack?: boolean;
}

type CharClass = "warrior" | "rogue" | "mage" | "cleric";

type ControlScheme = "click" | "joystick";

interface UserSettings {
  playMusic: boolean;
  /** 0 to 1 slider position, see `musicGain` */
  musicVolume: number;
  playSfx: boolean;
  /** 0 to 1 slider position */
  sfxVolume: number;
  /* Kept once for desktop and once for mobile (`…OnMobile`), unset until chosen: see
   * client/net/device-settings.ts */
  showMinimap?: boolean;
  showMinimapOnMobile?: boolean;
  controlScheme?: ControlScheme;
  controlSchemeOnMobile?: ControlScheme;
  videoChat: boolean;
  charLevels: boolean;
  screenShake: boolean;
}

interface SpawnPoint {
  x: number;
  y: number;
  roomName: string;
}

interface FullCharacterState {
  id: string;
  socketId: string;
  peerId?: string;
  roomName: string;
  direction: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  stats: any;
  state: any;
  buffs: Array<Buff>;
  equipment: Record<string, Item>;
  inventory: any;
  abilities: Record<number, Item>;
  profile: any;
  kind: string;
  charClass: CharClass;
  npcKills: Record<string, integer>;
  quests: Array<import("./rules/quests").PlayerQuestRecord>;
  activeItemSlots: Array<string>;
  gold: integer;
  services?: NpcServices;
}

interface NpcServices {
  dialogues?: any;
  quests?: any;
  shop?: any;
  home?: Coordinate;
  spellcraft?: boolean;
  forge?: import("@/content").ForgeCraft;
  smelt?: boolean;
  jewelcraft?: boolean;
  /** Plays instead of the map's music while a player is talking to it. */
  music?: string;
}

/** Injected by Vite at build time: `package.json` version plus the short commit, e.g. "v1.2.0 (abc1234)". */
declare const __APP_VERSION__: string;
