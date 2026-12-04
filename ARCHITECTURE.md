# Architecture

Aether is a server-authoritative online game.

- **Rules are separate from rendering.** The world is plain data advanced by a fixed tick. The server runs it as the authority; the client runs the same code to predict movement and draws it with sprites that only display it.
- **Plain data plus systems.** Entities are data (position, stats, inventory, buffs). Systems are functions that change that data each tick. No ECS library.
- **Commands in, events and snapshots out.** Clients send intents. The server validates them, applies them, and sends back events plus snapshots and deltas.
- **Content is typed code.** Items, mobs, spells, quests and maps are TypeScript data, so bad references fail to compile. Ids are typed so a quest pointing at a missing item is a compile error and editors autocomplete them.
- **Features talk through events.** `mobKilled` is handled by loot, stats and quests; features never call each other's internals.
- **Actors are made of parts, not kinds.** Every non-player is an actor in `content/actors`. What it can do comes from the parts it has (`dialogues`, `shop`, `quests`, `drops`, equipment and abilities), and how it acts from its `behaviors` (`fight`, `wander`, `guard`, each with typed options, plus the opt-in `grow`, `loot`, `trade` and `travel`), never from being a "keeper", a "monster" or a body type. One brain (`rules/npc-behavior`) runs them all, and NPCs act through the same `server/actions` as players. Who fights whom is one rule, `rules/allegiance`: players on their own side, companions (`state.ownerId`) on their owner's, everyone else wild.
- **Players and NPCs share their actions.** `server/actions` (attack, cast, grab, move items and trade, change rooms) take any character, never a socket: they change state and emit events. A player's command handler looks the player up, calls the action and answers the sender; the NPC brain returns **intents** in the same shape (`chargeAttack`, `startCast`, `castSpell`, `grab`, `sell`, `enterDoor`) and `server/npc-intents.ts` runs them through the same actions. Costs, cooldowns, charging and cast rooting live in one place. Messages and saves are event subscribers (`combat-messages.ts`, `player-saves.ts`, ...): an action never calls `io` or `db`.

> Migration in progress: older code doesn't match this yet. All new code does.

## Layout and imports

```
src/
  content/   core: items, mobs, spells, quests, maps      imports nothing
  rules/     core: the game itself                        imports content
  network/   core: client↔server messages                 imports rules, content, socket.io types
  ui/        React views of core, by feature; kit/ for generic widgets
  server/    app: game server                             core only, never ui
  client/    app: game in the browser                     core + ui
  wiki/      app: wiki site                               core + ui
  sprite-lab/  app: local dev tool for sprite sheets      core + ui
public/      images, audio, maps
scripts/     repo tooling
```

- Imports only point down. Apps never import each other.
- Core has no Phaser, React, DOM or IO.
- Use `@/` for anything outside the current folder (defined only in tsconfig). Relative imports only inside a folder.
- Code outside a feature imports it only through its `index.ts`.
- Exception: Phaser code in `client/` imports `ui/` modules directly (`@/ui/kit/is-mobile`), never the `@/ui` barrel, so `ui/` edits don't reload the whole game.

### `rules/`

One folder per feature (`movement`, `combat`, `inventory`, `quests`, ...), plus:

- `world/`: world state, entity registry, rooms, tick loop, event bus
- `events.ts`: every game event and its payload in one typed map

A feature grows into these files:

```
inventory/
  index.ts      public API, re-exports only
  rules.ts      pure functions over state
  system.ts     per-tick logic
  commands.ts   network command → rules → events
```

Rules are **pure and deterministic**: no `Date.now()`, `Math.random()` or globals. Time, tick and RNG are passed in, so the client can predict and tests can replay. Systems and command handlers stay thin and call the rules. Scenario tests go in `rules/tests/`.

### `network/`

`commands.ts` holds one zod schema per client→server command; `messages.ts` holds server→client messages; `sync/` holds poses (every position, whole on every tick, safe to lose) and statuses (flags and vitals, sent only when they change). The server never trusts a client value it can compute itself (position, damage, cooldowns).

### Apps

- `server/`: `net/` (one generic dispatcher: look up schema, validate, call the feature's `commands.ts`), `auth/`, `persistence/`, `admin/`, `http/`, `tests/`, `main.ts`
- `client/`: `scenes/`, `views/`, `input/`, `net/` (socket, interpolation, prediction), `audio/`, `hud/` (React, by feature)

A player action flows:

```
client/input → command → server/net (zod) → server/actions/<feature>(character, intent)
  → rules (pure) → world state + events → messages + snapshots → client/views
```

An NPC's comes from its brain instead: `rules/npc-behavior` decides an intent, `server/npc-intents.ts` runs it through the same action. Combat messages name the character by one `id` (a player's socket id or an NPC's id), so the client has one handler per message for both.

## Conventions

- Generic code gets a narrow name in its proper home (`rules/world/geometry.ts`), never a grab-bag folder.
- `*Manager` logic belongs in a feature's rules and systems.
- One source of truth per type: network types inferred from zod (never write the same shape twice), content types from content definitions.
- `PascalCase` types and components, `camelCase` functions, events and commands, `SCREAMING_CASE` only for top-level constants. Events are past tense (`mobKilled`), commands are imperative (`moveItem`).

## Tests

- Unit and component tests: next to the code (`foo.ts` → `foo.test.ts`)
- Game scenarios (build a world, run ticks, assert): `src/rules/tests/`
- Socket and database integration: `src/server/tests/`, through `startTestServer()`: a manual clock the test fast-forwards (`run`, `until`) and seeded dice, so nothing waits on real time or rolls differently twice. Check that nothing was sent with `replies()`, not a timeout.

## Enforcement

`npm run check` runs on every commit (husky) and PR (CI):

- **oxlint**: import direction and cycles, files under 400 lines, kebab-case names, named exports only, no `Date.now()`/`Math.random()` in `rules/`, no `@/ui` barrel from Phaser client code, no raw `socket.on` outside `net/`
- **`scripts/check-structure.ts`**: banned folder names (`utils`, `helpers`, `common`, `misc`, `lib`, `shared`), `*Manager`, `.spec` (tests are `.test.ts(x)`), `.tsx` without JSX, logic in `index.ts`
- **tsc**: strict typecheck of the whole repo
- **oxfmt**: formatting

Legacy exceptions live in one list per config (oxlint `overrides`, the script's allowlist) and may only shrink.
