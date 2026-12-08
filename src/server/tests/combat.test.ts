// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decodeTickVitals } from "@/network/sync";
import { getChargeTime } from "@/rules/combat";
import { applyAttackDamage, applySpellDamage } from "@/server/character-combat";
import { once, startTestServer, type TestServer } from "./test-server";
import { loginWatching, weakMobNear, type Anything } from "./combat-fixtures";

/** Combat, spells and buffs over real sockets against the in-process game server. */
let server: TestServer;
const login = (charClass: string) => loginWatching(server, charClass);

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

describe("attacking", () => {
  it("attacks a mob until it dies, and the killer gets exp and kill credit", async () => {
    const { socket, world, player, events } = await login("warrior");
    const { mob, place } = weakMobNear(world, player, { x: 0, y: 0 });
    const expBefore = player.stats.exp;

    await server.until(socket, () => mob.state.isDead, {
      step: () => {
        place();
        socket.emit("attack", { count: 1, direction: "down", castAngle: 0 });
      },
      everyMs: 150,
    });

    const hits = events.assignDamage.flat();
    expect(hits.some((hit) => hit.type === "death" && hit.to === mob.id)).toBe(true);
    expect(hits.some((hit) => hit.type === "exp" && hit.to === player.id)).toBe(true);
    expect(mob.stats.hp).toBe(0);
    expect(player.stats.exp).toBeGreaterThan(expBefore);
    expect(player.npcKills[mob.name]).toBeGreaterThan(0);
  });

  it("a mob that is hit locks onto the attacker's socket id", async () => {
    const { socket, world, player } = await login("warrior");
    const { mob, place } = weakMobNear(world, player, { x: 0, y: 0 });
    mob.stats.hp = mob.stats.maxHp = 100000;
    player.id = "not-the-socket-id";

    await server.until(socket, () => mob.stats.hp < 100000, {
      step: () => {
        place();
        socket.emit("attack", { count: 1, direction: "down", castAngle: 0 });
      },
      everyMs: 150,
    });

    expect(mob.state.lockedPlayerId).toBe(socket.id);
  });

  it("does not attack again before the attack delay has passed", async () => {
    const { socket, world, player } = await login("warrior");
    let swings = 0;
    world.events.on("characterAttacked", ({ characterId }: Anything) => {
      if (characterId === player.characterId) swings++;
    });
    socket.emit("attack", { count: 1, direction: "down", castAngle: 0 });
    socket.emit("attack", { count: 1, direction: "down", castAngle: 0 });
    await server.run(socket, 150);
    expect(player.state.isAttacking).toBe(true);
    expect(swings).toBe(1);
  });
});

describe("charging", () => {
  const release = (socket: Anything) => {
    socket.emit("attack", { count: 1, direction: "down", castAngle: 0 });
    socket.emit("updateState", { isHoldingAttack: false });
  };

  it("a tap swings with no charge, at the weapon's min damage", async () => {
    const { socket, player } = await login("warrior");
    release(socket);
    await server.run(socket, 150);
    expect(player.state.isAttacking).toBe(true);
    expect(player.state.swingCharge).toBe(0);
  });

  it("holding fills the charge on the server's clock, full after the charge time", async () => {
    const { socket, player } = await login("warrior");
    const chargeTime = getChargeTime(player.stats);
    socket.emit("updateState", { isHoldingAttack: true });
    await server.run(socket, chargeTime / 2);
    release(socket);
    await server.run(socket, 50);
    expect(player.state.swingCharge).toBeGreaterThan(0.4);
    expect(player.state.swingCharge).toBeLessThan(0.6);

    await server.run(socket, 2000);
    socket.emit("updateState", { isHoldingAttack: true });
    await server.run(socket, chargeTime + 100);
    release(socket);
    await server.run(socket, 50);
    expect(player.state.swingCharge).toBe(1);
  });

  it("a dodge drops the held charge", async () => {
    const { socket, player } = await login("warrior");
    socket.emit("updateState", { isHoldingAttack: true });
    await server.run(socket, getChargeTime(player.stats));
    socket.emit("castSpell", { abilitySlot: 7, castAngle: 0 });
    await server.run(socket, 50);
    release(socket);
    await server.run(socket, 50);
    expect(player.state.swingCharge).toBeLessThan(0.1);
  });
});

