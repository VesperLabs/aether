# Plan: NPCs act through the same actions as players

Goal: NPCs pay costs and charge attacks like players, and can opt into more behaviors (gaining exp, looting, selling, travelling through doors) without slowing down the NPCs that don't. We get there by refactoring, not by adding a parallel NPC copy of each feature: one actions layer that players and NPCs both go through.

## Decisions

| Question                                            | Decision                                                                                                                                     |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| mp balance                                          | Fix per actor in content. No global NPC multiplier or discount.                                                                              |
| Telegraphs (the warning before an NPC attack lands) | NPCs keep longer holds than a player would. The extra hold is AI pacing in the brain ("hold this long before releasing"), not a combat rule. |
| Growth on respawn and restart                       | Not saved: an NPC resets to its content level. A save option can come later.                                                                 |
| NPC that walks into an empty (unwatched) room       | Freezes, like any NPC in an unwatched room today.                                                                                            |
| What looters may take                               | Any drop, including players' protected drops.                                                                                                |

## Where things stand

|                       | Player                                                                                                       | NPC                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Swing                 | `Player.doAttack`: checks attack ready, pays mp/hp cost, charge from `heldMs`                                | `Npc.doAttack`: no cost, charge from `fight.charge`                  |
| Spell                 | `Player.doCast` + `player-cast.ts` (cast bar, charge, release)                                               | `Npc.doCast`: no cost, flat `NPC_CHARGED_CAST_TIME`, `npc-windup.ts` |
| Messages              | `playerAttack`, `playerCastSpell`, `playerCastStarted`… sent straight from handlers by socket id             | `npcAttack`, `npcCastSpell`, `npcWindup`… sent from events by npc id |
| Client                | one set of handlers in `client/net/scene-socket.ts`                                                          | a second set                                                         |
| Loot, doors, kill exp | logic sits inside the socket handlers in `server/net/handlers/`, mixed with socket emits and `db.updateUser` | can't do any of these                                                |
| Rooms                 | can change rooms                                                                                             | `declare room` with "NPCs never leave their room"                    |

The handlers mix three jobs: transport (look up the player by socket id, reply to the sender), game logic, and persistence. Because of that mix, NPCs can't reuse any of it.

## Target shape

```
client  → handler (transport) ┐
                              ├→ server/actions/<feature>(character, intent) → rules (pure) → events
npc brain → intent ───────────┘                                                      ↓
                                      message subscribers (by character id) · persistence subscriber (players only)
```

- **Actions** take a `ServerCharacter`, never a socket. They return a result and emit events. They don't call `io`, `db` or `actor`.
- **Handlers** only look up the player, call the action, and send sender-only replies (`shotFired`, "Inventory is full").
- **The NPC brain** (`rules/npc-behavior`, pure) returns **intents** in the same shape as commands. `Npc.update` passes them to the same actions.
- **Opt-in** means the brain only scores behaviors the actor lists. The list of active behaviors is built once at spawn, so an NPC without extras costs exactly what it costs today.

### Why not route NPCs through the socket dispatcher

- Commands carry things only a client has: predicted positions in `playerInput`, `shotKey`, `heldMs` measured by the client. NPCs would have to fake them, and the anti-cheat checks (`checkMove`) would be checking the server against itself.
- Sender-only replies like `positionCorrection` and `shotFired` would go to a no-op actor. That's dead code on every NPC call.
- Movement stays as it is: NPC steering is already server-authoritative and uses the same collision rules. Only the actions need sharing.

## Phase 0: Safety net (tests only, no behavior change)

1. Characterization tests in `src/server/tests/` for what player combat does today, using `startTestServer()`:
   - attack: readiness and cost paid
   - instant cast, timed cast, charged cast with release, cancel while rooted
   - double strike
   - grabbing loot: stack, overflow into a bag, full inventory, gold
   - `enterDoor`, `respawn`
2. Scenario tests in `rules/tests/` for what NPCs do today:
   - how long telegraphs last (`NPC_WARNING_DELAY`, `NPC_EXTRA_CAST_TIME`, lunge windup)
   - charge pattern steps
   - kite and retreat
3. A tick benchmark: N NPCs in watched rooms, ms per tick, using the existing `tick-health.ts`. Record the baseline in the PR.
4. Audit player-only assumptions. Grep every `Player` field that actions touch (`socketId`, `email`, `isDemoAccount`, `quests`, party, `io.to(socketId)`, `db.*`) and list the result in the PR. That list is the to-do for phases 1–3.

## Phase 1: One identity and character-keyed events

