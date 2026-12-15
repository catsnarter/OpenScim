import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/wardens.mjs";
import { attack, equip, offensive, special, use } from "../tools/determinism/scenarios/common.mjs";
import { beams, center, drones, safe, trough } from "../client/encounters/wardens/floor.js";

await loadEnvironment();
const { WardensEncounter } = await import("../client/encounters/wardens/encounter.js");
const { getCombatAchievements } = await import("../client/combatAchievements/tracker.js");

// WIKI opposite side for one arm, middle for both. Traps and lane geometry
// are expressed in CACHE local coordinates of the practice platform.
for (const [i, side] of ["east", "both", "west"].entries()) {
  assert.deepEqual(
    [31, 32, 33].map((x) => safe(x, side)),
    [0, 1, 2].map((j) => j === i),
  );
}
for (const [x, y] of trough("east")) assert.ok(x > center[0] && y >= 33 && y <= 35);
assert.ok(drones("east").every(([x, y]) => !drones("west").some(([a, b]) => x === a && y === b)));
assert.equal(beams("skull", 0, center).length, 41); // WIKI 7x7 less eight safe tiles

// The three indexed Outside clears each have 15 ticks between the restoration
// message and first restored definition. The core can take two or three downs.
for (const scenario of scenarios.slice(0, 2)) {
  const phases = [],
    waves = new Set(),
    forms = new Set();
  let restoration, firstFinal, edge, downs;
  const result = await runScenario(scenario, {
    onTick(t, e) {
      const s = e.getEncounterSnapshot().state;
      if (phases.at(-1) !== s.phase) phases.push(s.phase);
      if (s.phase === "restoring") restoration ??= t;
      if (s.phase === "final") firstFinal ??= t;
      if (s.phase === "siphons") waves.add(s.waves);
      if (s.phase === "core") downs = s.downs;
      if (s.phase === "enrage") edge = s.edge;
      for (const n of e.worldState.getNpcs()) forms.add(n.npcTypeId);
    },
  });
  assert.equal(result.outcome, "victory", scenario.name + " " + phases.join(" "));
  assert.equal(firstFinal - restoration, 15);
  assert.ok(downs > 0);
  assert.deepEqual([...waves], [1, 2, 3, 4]);
  assert.ok(edge >= 23);
  const expected =
    scenario.mechanics.wardenRoute === "east"
      ? [11756, 11771, 11761, 11777, 11776]
      : [11753, 11770, 11762, 11774, 11775]; // CACHE
  for (const id of expected) assert.ok(forms.has(id), "missing form " + id);
}

// Compare the plain rapier script with the WIKI melee switch and dagger
// specials. The indexed expert clears took two or three downs (OBS).
let exposures = 0;
const geared = await runScenario({
  ...scenarios[0],
  script(tick, api) {
    const s = api.engine.getEncounterSnapshot().state;
    const p = api.player();
    if (s.phase !== "core") {
      scenarios[0].script(tick, api);
      if (p.offensivePrayer === "Piety") offensive(api, "Piety");
      return;
    }
    exposures = s.downs;
    const find = id => p.inventory.findIndex(item => item?.id === id);
    // CACHE loadout IDs. WIKI dagger specials cost 25% without adrenaline.
    if (s.downs === 1 && find(12695) >= 0) use(api, find(12695));
    if (p.offensivePrayer !== "Piety") offensive(api, "Piety");
    const spec = p.specialAttack.energy >= 25;
    for (const [id, slot] of [
      [spec ? 5698 : 22324, "weapon"], [29801, "amulet"], [21295, "cape"],
      [22981, "hands"], [28307, "ring"], [22322, "shield"],
    ]) {
      if (find(id) >= 0) equip(api, find(id), slot);
    }
    if (spec && !p.isSpecialAttackActive) special(api);
    if (p.attackTarget !== "core") attack(api, "core");
  },
});
assert.equal(geared.outcome, "victory");
assert.equal(exposures, 3);

const fight = new WardensEncounter();
const rules = fight.getEngineRules();
const skull = { id: "skull-1-1" };
for (const style of ["magic", "range", "melee"]) {
  assert.equal(rules.playerDamageOnNpc(12, { target: skull, attack: { style } }), style === "melee" ? 1 : 0);
}
const tasks = getCombatAchievements("wardens").tasks;
const two = tasks.find((task) => task.name === "Down Do Specs");
assert.equal(two.check({ facts: { full: true, downs: 2 } }), true);
assert.equal(two.check({ facts: { full: false, downs: 1 } }), false);
assert.equal(two.check({ facts: { full: true, downs: 3 } }), false);
