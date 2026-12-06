import type { Item } from "@/content";
import type { CharacterState } from "@/rules/character";
import type { PetSlots } from "@/rules/capture";
import type { LevelReward } from "@/rules/level-rewards";
import type { createBaseUser } from "./base-user";

/** A user as stored in the `users` collection. */
export type UserDocument = ReturnType<typeof createBaseUser> & {
  email: string;
  password?: string;
  npcKills?: Record<string, number>;
  spawn?: { x: number; y: number; roomName: string };
  _id?: unknown;
  activeItemSlots?: string[];
  updatedAt?: Date;
  state?: CharacterState;
  /** The pets the player keeps, by slot: the actor each is a copy of. */
  pets?: PetSlots;
  /** Rewards for levels gained, not yet picked. */
  levelRewards?: LevelReward[];
  /** Set by `/admin <password>`: this account can use cheats on any server. */
  isAdmin?: boolean;
};

/** The parts of a player the database reads when saving. */
interface SavedPlayer {
  email?: string;
  isDemoAccount?: boolean;
  charClass?: string;
  quests?: unknown;
  profile?: unknown;
  direction?: string;
  gold?: unknown;
  npcKills?: unknown;
  stats?: { hp?: number; mp?: number; exp?: number };
  equipment?: Record<string, Item | null | undefined>;
  inventory?: (Item | null)[];
  baseStats?: unknown;
  abilities?: Record<string, Item | null | undefined>;
  activeItemSlots?: unknown;
  pets?: PetSlots;
  levelRewards?: LevelReward[];
}

/** Where a player is, for saving their position. */
interface SavedMapDetails {
  email?: string;
  isDemoAccount?: boolean;
  room?: { name?: string } | null;
  roomName?: string | null;
  x?: number;
  y?: number;
  spawn?: { x: number; y: number; roomName: string };
}

export interface Database {
  getUserByEmail(args: { email?: string | null }): Promise<UserDocument | null | void>;
  getUserByLogin(args: {
    email?: string | null;
    password?: string | null;
  }): Promise<UserDocument | null | void>;
  getAllUsers(args: { page?: number; pageSize?: number; sortBy?: string }): Promise<UserDocument[]>;
  countAllUsers(): Promise<number>;
  updateUsersMaxExp(): Promise<void>;
  pruneNoobs(): Promise<void>;
  createUser(args: {
    email?: string | null;
    charClass?: string | null;
    gender?: "male" | "female";
    password?: string | null;
  }): Promise<boolean | void>;
  updateUserMapDetails(args: SavedMapDetails): Promise<void>;
  updateUserSetting(
    player: { email?: string; isDemoAccount?: boolean },
    setting: { name: string; value: unknown },
  ): Promise<void>;
  updateUser(player: SavedPlayer): Promise<void>;
  /** Gives the account the admin role, for good. */
  grantAdmin(player: { email?: string; isDemoAccount?: boolean }): Promise<void>;
}
