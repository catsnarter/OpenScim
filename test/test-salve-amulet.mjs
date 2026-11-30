// The salve amulets against the undead (client/engine/playerAttack/profiles.js, getSalveRatio). WIKI (Salve
// amulet(ei), its comparison table): melee 16.67% with the plain amulet and (i), 20% with (e) and (ei); ranged 16.67%
// with (i), 20% with (ei); magic 15% with (i), 20% with (ei); nothing on a target that is not undead. They replace the
// Slayer helmet's bonus instead of stacking with it.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { selectPlayerAttackProfile } = await import("../client/engine/playerAttack/profiles.js");

// The profile's max hit and attack roll stages, as fractions, for this amulet, style and target.
function stages({ amuletId, formulaStyle, undead = true, headId }) {
  const resources = formulaStyle === "magic" ? { kind: "spell", spellId: "Fire Surge" } : formulaStyle === "ranged" ? { kind: "ammo", ammoId: 9244 } : { kind: "none" };
  const profile = selectPlayerAttackProfile({
    weaponId: formulaStyle === "magic" ? 21006 : formulaStyle === "ranged" ? 9185 : 4151,
    amuletId, headId, formulaStyle, resources, targetSize: 1,
    targetAttributes: undead ? ["undead"] : [],
  });
  const fractions = (list) => (list ?? []).map(({ numerator, denominator }) => numerator / denominator);
  return { maxHit: fractions(profile.maxHit.stages), accuracy: fractions(profile.hit.accuracy.attackRollStages) };
}
const near = (a, b) => Math.abs(a - b) < 1e-9;
const bonus = (args) => {
  const { maxHit, accuracy } = stages(args);
  const product = (list) => list.reduce((total, value) => total * value, 1);
  return [product(maxHit), product(accuracy)];
};

for (const [amuletId, style, expected] of [
  [4081, "melee_slash", 7 / 6], [4081, "ranged", 1], [4081, "magic", 1],
  [10588, "melee_slash", 6 / 5], [10588, "ranged", 1],
  [12017, "melee_slash", 7 / 6], [12017, "ranged", 7 / 6], [12017, "magic", 23 / 20],
  [12018, "melee_slash", 6 / 5], [12018, "ranged", 6 / 5], [12018, "magic", 6 / 5],
  [26782, "magic", 6 / 5],
]) {
  const [damage, accuracy] = bonus({ amuletId, formulaStyle: style });
  assert.ok(near(damage, expected) && near(accuracy, expected), `${amuletId} ${style}: ${damage} ${accuracy}`);
}
// Not undead: nothing.
assert.deepEqual(bonus({ amuletId: 12018, formulaStyle: "melee_slash", undead: false }), [1, 1]);
// With a Slayer helmet (i) the amulet's applies instead: the ranged 20%, not 20% and 15%.
const [helmAndSalve] = bonus({ amuletId: 12018, formulaStyle: "ranged", headId: 11865 });
assert.ok(near(helmAndSalve, 6 / 5), String(helmAndSalve));
const [helmAlone] = bonus({ formulaStyle: "ranged", headId: 11865 });
assert.ok(near(helmAlone, 23 / 20), String(helmAlone));

console.log("ok: the salve amulets");
