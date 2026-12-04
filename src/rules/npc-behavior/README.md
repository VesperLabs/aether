# npc-behavior

The one brain every NPC runs. Each tick `decideNpcAction` scores the behaviors the NPC has, runs the best one's movement, and picks what it does with its hands: an **intent** in the shape of a player's command (`chargeAttack`, `startCast`, `castSpell`, `grab`, `sell`, `enterDoor`, see `intents.ts`). The server carries intents out through the same `server/actions` players use, so an NPC pays costs, charges and is rooted exactly as a player is. Its longer holds (the tell before a swing or spell lands) are AI pacing chosen here, not combat rules.

## Adding a behavior

1. **Options.** Add its options type to `BehaviorOptions` in `content/actors/behaviors.ts`. Leave it out of `DEFAULT_BEHAVIORS` unless every actor should have it. If it only works alongside another, list that in `BEHAVIOR_NEEDS`: a spawn without it is refused.
2. **The behavior.** Write an `NpcBehavior` in `behaviors/` and add it to `NPC_BEHAVIORS` in `behavior-list.ts` (the order breaks ties):
   - `score(ctx)`: 0 for "not now", higher wins. Fighting (`chase`) is 1; keep anything that isn't a fight below it.
   - `move(ctx, rng)`: the `NpcMovement` it wants.
   - `act(ctx)` (optional): an intent for its hands while chosen and not fighting.
   - `optIn` (for opt-in behaviors): the `BehaviorOptions` key that turns it on. The brain only scores it for NPCs that list it (`activeBehaviorIds`, built once per set of options), so the rest pay nothing.
3. **Senses**, if it needs the world (drops, shops, doors): add a field to `NpcSenses` and a cadence to `SENSE_EVERY` in `senses.ts`, and the sensing to `server/npc-opt-in.ts`. Senses run only for NPCs with the behavior, every few ticks, and are cached on the NPC; the behavior reads `input.senses` and stays pure.
4. **The action.** If its intent is new, add it to `NpcAction` and run it in `server/npc-intents.ts` through a `server/actions` function, writing one if players don't have it yet.
5. **Tests.** A brain test next to the rule (see `opt-in.test.ts`) and a server scenario in `server/tests/` (see `npc-opt-in.test.ts`). Rerun the tick benchmark (`BENCH=1` and `BENCH=opt-in`, `server/tests/tick-benchmark.test.ts`).
