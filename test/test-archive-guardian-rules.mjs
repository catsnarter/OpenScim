// The Archive Guardian's rules (client/encounters/archive-guardian/), each fought
// out in the engine on the trimmed cache: its shield takes the damage while it
// flies and melee cannot reach it there; a battery's blast takes 40% of the
// shield; the hit that breaks the shield grounds it and shows in full, none of
// it reaching its hitpoints; the vines grow beside the player and swipe; it
// rises 35 ticks later with its shield whole, its Defence lower and its Magic
// higher; the slam lands beside it, but not on a player who stood under it the tick
// before; a mushroom bursts beside a player without a Serpentine helm and
// poisons him; its setups are the wiki's (loadouts.js).
// Plain Node with the harness's module hooks and the trimmed cache.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { prepareArena, engineModule, objTypeLoader } = await loadEnvironment();
const { archiveGuardianDefinition } = await import("../client/encounters/archive-guardian/encounter.js");

// --- the setups ----------------------------------------------------------------
const loadouts = archiveGuardianDefinition.descriptor.loadouts;
assert.deepEqual(Object.keys(loadouts), ["max", "recorded", "budget"]);
for (const [key, { equipment, inventory, supplies }] of Object.entries(loadouts)) {
  assert.ok(inventory.length <= 28, key);
  assert.equal(equipment.head, 12931, `${key}: the Serpentine helm, against the mushrooms' poison`);
  assert.ok(supplies.equippedAmmo, key);
}
assert.equal(loadouts.max.equipment.weapon, 34681); // WIKI: the Ascension crossbows while it flies
assert.equal(loadouts.max.inventory[0], 34715); // WIKI: the Obligator once it is grounded
assert.equal(loadouts.max.inventory.length, 28);

await prepareArena("archive_guardian");
const BOSS = "archive-guardian";
const fight = ({ equipment = { weapon: 20997 }, ammo = 11212, inventory = [], seed = 2 } = {}) =>
  engineModule.createSimulationEngine({
    encounterConfig: { kind: "archive_guardian", mechanics: { infiniteHealth: true } },
    objTypeLoader,
    combatSeed: seed,
    inventory: inventory.map((id) => ({ id })),
    equipment,
    combatSupplies: { ...engineModule.createEmptyCombatSupplies(), equippedAmmo: { id: ammo } },
  });
const state = (engine) => engine.getEncounterSnapshot().state;
const boss = (engine) => engine.worldState.actors.get(BOSS);
// A tick as the application gives it: the player's clicked tile, or where he stands.
const tick = (engine, tile) => engine.advanceTick(tile ?? engine.getState().playerPosition);
const run = (engine, ticks, each = () => {}) => {
  for (let i = 0; i < ticks; i++) {
    each(engine);
    tick(engine);
  }
};
const attackBoss = (engine, id = BOSS) => engine.injectAction({ type: "attackTarget", targetId: id });

// --- it wakes, then flies ------------------------------------------------------------
{
  const engine = fight();
  assert.equal(state(engine).phase, "dormant");
  run(engine, 2);
  assert.equal(state(engine).phase, "waking");
  run(engine, 5);
  assert.equal(state(engine).phase, "flying");
  assert.equal(boss(engine).npcTypeId, 16659);
  assert.deepEqual(boss(engine).vitals, { hp: 550, maxHp: 550 }); // WIKI: its shield, team size 1
  // The boss bar shows its shield while it flies (Grid.js: a shield bar with its points).
  assert.deepEqual(engine.getState().npcs.find((npc) => npc.id === BOSS).shieldBar, { ratio: 1, value: 550, max: 550 });
  assert.equal(engine.worldState.actors.get("archive-battery-se").untargetable, true); // WIKI: only the beam destroys it
}

// --- melee cannot reach it while it flies --------------------------------------------
{
  const engine = fight({ equipment: { weapon: 22325 }, ammo: null });
  run(engine, 8);
  run(engine, 40, (e) => e.player().attackTarget !== BOSS && attackBoss(e));
  assert.equal(boss(engine).vitals.hp, 550);
}

