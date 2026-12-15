// Vardorvis's axe sets and his strangle (client/encounters/vardorvis/encounter.js). OBS (36 recorded kills): a set has
// two axes above 525 hitpoints, two or three down to 350 and three below; a strangle comes only once two axe sets have
// come since the last one. One dart down to two thirds of his hitpoints; and the awakened axes as #398 has them.
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/vardorvis.mjs";

const low = () => 0, high = () => 0.99;
const between = [];
let axeCount = null;
let postQuest = null, awakened = null;
for (const name of ["vardorvis/kill", "vardorvis/enraged", "vardorvis/awakened-fight", "vardorvis/awakened-enraged"]) {
  let last = null;
  await runScenario(scenarios.find((scenario) => scenario.name === name), {
    onTick(tick, engine) {
      if (name === "vardorvis/kill") axeCount ??= engine.encounter.version.axeCount;
      if (name === "vardorvis/kill") postQuest ??= engine.encounter.version;
      if (name === "vardorvis/awakened-fight") awakened ??= engine.encounter.version;
      const now = engine.encounter.axeSetsSinceStrangle;
      if (now === 0 && last !== 0 && last !== null) between.push(last);
      last = now;
    },
  });
}
assert.deepEqual([700, 691].map((hp) => axeCount(hp, low)), [1, 1]);
assert.deepEqual([690, 600, 526].map((hp) => axeCount(hp, low)), [2, 2, 2], "two above 525, whatever the roll");
assert.deepEqual([525, 400, 350].map((hp) => axeCount(hp, low)), [3, 3, 3]);
assert.deepEqual([525, 400, 350].map((hp) => axeCount(hp, high)), [2, 2, 2]);
assert.deepEqual([349, 231, 100].map((hp) => axeCount(hp, high)), [3, 3, 3], "three below 350, whatever the roll");
// OBS: one dart down to two thirds of his hitpoints, in both versions.
assert.deepEqual([700, 467, 466, 131, 130].map((hp) => postQuest.dartCount(hp)), [1, 1, 2, 2, 3]);
assert.deepEqual([1400, 934, 933, 211, 210].map((hp) => awakened.dartCount(hp)), [1, 1, 2, 2, 3]);
// The awakened axes as the 14 logged awakened fights have them (#398): the first 9 ticks after the first hit on him;
// three above 1,050 hitpoints, a fourth 40% of the time from 700 and 87% below.
assert.equal(awakened.axeClock.first, 9);
assert.deepEqual([1400, 1381].map((hp) => awakened.axeCount(hp, low)), [2, 2]);
assert.deepEqual([1380, 1100, 1051].map((hp) => awakened.axeCount(hp, low)), [3, 3, 3], "three above 1,050, whatever the roll");
assert.deepEqual([1050, 700, 699, 100].map((hp) => awakened.axeCount(hp, low)), [4, 4, 4, 4]);
assert.deepEqual([1050, 700, 699, 100].map((hp) => awakened.axeCount(hp, high)), [3, 3, 3, 3]);
assert.ok(between.length > 0, "a strangle in the scenarios");
assert.ok(between.every((sets) => sets >= 2), "two axe sets or more before each strangle: " + between);
console.log("Vardorvis's axes and strangle are as recorded");