describe("casting spells", () => {
  it("casts a spell, pays its mana, and respects the cast delay", async () => {
    const { socket, player, events } = await login("mage");
    const mpCost = player.abilities[1].cast.mpCost;

    socket.emit("startCast", { abilitySlot: 1 });
    socket.emit("startCast", { abilitySlot: 1 });
    await server.run(socket, 300);
    socket.emit("releaseCast", { castAngle: 0 });
    await server.run(socket, 300);

    const mpPayments = events.characterStatChanged.filter((e) => e.type === "mp");
    expect(mpPayments).toEqual([expect.objectContaining({ amount: -mpCost })]);
    expect(player.state.lastCast.fireball).toBeGreaterThan(0);
  });

  it("a charged spell pays nothing until let go, and only fires through startCast", async () => {
    const { socket, player, events } = await login("mage");
    socket.emit("castSpell", { abilitySlot: 1, castAngle: 0 });
    socket.emit("startCast", { abilitySlot: 1 });
    /* Fireball fills in 250ms, then holds full until it is let go */
    await server.run(socket, 600);
    expect(events.characterStatChanged.filter((e) => e.type === "mp")).toHaveLength(0);
    socket.emit("releaseCast", { castAngle: 0 });
    await server.run(socket, 50);
    expect(events.characterStatChanged.filter((e) => e.type === "mp")).toHaveLength(1);
    expect(player.pendingCast).toBeUndefined();
  });

  it("moving does not cancel a cast, but a moving player cannot start one", async () => {
    const { socket, player, events } = await login("mage");
    player.vx = 50;
    socket.emit("startCast", { abilitySlot: 1 });
    await server.run(socket, 100);
    expect(player.pendingCast).toBeUndefined();

    player.vx = 0;
    socket.emit("startCast", { abilitySlot: 1 });
    await server.run(socket, 100);
    player.vx = 50;
    socket.emit("releaseCast", {});
    await server.run(socket, 100);
    expect(events.characterStatChanged.filter((e) => e.type === "mp")).toHaveLength(1);
  });

  it("a roll mid-cast starts the charge over, still held, like a drawn bow", async () => {
    const { socket, player } = await login("mage");
    socket.emit("startCast", { abilitySlot: 1 });
    await server.run(socket, 500);
    const startedAt = player.pendingCast?.startedAt ?? 0;
    socket.emit("castSpell", { abilitySlot: 7, castAngle: 0 });
    await server.run(socket, 50);
    expect(player.pendingCast?.startedAt).toBeGreaterThan(startedAt);
  });

  it("roots the caster: a step sent mid-cast is put back", async () => {
    const { socket, player } = await login("mage");
    const { x, y } = player;
    socket.emit("startCast", { abilitySlot: 1 });
    await server.run(socket, 100);
    const correction = once(socket, "positionCorrection");
    socket.emit("playerInput", { x: x + 3, y, vx: 100, vy: 0, d: 3 });
    expect((await correction)[0]).toEqual({ x, y });
    expect(player.x).toBe(x);
  });

  it("faces the caster toward its aim until the spell fires, whatever its client says", async () => {
    const { socket, player } = await login("mage");
    socket.emit("changeDirection", { direction: "up", lastAngle: Math.PI });
    socket.emit("startCast", { abilitySlot: 1 });
    await server.run(socket, 100);
    expect(player.direction).toBe("left");
    socket.emit("changeDirection", { direction: "up", lastAngle: Math.PI / 2 });
    await server.run(socket, 50);
    expect(player.direction).toBe("down");
    socket.emit("releaseCast", {});
    await server.run(socket, 100);
    socket.emit("changeDirection", { direction: "up" });
    await server.run(socket, 50);
    expect(player.direction).toBe("up");
  });

  it("cancelling a cast costs nothing and starts no cooldown", async () => {
    const { socket, player, events } = await login("mage");
    socket.emit("startCast", { abilitySlot: 1 });
    await server.run(socket, 200);
    expect(player.pendingCast).toBeDefined();
    socket.emit("cancelCast");
    await server.run(socket, 600);
    expect(player.pendingCast).toBeUndefined();
    expect(events.characterStatChanged.filter((e) => e.type === "mp")).toHaveLength(0);
    expect(player.state.lastCast.fireball).toBeFalsy();
  });

  it("a start sent mid-cast is answered, so the client never waits on a cast it won't get", async () => {
    const { socket, player } = await login("mage");
    const cancels: Anything[] = [];
    socket.on("characterCastCancelled", (payload: Anything) => cancels.push(payload));
    socket.emit("startCast", { abilitySlot: 1 });
    await server.run(socket, 100);
    socket.emit("startCast", { abilitySlot: 1 });
    await server.run(socket, 100);
    expect(cancels).toEqual([{ id: player.socketId }]);
  });

  it("calling off a cast the server has no record of still frees the client", async () => {
    const { socket, player } = await login("mage");
    const cancels: Anything[] = [];
    socket.on("characterCastCancelled", (payload: Anything) => cancels.push(payload));
    socket.emit("cancelCast");
    await server.run(socket, 100);
    expect(cancels).toEqual([{ id: player.socketId }]);
  });

  /* Stealth takes time to cast, like every spell, so it goes through startCast */
  it("a rogue casting stealth becomes stealthed", async () => {
    const { socket, player } = await login("rogue");
    socket.emit("startCast", { abilitySlot: 1 });
    await server.until(socket, () => player.hasBuff("stealth"), { maxMs: 3000 });
  });

  it("a cast refused for its cost does not start the spell's cooldown", async () => {
    const { socket, player } = await login("rogue");
    player.stats.mp = 0;
    socket.emit("startCast", { abilitySlot: 1 });
    await server.run(socket, 100);
    expect(player.state.lastCast.stealth).toBeFalsy();
    player.stats.mp = player.stats.maxMp;
    socket.emit("startCast", { abilitySlot: 1 });
    await server.until(socket, () => player.hasBuff("stealth"), { maxMs: 3000 });
  });

  it("statuses carry the server's hp and mp, so the client's copy matches through costs", async () => {
    const { socket, player } = await login("rogue");
    /* Keep the latest status the way the client does: each one replaces the last */
    let mine: Anything = null;
    socket.on("statuses", ({ p = [] }: Anything) => {
      mine = p.find((s: Anything) => s.id === socket.id) ?? mine;
    });
    const seenMp = () => decodeTickVitals(mine?.v)?.mp;

    /* Stealth pays its mana: the client must see the new total */
    const full = player.stats.mp;
    socket.emit("startCast", { abilitySlot: 1 });
    await server.until(socket, () => player.stats.mp < full, { maxMs: 3000 });
    await server.until(socket, () => seenMp() === player.stats.mp, { maxMs: 2000 });
  });

  it("does not cast a spell the player cannot afford", async () => {
    const { socket, player, events } = await login("mage");
    player.stats.mp = 0;
    socket.emit("startCast", { abilitySlot: 1 });
    await server.run(socket, 600);
    expect(events.characterStatChanged.filter((e) => e.type === "mp")).toHaveLength(0);
  });

  it("kills a mob with a spell", async () => {
    const { socket, world, player, events } = await login("mage");
    const { mob, place } = weakMobNear(world, player, { x: 12, y: 0 });
    player.stats.mp = player.stats.maxMp;

    await server.until(socket, () => mob.state.isDead, {
      step: () => {
        place();
        player.stats.mp = player.stats.maxMp;
        socket.emit("startCast", { abilitySlot: 1 });
        socket.emit("releaseCast", {});
      },
      everyMs: 150,
    });

    expect(
      events.assignDamage.flat().some((hit) => hit.type === "death" && hit.to === mob.id),
    ).toBe(true);
  });

  it("a charged spell hits harder the longer it was held", async () => {
    const { socket, world, player, events } = await login("mage");
    const { mob, place } = weakMobNear(world, player, { x: 40, y: 0 });
    mob.stats.hp = mob.stats.maxHp = 100000;
    /* Standing still: a mob that wanders or closes in steps out of the bolt's line, and it never lands */
    mob.behaviors = { fight: false, wander: false };
    player.stats.critChance = 0;
    player.state.lastAngle = 0;
    /* The bolt's own damage, from its hit: a burn or a rest buff moves the mob's hp on its own */
    const hitFor = async (holdMs: number) => {
      const seen = events.assignDamage.length;
      const bolt = () =>
        events.assignDamage
          .slice(seen)
          .flat()
          .find((hit) => hit.type === "hp" && hit.to === mob.id && hit.from === player.id);
      player.state.lastCast = {};
      player.stats.mp = player.stats.maxMp;
      socket.emit("startCast", { abilitySlot: 1 });
      await server.run(socket, holdMs);
      socket.emit("releaseCast", { castAngle: 0 });
      await server.until(socket, () => !!bolt(), { step: place, everyMs: 50 });
      return -(bolt()?.amount ?? 0);
    };
    const tap = await hitFor(0);
    const full = await hitFor(400);
    expect(full).toBeGreaterThan(tap);
    expect(events.assignDamage.length).toBeGreaterThan(0);
  });
});