5. Add `characterId` to `ServerCharacter`: the socket id for players, the npc id for NPCs. `findCharacter` already resolves both. Use `characterId` everywhere new.
6. Merge the event types in `rules/events.ts`:
   - `npcAttacked` and the inline `playerAttack` emit become `characterAttacked`
   - `npcCast` becomes `characterCast`
   - cast started / cancelled / landed and windup started / cancelled become `characterCastStarted` and `characterCastCancelled`
   - each payload carries `characterId` and `roomName`
7. Add `characterStatChanged` to replace the `io` call in `modifyStatIfCostExists`.
8. Message subscribers: one file each (`combat-messages.ts`, …) turns events into socket messages. Players' own swings and casts are predicted on their client, so the subscriber skips the sender: today's `toOthers` becomes `io.to(room).except(socketId)`.

## Phase 2: Unify messages and client handling

9. Wire messages: `characterAttack`, `characterCastSpell`, `characterCastStarted`, `characterCastCancelled`. Each has one `id` field instead of `socketId`/`id`.
10. In `client/net/scene-socket.ts`, one handler per message looks up the sprite by id, whether player or NPC. Delete the NPC duplicates.
11. Fold NPC windups into the same visuals:
    - a melee windup becomes the charge-hold visual players show
    - a spell windup becomes the cast bar

    Check the telegraph still reads clearly, because dodging depends on it.

12. Delete the old message names from `network/messages.ts`.

This phase is pure refactoring and plays the same. It ships on its own.

## Phase 3: Actions layer (move logic off `Player` and out of handlers)

13. Move to `ServerCharacter`, or to `server/actions/` where it's logic rather than state:
    - `doAttack`, `doCast`, `canCastSpell`, `checkAttackReady`, `modifyStatIfCostExists`
    - `pendingCast`, and `player-cast.ts` renamed to `casting.ts` and typed on `ServerCharacter`
    - `player-double-strike.ts` becomes `double-strike.ts`
14. Move the inventory accessors (`findBagItemById`, `addInventoryItem`, `isInventoryFull`, `setBagItem`, `findFirstOpenBag`, …) from `Player` to the character model. NPCs carry no inventory unless they're `loot` actors (see 27).
15. Gold moves to the character model too.
16. Persistence becomes a subscriber. Actions emit `characterInventoryChanged` / `characterGoldChanged`, and a players-only subscriber calls `db.updateUser`. This removes `world.db` calls from logic.
17. Extract actions from the handlers, one PR per feature:
    - `actions/combat.ts`: attack, castSpell, startCast, releaseCast, cancelCast, roll
    - `actions/loot.ts`: grab (from `grabLoot`; `resolveGrab` stays in rules)
    - `actions/shop.ts`: sell/buy (from the keeper branch of `moveItem`; results land on the exact slot dropped on)
    - `actions/rooms.ts`: `moveCharacterToRoom` and `enterDoor`, from `teleportPlayer`/`respawn`, with no NPC support yet
18. Handlers shrink to lookup → action → sender replies. `npm run check` passes after each feature, and the phase-0 tests stay green unchanged.

## Phase 4: NPC combat through actions (closes the gap)

19. Change the brain's action type from `{ type: "attack" | "cast", windupMs… }` to intents:
    - `{ startCast, slot }`, then later `{ releaseCast, angle, heldMs }`
    - `{ chargeAttack }`, then later `{ attack, heldMs }`
    - `{ castSpell, slot, angle }` for instant spells

    `fight.charge` turns into `heldMs`: share × the character's charge time. This step only changes the brain; it stays pure.

20. `Npc.update` runs the intents through the shared actions, so costs, cooldowns, charge-to-damage and cast rooting all come from one place.
21. Delete:
    - `Npc.doAttack` and `Npc.doCast`
    - `NpcAttackRequest` and `NpcCastRequest`
    - `getNpcCastTime` and `NPC_CHARGED_CAST_TIME`
    - most of `npc-windup.ts` and `WindupTrack`

    NPCs keep longer holds (see Decisions). `NPC_WARNING_DELAY` and `NPC_EXTRA_CAST_TIME` stay in the brain as how long it holds before releasing.

22. Affordability: `findSuitableAbility` and `getNextSpellBand` take `canAfford` from the same rule as players (`getAbilityCosts` + the mp/hp check in `rules/combat/attack.ts`). If an NPC can't afford a spell, it falls back to melee or kiting until mp comes back. `doRegen` already handles mp regen for both.
23. Balance pass:
    - script a list of every actor: maxMp, mp regen, cheapest and dearest ability
    - flag actors that go dry within N casts
    - fix them per actor in content (int/maxMp), not with an NPC discount
    - record the before/after time-to-kill in the PR
