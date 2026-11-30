// The obsidian melee weapons' bonuses (client/engine/playerAttack/profiles.js, applyObsidianBonuses): WIKI (Obsidian
// armour) 10% accuracy and damage with the full set; WIKI (Berserker necklace) 20% damage, stacking with the set.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { selectPlayerAttackProfile } = await import("../client/engine/playerAttack/profiles.js");

const fullSet = { headId: 21298, bodyId: 21301, legsId: 21304 };
const product = (stages) => (stages ?? []).reduce((total, { numerator, denominator }) => total * (numerator / denominator), 1);
function bonus({ weaponId = 6528, formulaStyle = "melee_crush", ...worn }) {
  const profile = selectPlayerAttackProfile({ weaponId, formulaStyle, resources: { kind: "none" }, targetSize: 1, targetAttributes: [], ...worn });
  return [product(profile.maxHit.stages), product(profile.hit.accuracy.attackRollStages)];
}
const near = ([damage, accuracy], [expectedDamage, expectedAccuracy]) =>
  Math.abs(damage - expectedDamage) < 1e-9 && Math.abs(accuracy - expectedAccuracy) < 1e-9;

assert.ok(near(bonus({}), [1, 1]), "no obsidian armour, no necklace");
assert.ok(near(bonus(fullSet), [1.1, 1.1]), "the full set: 10% and 10%");
assert.ok(near(bonus({ ...fullSet, legsId: undefined }), [1, 1]), "two pieces: nothing");
assert.ok(near(bonus({ amuletId: 11128 }), [1.2, 1]), "the necklace: 20% damage only");
assert.ok(near(bonus({ amuletId: 23240 }), [1.2, 1]), "its (or) alike");
assert.ok(near(bonus({ ...fullSet, amuletId: 11128 }), [1.1 * 1.2, 1.1]), "both stack");
assert.ok(near(bonus({ ...fullSet, amuletId: 11128, weaponId: 4151, formulaStyle: "melee_slash" }), [1, 1]), "not with a whip");
for (const weaponId of [6523, 6525, 6527, 23235]) assert.ok(near(bonus({ ...fullSet, weaponId }), [1.1, 1.1]), String(weaponId));

console.log("ok: the obsidian set and the berserker necklace");
