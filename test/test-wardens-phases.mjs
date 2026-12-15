import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/wardens.mjs";
import { attack, equip, offensive, special, use } from "../tools/determinism/scenarios/common.mjs";
import { beams, center, drones, safe, trough } from "../client/encounters/wardens/floor.js";
import { drawPlatform } from "../client/encounters/wardens/platform.js";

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
  const projections = new Map();
  const result = await runScenario(scenario, {
    onTick(t, e) {
      const s = e.getEncounterSnapshot().state;
      if (s.phase === "shield" && e.player().attackTarget === "shield" && !projections.has(s.style)) {
        const shot = e.getAdjustedTheoreticalDps();
        assert.ok(Math.abs(shot.accuracy - 1) < 1e-10);
        projections.set(s.style, [shot.profileMaxHit, shot.maxHit, shot.expectedRolledDamagePerAttack]);
      }
      if (s.phase === "core") {
        const core = e.worldState.getNpc("core");
        assert.ok(e.encounter.getArenaConfig().walkableTiles.has(core.position.join(",")));
      }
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
  // WIKI damage bands with the fixture's Shadow and twisted bow in mage gear.
  assert.deepEqual(projections.get("magic"), [68, 40, 33.5]);
  assert.deepEqual(projections.get("range"), [56, 27, 21.5]);
  assert.deepEqual([...waves], [1, 2, 3, 4]);
  assert.ok(edge >= 37 && edge <= 45);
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
    const find = (id) => p.inventory.findIndex((item) => item?.id === id);
    // CACHE loadout IDs. WIKI dagger specials cost 25% without adrenaline.
    if (s.downs === 1 && find(12695) >= 0) use(api, find(12695));
    if (p.offensivePrayer !== "Piety") offensive(api, "Piety");
    const spec = p.specialAttack.energy >= 25;
    for (const [id, slot] of [
      [spec ? 5698 : 22324, "weapon"],
      [29801, "amulet"],
      [21295, "cape"],
      [22981, "hands"],
      [28307, "ring"],
      [22322, "shield"],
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
fight.configureRunStart({ wardenStart: "enrage" });
// OBS Outside Y3k7Kc7xmn5NN4hLyC94WQ. The cache decorations and
// collision agree at both edges of each row, right up to the boss.
const arena = fight.getArenaConfig().walkableTiles;
assert.equal(arena.size, 147);
for (const [i,width] of [9,11,13,15,17,19,21,21,21].entries()) {
  for (let x=21;x<=43;x++) assert.equal(arena.has(x+","+(37+i)), Math.abs(x-32)<width/2);
}
assert.deepEqual(fight.restored().position,[30,32]);
assert.deepEqual(fight.phantom(0).position,[39,33]);
assert.deepEqual(fight.phantom(1).position,[21,33]);
fight.edge = 37; // OBS last row
const tiles = fight.getArenaConfig().walkableTiles;
assert.equal(tiles.size, 9);
assert.ok([...tiles].every((tile) => tile.endsWith(",37")));
// The last collapse removes the row from collision
// immediately, animates it below the floor, then discards its mesh.
const tomb = {},
  troughMesh = {},
  playerMesh = {};
const scene = {
  platform: {
    room: {renderLocs(q){q.commands.push({meshId:"wardens-15696"});}},
    rows: Array.from({length:9},(_,i)=>({
      cachedLocMeshes:[{meshId:"wardens-row-"+(37+i)}],
      renderLocs(q){q.commands.push(...this.cachedLocMeshes);},
    })),
  },
  terrainHeights: { 32: { 37: 0 } },
  cachedTerrainMeshes: [tomb],
  locRenderer: { cachedLocMeshes: [], animatedLocFrameMeshes: new Map([[0, [[troughMesh]]]]) },
  YH: () => 0,
};
function draw(time, edge = 37) {
  const queue = { commands: [tomb, troughMesh, playerMesh] };
  const s = {
    phase: "enrage",
    tick: Math.floor(time),
    edge,
    fellAt: 128,
    warnings: [],
    strikes: [
      {
        source: "Red lightning",
        due: 128,
        tiles: [
          [30, 38],
          [31, 37],
        ],
      },
    ],
  };
  drawPlatform(scene, queue, s, time);
  assert.ok(queue.commands.includes(playerMesh));
  assert.ok(!queue.commands.includes(tomb) && !queue.commands.includes(troughMesh));
  return queue.commands;
}
const dropping = draw(128.5);
assert.ok(dropping.find((c) => c.meshId === "wardens-row-38").modelMatrix[14] < 0);
const bolts = dropping.find((c) => c.meshId === "wardens-lightning");
assert.ok(bolts.positions.every((v, i) => i % 3 !== 1 || v <= 38));
assert.ok(!draw(132).some((c) => c.meshId === "wardens-row-38"));
assert.equal(draw(0, 45).filter((c) => c.meshId?.startsWith("wardens-row-")).length, 9);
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