// --- the slam: beside it, it lands; under it the tick before, it does not ---------------------
{
  const slams = (engine) => engine.damageHistory.filter((entry) => entry.source === "Slam").length;
  const beside = fight();
  for (let i = 0; i < 60; i++) tick(beside, [31, 28]);
  assert.ok(slams(beside) >= 8, `beside it: ${slams(beside)} slams landed`);

  // Through Protect from Melee, at most 27 (inferred, as the vines' 20 to 11).
  const prayed = fight();
  prayed.injectAction({ type: "protectionPrayer", prayer: "ProtectMelee" });
  for (let i = 0; i < 120; i++) tick(prayed, [31, 28]);
  const prayedSlams = prayed.damageHistory.filter((entry) => entry.source === "Slam");
  assert.ok(prayedSlams.length >= 15);
  assert.ok(prayedSlams.every((entry) => entry.activePrayer === "ProtectMelee" && entry.baseDamage <= 27), JSON.stringify(prayedSlams.map((entry) => entry.baseDamage)));
  assert.ok(Math.max(...beside.damageHistory.filter((entry) => entry.source === "Slam").map((entry) => entry.baseDamage)) > 27);

  const under = fight();
  for (let i = 0; i < 60; i++) tick(under, [31, 31]);
  assert.equal(slams(under), 0);

  // Under it as it slams, beside it as the slam lands: nothing.
  const stepsOut = fight();
  while (state(stepsOut).phase !== "flying") tick(stepsOut, [31, 29]);
  let steppedOut = 0;
  for (let i = 0; i < 60; i++) {
    const attackAt = state(stepsOut).nextAttackAt;
    tick(stepsOut, [31, 29]);
    if (state(stepsOut).nextAttackAt === attackAt) continue;
    tick(stepsOut, [31, 28]); // it attacked under him; he steps out as it lands
    assert.deepEqual(stepsOut.getState().playerPosition, [31, 28]);
    steppedOut++;
  }
  assert.ok(steppedOut >= 4);
  assert.equal(slams(stepsOut), 0);
}

// --- a battery's blast takes 40% of its shield ----------------------------------------
{
  const engine = fight();
  run(engine, 8);
  engine.worldState.actors.get("archive-battery-sw").vitals.hp = 1;
  run(engine, 30, (e) => e.worldState.actors.get("archive-battery-sw")?.alive && e.player().attackTarget !== "archive-battery-sw" && attackBoss(e, "archive-battery-sw"));
  assert.ok(!state(engine).batteries.includes("archive-battery-sw"));
  assert.ok(boss(engine).vitals.hp <= 550 - 220, `the shield after the blast: ${boss(engine).vitals.hp}`);
}

// --- the shield breaks, it falls, vines grow, and it rises -----------------------------
{
  const engine = fight();
  run(engine, 8);
  boss(engine).vitals.hp = 1;
  let groundedAt = null;
  let vines = 0;
  let vineHits = 0;
  for (let i = 0; i < 120 && (groundedAt === null || state(engine).phase !== "flying"); i++) {
    if (state(engine).phase === "flying" && groundedAt === null && engine.player().attackTarget !== BOSS) attackBoss(engine);
    if (state(engine).phase === "grounded" && groundedAt === null) {
      groundedAt = engine.worldState.tick;
      // The hit that broke it reached nothing of its hitpoints.
      assert.deepEqual(boss(engine).vitals, { hp: 1100, maxHp: 1100 });
      assert.equal(boss(engine).npcTypeId, 16660);
      assert.equal(engine.getState().npcs.find((npc) => npc.id === BOSS).shieldBar, undefined); // grounded, its hitpoints
      engine.injectAction({ type: "attackTarget", targetId: null });
    }
    tick(engine);
    vines = Math.max(vines, state(engine).vines.length);
    vineHits += engine.getLastTickEvents().filter((event) => event.type === "hit_applied" && event.targetId === "player" && event.attackKind === "typeless").length;
  }
  assert.ok(groundedAt !== null, "the shield broke");
  assert.equal(state(engine).phase, "flying");
  assert.equal(engine.worldState.tick - groundedAt, 35); // OBS (REC): grounded at 96, flying at 131
  assert.ok(vines >= 1 && vineHits >= 1, `vines grew (${vines}) and swiped (${vineHits})`);
  assert.deepEqual(boss(engine).vitals, { hp: 550, maxHp: 550 }); // its shield whole
}

// --- the Defence and Magic it rises with (WIKI's formulas) --------------------------------
{
  const engine = fight();
  run(engine, 8);
  boss(engine).vitals.hp = 1;
  for (let i = 0; i < 120 && state(engine).phase === "flying"; i++) {
    if (engine.player().attackTarget !== BOSS) attackBoss(engine);
    tick(engine);
  }
  assert.equal(state(engine).phase, "grounded");
  engine.injectAction({ type: "attackTarget", targetId: null });
  boss(engine).vitals.hp = 550; // half its hitpoints taken
  run(engine, 40);
  assert.equal(state(engine).phase, "flying");
  assert.equal(boss(engine).formulaStats.levels.defence, 260 - 65);
  assert.equal(boss(engine).formulaStats.levels.magic, 250 + 62);
}

// --- a mushroom bursts beside a player without the helm, and poisons him ----------------------
{
  const engine = fight({ equipment: { weapon: 20997 }, seed: 8 });
  let poisoned = false;
  for (let i = 0; i < 200 && !poisoned; i++) {
    const ripe = state(engine).mushrooms.find((mushroom) => mushroom.stage === "ripe");
    tick(engine, ripe?.tile);
    poisoned = engine.player().poisonState.poisonVarp > 0;
  }
  assert.ok(poisoned, "poisoned by a mushroom");
}

console.log("archive guardian rules: ok");
process.exit(0);