describe("buffs", () => {
  const buffNames = (update: Anything, id: string) =>
    update.players.find((p: Anything) => p.id === id)?.buffs.map((b: Anything) => b.name);

  it("applies a buff, tells the room, and removes it when it times out", async () => {
    const { socket, player, events } = await login("warrior");

    player.addBuff({ name: "evasion", level: 1, caster: player });
    expect(player.hasBuff("evasion")).toBe(true);
    const dodgeWithBuff = player.stats.dodgeChance;
    await server.until(socket, () =>
      events.buffUpdate.some((u) => buffNames(u, socket.id as string)?.includes("evasion")),
    );

    /* Pretend it was cast long ago. */
    player.getBuff("evasion").spawnTime = server.clock.now() - 60000;
    await server.until(socket, () => !player.hasBuff("evasion"));
    await server.until(socket, () =>
      events.buffUpdate.some(
        (u) =>
          buffNames(u, socket.id as string) &&
          !buffNames(u, socket.id as string).includes("evasion"),
      ),
    );
    expect(player.stats.dodgeChance).toBeCloseTo(dodgeWithBuff - 15);
  });

  it("replaces a buff of the same name instead of stacking it", async () => {
    const { player } = await login("warrior");
    player.addBuff({ name: "haste", level: 1, caster: player });
    player.addBuff({ name: "haste", level: 2, caster: player });
    expect(player.buffs.filter((b: Anything) => b.name === "haste")).toHaveLength(1);
    expect(player.getBuff("haste").level).toBe(2);
  });

  it("stun stops a player from attacking", async () => {
    const { socket, player, events } = await login("warrior");
    player.addBuff({ name: "stun", level: 1, caster: player });
    player.buffs.find((b: Anything) => b.name === "stun").duration = 60000;
    socket.emit("attack", { count: 1, direction: "down", castAngle: 0 });
    await server.run(socket, 200);
    expect(events.characterStatChanged.filter((e) => e.type === "sp")).toHaveLength(0);
  });
});

describe("killing blows", () => {
  it("a spell that kills lands none of its debuffs", async () => {
    const { world, player } = await login("mage");
    const { mob } = weakMobNear(world, player, { x: 0, y: 0 });
    const hits = applySpellDamage(player, mob, {
      effects: { minWaterDamage: 5, maxWaterDamage: 5 },
      buffs: { slow: 1 },
    } as Anything);
    expect(mob.state.isDead).toBe(true);
    expect(hits.some((hit) => hit.type === "buff")).toBe(false);
    expect(mob.buffs.some((buff: Anything) => buff.name === "slow")).toBe(false);
  });

  it("a swing that kills lands none of its debuffs", async () => {
    const { world, player } = await login("warrior");
    const { mob } = weakMobNear(world, player, { x: 0, y: 0 });
    player.stats.triggers = [
      { event: "onAttackHit", type: "debuff", name: "slow", level: 1, percent: 100 },
    ];
    const hits = applyAttackDamage(player, mob, { buffs: { stun: 1 } } as Anything);
    expect(mob.state.isDead).toBe(true);
    expect(hits.some((hit) => hit.type === "buff" && hit.to === mob.id)).toBe(false);
    expect(mob.buffs).toHaveLength(0);
  });
});
