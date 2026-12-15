import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/sarachnis.mjs";

await loadEnvironment();
const { getCombatAchievements, newRun, observeTick } = await import("../client/combatAchievements/tracker.js");
const achievements = getCombatAchievements("sarachnis");
assert.ok(achievements.tasks.every((task) => task.tracked));

const scenarioStart = 45; // inferred start in the tomb
for (const scenario of scenarios) {
  const boots = scenario.name.endsWith("/mace");
  const run = newRun("sarachnis", 0);
  const waves = new Set();
  const spawns = new Set();
  const attacks = [];
  let firstWeb;
  let firstStep;
  const result = await runScenario(scenario, {
    onTick(tick, engine) {
      const events = engine.getLastTickEvents();
      const state = engine.getEncounterSnapshot().state;
      observeTick(run, engine, events, achievements);
      waves.add(state.waves);
      for (const event of events) {
        if (event.type === "overhead_text" && event.overheadText === "Hsss!" && !firstWeb) {
          firstWeb = tick;
          assert.equal(attacks.length, 4); // WIKI
          assert.equal(state.boundUntil, boots ? 0 : tick + 6); // WIKI
        }
        if (event.type !== "attack_started") continue;
        if (event.sourceId === "sarachnis") attacks.push(event.style);
        else if (event.sourceId !== "player") spawns.add(event.sourceId);
      }
      if (!firstStep && engine.player().position[0] !== scenarioStart) firstStep = tick;
    },
  });
  assert.equal(result.outcome, "victory");
  assert.deepEqual([...waves], [0, 1, 2]);
  assert.ok(firstWeb);
  assert.equal(firstStep - firstWeb, boots ? 1 : 6);
  assert.equal(attacks[4], boots ? "melee" : "range");
  assert.ok(spawns.has("melee-1") && spawns.has("magic-1"));
  assert.ok(run.facts.crush);
  if (boots) {
    assert.equal(run.assisted.size, 0);
    assert.equal(run.hits.Sarachnis.damage, 0);
    assert.ok(run.hits["Magic spawn"].damage > 0);
    for (const name of ["Inspect Repellent", "Ready to Pounce", "Newspaper Enthusiast"]) {
      assert.ok(achievements.tasks.find((task) => task.name === name).check(run), name);
    }
  } else {
    assert.ok(run.hits.Sarachnis.damage > 0);
    assert.equal(achievements.tasks.find((task) => task.name === "Inspect Repellent").check(run), false);
  }
}
