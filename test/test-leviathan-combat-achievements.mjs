// The Leviathan's combat achievements (client/encounters/leviathan/combatAchievements.js), on made-up fights.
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
  // Its own judges: what each counts as avoidable, and what it forgives.
  const task = (kind, name) => getCombatAchievements(kind).tasks.find((t) => t.name === name);
  const hit = (count, extra = {}) => ({ count, damage: 0, damaged: 0, unprayed: 0, unprayedDamaged: 0, ...extra });
  const fight = (hits = {}, more = {}) => Object.assign(newRun("x", 0), { ended: "kill", killTick: 50, lastTick: 50, hits }, more);
  const fails = (kind, name, run) => Boolean(task(kind, name).failed(run));

  // The Leviathan: its roar is forgiven; two stuns fail Serpentine Solo; mithril only, and 25 hitpoints at most.
  assert.equal(fails("leviathan", "Perfect Leviathan", fight({ "The Leviathan's roar": hit(2, { damaged: 2 }) })), false);
  assert.equal(fails("leviathan", "Perfect Leviathan", fight({ "The Leviathan": hit(1, { damaged: 1 }) })), true);
  const { leviathanCombatAchievements } = await import("../client/encounters/leviathan/combatAchievements.js");
  const leviathanFacts = (states, ammoId) => {
    const facts = {};
    for (const state of states) leviathanCombatAchievements.observe(state, facts, { events: [{ type: "attack_started", sourceId: "player", targetId: "leviathan", ammoId }] });
    return facts;
  };
  assert.equal(leviathanFacts([{ stunnedUntil: null }, { stunnedUntil: 30 }, { stunnedUntil: 30 }, { stunnedUntil: null }]).stuns, 1);
  assert.equal(leviathanFacts([{ stunnedUntil: 30 }, { stunnedUntil: null }, { stunnedUntil: 90 }]).stuns, 2);
  assert.equal(leviathanFacts([{}], 888).notMithril, undefined, "mithril arrows (888)");
  assert.equal(leviathanFacts([{}], 892).notMithril, true, "rune arrows (892)");
  assert.equal(task("leviathan", "Unconventional").check(fight({}, { attacks: 3, highestHp: 25 })), true);
  assert.equal(task("leviathan", "Unconventional").check(fight({}, { attacks: 3, highestHp: 26 })), false);
}

console.log("leviathan combat achievements ok");
