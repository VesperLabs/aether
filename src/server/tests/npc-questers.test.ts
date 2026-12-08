// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { acceptQuest } from "../actions";
import { senseQuest } from "../npc-quests";
import { performNpcAction } from "../npc-intents";
import { once, startTestServer, type TestServer } from "./test-server";
import { optedIn as optIn } from "./opted-in";

/** NPCs that opt into questing: taking, working on and turning in quests, in a real world. */
let server: TestServer;

type Anything = any;

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

const optedIn = (behaviors: Record<string, unknown>, roomName?: string) =>
  optIn(server, behaviors, roomName);

describe("questers", () => {
  it("a quester takes a kill quest from a keeper, and turns it in once its kills are done", async () => {
    const isBounty = (q: Anything) =>
      q?.objectives?.length && q.objectives.every((o: Anything) => o.type === "bounty");
    const keeper = Object.values<Anything>(server.world.npcs).find((n) =>
      n.services?.quests?.some(isBounty),
    );
    /* Its hunt reaches nowhere, so the keeper's mobs don't keep it busy */
    const { socket, npc } = await optedIn({ hunt: { range: 1 }, quest: {} }, keeper.room.name);
    npc.baseStats.level = 99;
    npc.calculateStats();
    Object.assign(npc, { x: keeper.x + 30, y: keeper.y });
    await server.until(socket, () => npc.quests.length > 0, { maxMs: 30000 });
    const quest = server.world.quests[npc.quests[0].questId];
    expect(isBounty(quest)).toBe(true);
    const goldBefore = npc.gold;
    for (const { monster, amount } of quest.objectives) {
      for (let i = 0; i < amount; i++) npc.addNpcKill(monster);
    }
    Object.assign(npc, { x: keeper.x + 30, y: keeper.y });
    await server.until(socket, () => npc.quests[0].isCompleted, { maxMs: 30000 });
    expect(npc.gold).toBeGreaterThanOrEqual(goldBefore);
  });

  it("in a party, it sees a keeper beside its player once they stand still", async () => {
    const keeper = Object.values<Anything>(server.world.npcs).find(
      (n) => n.services?.quests?.length,
    );
    const { socket, player, npc } = await optedIn(
      { hunt: { range: 1 }, quest: {}, party: {} },
      keeper.room.name,
    );
    npc.baseStats.level = 99;
    npc.calculateStats();
    npc.state.joinsParty = true;
    Object.assign(player, { x: keeper.x + 40, y: keeper.y });
    Object.assign(npc, { x: keeper.x + 30, y: keeper.y });
    const joined = once(socket, "partyUpdate");
    socket.emit("inviteToParty", npc.id);
    await joined;
    expect(npc.partyId).toBe(player.partyId);
    /* Anything it took before it joined doesn't count */
    npc.quests = [];
    await server.until(socket, () => npc.quests.length > 0, { maxMs: 30000 });
    expect(npc.partyId).toBe(player.partyId);
  });

  it("a quester with nothing to take heads for a map that suits its level", async () => {
    const { npc } = await optedIn({ hunt: { range: 1 }, quest: {} }, "wildwood");
    /* Every quest done already, so only the zones are left to choose from */
    npc.quests = Object.keys(server.world.quests).map((questId) => ({
      questId,
      isCompleted: true,
    }));
    const at = (level: number) => {
      npc.baseStats.level = level;
      npc.calculateStats();
      return senseQuest(npc);
    };
    /* The wildwood's mobs are level 1: a newcomer stays; at 27 it heads for the foothills */
    expect(at(1)).toMatchObject({ settled: true });
    expect(at(27)).toMatchObject({ headTo: "foothills" });
  });

  it("a quester with a quest unfinished stays put rather than wander off its route", async () => {
    const { npc } = await optedIn({ hunt: { range: 1 }, quest: {}, travel: { route: "roam" } });
    const questId = Object.keys(server.world.quests)[0];
    npc.quests = [{ questId, isCompleted: false }];
    expect(senseQuest(npc)).toMatchObject({ settled: true });
  });

  const roomsOf = (monster: string) =>
    new Set(
      Object.values<Anything>(server.world.npcs)
        .filter((n) => n.name === monster && !n.state.isCheatSpawned)
        .map((n) => n.room.name),
    );

  /** A one-objective quest of `type`, matching `fits`. */
  const questWhere = (type: string, fits: (objective: Anything) => boolean) => {
    const quest = Object.values<Anything>(server.world.quests).find(
      (q) => q.objectives?.length === 1 && q.objectives[0].type === type && fits(q.objectives[0]),
    );
    if (!quest) throw new Error(`no ${type} quest to test with`);
    return { quest, objective: quest.objectives[0] };
  };

  it("a quester waits for its prey to come back rather than leave the map they live in", async () => {
    const { quest, objective } = questWhere("bounty", (o) => roomsOf(o.monster).size > 1);
    const [room] = roomsOf(objective.monster);
    const { npc } = await optedIn({ hunt: { range: 1 }, quest: {} }, room);
    npc.quests = [];
    acceptQuest(npc, quest.id);
    /* Too low for any other quest a keeper here offers, so taking one doesn't hide where it goes */
    npc.stats.level = -10;
    const prey = Object.values<Anything>(server.world.npcs).filter(
      (n) => n.name === objective.monster && n.room.name === room,
    );
    prey.forEach((mob) => (mob.state.isDead = true));
    expect(npc.quests).toHaveLength(1);
    try {
      expect(senseQuest(npc).headTo).toBeUndefined();
    } finally {
      prey.forEach((mob) => (mob.state.isDead = false));
    }
  });

  it("a quester saves a visit elsewhere for after the hunting it can do where it is", async () => {
    const hunt = questWhere("bounty", (o) => roomsOf(o.monster).size > 0);
    const [room] = roomsOf(hunt.objective.monster);
    const talk = questWhere(
      "chat",
      (o) => !roomsOf(o.keeper).has(room) && roomsOf(o.keeper).size > 0,
    );
    const { npc } = await optedIn({ hunt: { range: 1 }, quest: {} }, room);
    npc.quests = [];
    acceptQuest(npc, talk.quest.id);
    acceptQuest(npc, hunt.quest.id);
    npc.stats.level = -10;
    expect(npc.quests).toHaveLength(2);
    expect(senseQuest(npc).headTo).toBeUndefined();
    /* Its hunting done, it goes */
    npc.quests.find((q: Anything) => q.questId === hunt.quest.id).isCompleted = true;
    expect(senseQuest(npc).headTo).toBe([...roomsOf(talk.objective.keeper)][0]);
  });

  it("an item quest has it hunt what drops the item, and keep the item", async () => {
    const { npc } = await optedIn({ hunt: {}, quest: {} });
    npc.quests = [];
    acceptQuest(npc, "crab-claws");
    const plan = senseQuest(npc);
    expect(plan.keep).toEqual(["crabClaw"]);
    expect(plan.prey).toContain("crab");
  });

  it("a talk quest is done by walking up to the keeper it names", async () => {
    const keeper = Object.values<Anything>(server.world.npcs).find((n) => n.name === "tudwick");
    const { npc } = await optedIn({ hunt: { range: 1 }, quest: {} }, keeper.room.name);
    npc.quests = [];
    acceptQuest(npc, "find-tudwick");
    Object.assign(npc, { x: keeper.x + 30, y: keeper.y });
    const plan = senseQuest(npc);
    expect(plan.giver).toMatchObject({ id: keeper.id, intent: "talk" });
    const talk = { type: "talkTo", npcId: keeper.id } as const;
    const quest = server.world.quests["find-tudwick"];
    /* It takes a moment, the keeper turned to it, as with a player */
    performNpcAction(npc, talk, undefined);
    expect(npc.getPlayerQuestStatus(quest).isReady).toBe(false);
    expect(keeper.talkingIds).toContain(npc.id);
    npc.errand.doneAt = server.world.now();
    performNpcAction(npc, talk, undefined);
    expect(npc.getPlayerQuestStatus(quest).isReady).toBe(true);
    expect(keeper.talkingIds).not.toContain(npc.id);
  });
});
