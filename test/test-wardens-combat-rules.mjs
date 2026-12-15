import assert from "node:assert/strict";
import { coreDamage, coreIsExposed, exposeCore, nextSiphonThreshold } from "../client/encounters/wardens/combatRules.js";

// WIKI health bands. Test the exact cutoffs and a fraction below each.
for (const [hp, ticks] of [[1000, 21], [800, 21], [799, 29], [600, 29], [599, 37], [1, 37]]) {
  const window = exposeCore({ hp, maxHp: 1000 }, 40);
  assert.equal(coreIsExposed(window, 39), false);
  assert.equal(coreIsExposed(window, 40), true);
  assert.equal(coreIsExposed(window, 40 + ticks - 1), true);
  assert.equal(coreIsExposed(window, 40 + ticks), false);
}
assert.throws(() => exposeCore({ hp: 0, maxHp: 1000 }, 40), RangeError);

const vitals = { hp: 1000, maxHp: 1000 };
const window = exposeCore(vitals, 40);
const melee = { attackKind: "melee_stab", maxHit: 55, damage: 0 };
const ranged = { attackKind: "ranged", maxHit: 55, damage: 12 };
assert.equal(coreDamage(null, 40, vitals.hp, melee), 0);
vitals.hp -= coreDamage(window, 40, vitals.hp, melee);
assert.equal(vitals.hp, 725);
assert.equal(window.closesAt, 61);
assert.equal(coreDamage(window, 60, vitals.hp, ranged), 60);
assert.equal(coreDamage(window, 61, vitals.hp, melee), 0);
assert.equal(coreDamage(window, 60, 10, melee), 10);
assert.equal(coreDamage(window, 60, 0, melee), 0);
assert.equal(exposeCore(vitals, 80).closesAt, 109);

for (const [completed, threshold] of [80, 60, 40, 20].entries()) {
  const hp = threshold * 10;
  assert.equal(nextSiphonThreshold({ hp: hp + 1, maxHp: 1000 }, completed), null);
  assert.equal(nextSiphonThreshold({ hp, maxHp: 1000 }, completed), threshold);
  assert.equal(nextSiphonThreshold({ hp, maxHp: 1000 }, completed + 1), null);
}
assert.equal(nextSiphonThreshold({ hp: 1, maxHp: 1000 }, 0), 80);
assert.equal(nextSiphonThreshold({ hp: 0, maxHp: 1000 }, 3), null);