24. Tests: phase-0 scenarios are updated only where the plan intends a change (costs, charged spells). Add tests for "NPC with 0 mp doesn't cast" and "charged NPC spell hits harder with a longer hold".

## Phase 5: The opt-in framework

25. Add to `BehaviorOptions` in `content/actors/behaviors.ts`: `grow`, `loot`, `trade`, `travel`. None of them are in `DEFAULT_BEHAVIORS`.
26. Each `NpcBehavior` can declare:
    - `needs`: the parts it needs, e.g. `trade` needs `loot`. Make it a type error in content where possible, otherwise fail at spawn.
    - `senseEvery`: how often its perception runs, in ticks. Perception (nearby loot, nearest shop, route) is computed only for behaviors the NPC has, on that cadence, and cached in NPC state. Scoring reads the cache.
27. Store per-NPC carried state only when opted in:
    - inventory and gold for `loot` and `trade`
    - exp for `grow`
    - route progress for `travel`

    This keeps plain mobs as light as they are now.

28. Build the list of active behavior ids once at spawn and when behaviors change, rather than filtering `NPC_BEHAVIOR_IDS` every tick.
29. Rerun the benchmark: plain NPCs within noise of the baseline, and a measured cost per opted-in NPC.

## Phase 6: The behaviors (one PR each; each is a behavior file plus perception)

30. **`grow`** `{ maxLevel? }`
    - Kill credit moves from `Player.creditKills` into `rules/stats`. `mobKilled` recipients can be any character, and the stats system calls `assignExp` (already on `ServerCharacter`) for players and for `grow` NPCs.
    - Levelling up recalculates stats, and the NPC's level reaches clients through statuses.
    - Not saved: on respawn or server restart the NPC goes back to its content level. A `keepOnRespawn` option or saving can come later.
    - Companions: the owner keeps the exp share they get today.
31. **`loot`** `{ range?, take?: "all" | "gold" | ItemKind[] }`
    - Perception: drops in the room within range. Looters may take any drop, including players' protected drops, so this needs an NPC-grabber path in `resolveGrab` that skips ownership.
    - The behavior walks there and issues a `grab` intent.
    - On death, the loot system's `mobKilled` handler also drops what it carried.
    - It never ranks above `fight`.
32. **`trade`** `{ sellWhen?: "full" | number }`, needs `loot`
    - Perception: the nearest actor with `shop` in its room.
    - The behavior walks there, issues `sell` intents through `actions/shop`, and earns gold, which it drops on death.
    - The keeper's restock rules from `shop-stock.ts` apply unchanged.
33. **`travel`** `{ route: MapId[] | "roam", stay?: ms }`, typed so a bad map id fails to compile
    - Make `room`/`roomName` non-final on `Npc`, removing the `declare` and the comment that says NPCs never leave their room.
    - `moveCharacterToRoom` supports NPCs:
      - remove from `room.npcs`, add to the destination
      - `npcRemove` to the old room, `npcJoin` to the new one
      - `forgetPoses`
      - the room index
    - Door graph: a pure rule in `rules/movement` builds map → door → map from `readDoors` and does a BFS to the next door on the route. In-room pathing to that door reuses the existing pathed movement.
    - Home and leash become per-room: `home()` returns the spawn only in the spawn room, and leash is off away from it.
    - Dying away from home respawns it at its spawn room.
    - It freezes when it walks into an unwatched room, the same as today's `isRoomWatched` check.

## Phase 7: Docs and tooling

34. ARCHITECTURE.md:
    - "Actors are made of parts" gains "and act through the same `server/actions` as players"
    - document intents
    - remove the "never leave their room" assumption
35. `rules/npc-behavior` docs: how to add a behavior (options type, score/move, `needs`, `senseEvery`).
36. Wiki: actor pages list grow, loot, trade and travel, plus mp and costs.
37. Shrink the legacy lists in the oxlint overrides and the structure allowlist where files got split or moved. `npc.ts` is at 391/400 lines and should drop a lot.

## Order and size

Each PR is its own branch from fresh `origin/main`, conventional-commit titled, with `npm run check` passing.

| PR    | Phase                                   | Changes how the game plays? |
| ----- | --------------------------------------- | --------------------------- |
| 1     | 0: tests + benchmark                    | no                          |
| 2     | 1–2: character events, messages, client | no                          |
| 3–6   | 3: actions, one per feature             | no                          |
| 7     | 4: NPC combat through actions           | **yes**: costs and charging |
| 8     | 4: balance pass                         | yes                         |
| 9     | 5: opt-in framework                     | no                          |
| 10–13 | 6: grow → loot → trade → travel         | yes, opt-in only            |
| 14    | 7: docs                                 | no                          |
