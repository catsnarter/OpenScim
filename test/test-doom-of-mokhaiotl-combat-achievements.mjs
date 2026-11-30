// The Doom of Mokhaiotl's combat achievements (client/encounters/doom-of-mokhaiotl/combatAchievements.js), on
// made-up fights.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment(); // its module hooks resolve the client's web-root imports
const { createCombatAchievementsTracker, getCombatAchievements } = await import("../client/combatAchievements/tracker.js");
const { createCombatAchievementsStore } = await import("../client/combatAchievements/store.js");
const { newRun } = await import("../client/combatAchievements/runs.js");
const memoryStorage = () => {
  const items = new Map();
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)) };
};

{
  // His delve levels, Doom Crawler and Mokhaiotl Drift.
  const task = (kind, name) => getCombatAchievements(kind).tasks.find((t) => t.name === name);
  const hit = (count, extra = {}) => ({ count, damage: 0, damaged: 0, unprayed: 0, unprayedDamaged: 0, ...extra });
  const fight = (hits = {}, more = {}) => Object.assign(newRun("x", 0), { ended: "kill", killTick: 50, lastTick: 50, hits }, more);
  const fails = (kind, name, run) => Boolean(task(kind, name).failed(run));
  assert.equal(task("doom_of_mokhaiotl", "Doom Adept").check(fight({}, { facts: { delve: 3 } })), true);
  assert.equal(task("doom_of_mokhaiotl", "Doom Veteran").check(fight({}, { facts: { delve: 7 } })), false);
  assert.equal(task("doom_of_mokhaiotl", "Doom Crawler").check(fight({}, { facts: { delve: 1 }, killTick: 49 })), true);
  assert.equal(task("doom_of_mokhaiotl", "Doom Crawler").check(fight({}, { facts: { delve: 1 }, killTick: 50 })), false, "50 ticks are 30 seconds");
  assert.equal(task("doom_of_mokhaiotl", "Mokhaiotl Drift").check(fight({}, { facts: { delve: 8, burrowEnded: true } })), false);
}

{
  // Exposed Doom and Mopping up.
  const task = (kind, name) => getCombatAchievements(kind).tasks.find((each) => each.name === name);
  const engine = ({ tick = 10, player = {}, npcs = [] } = {}) => ({
    getState: () => ({ currentTick: tick }), player: () => player, worldState: { getNpcs: () => npcs }, damageHistory: [],
  });

  const { doomOfMokhaiotlCombatAchievements: doom } = await import("../client/encounters/doom-of-mokhaiotl/combatAchievements.js");
  const punished = (state, attackKind = "melee_slash") => {
    const run = newRun("doom_of_mokhaiotl", 0);
    doom.observe(state, run.facts, { events: [], run, engine: engine({ tick: 20 }) });
    doom.observe({}, run.facts, { events: [{ type: "attack_started", sourceId: "player", targetId: "doom", attackKind }], run, engine: engine({ tick: 21 }) });
    return task("doom_of_mokhaiotl", "Exposed Doom").check(Object.assign(run, { killTick: 22 }));
  };
  assert.equal(punished({ charging: true, burrowed: false, shieldPoints: null }), true);
  assert.equal(punished({ charging: true, burrowed: false, shieldPoints: 300 }), false, "his demonic shield");
  assert.equal(punished({ charging: true, burrowed: false, shieldPoints: null }, "ranged"), false);
  assert.equal(punished({ charging: false }), false);

  const mopping = (pools) => {
    const run = newRun("doom_of_mokhaiotl", 0);
    const acid = Array.from({ length: pools }, (_, x) => [10 + x, 5]);
    for (let step = 0; step <= pools; step++) {
      const shield = step < pools ? [{ id: "doom-earthen-shield", position: [9 + step, 4] }] : [];
      doom.observe({ acid: acid.slice(step) }, run.facts, { events: [], run, engine: engine({ tick: step, npcs: shield }) });
    }
    return task("doom_of_mokhaiotl", "Mopping up").check(run);
  };
  assert.equal(mopping(8), true);
  assert.equal(mopping(7), false);
}

console.log("doom-of-mokhaiotl combat achievements ok");
