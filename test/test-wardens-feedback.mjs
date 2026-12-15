import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/wardens.mjs";
import { drawParticles } from "../client/encounters/wardens/particles.js";
import { markers } from "../client/encounters/wardens/floor.js";
import { fightReport } from "../client/encounters/wardens/report.js";

const { controlsOf } = await loadEnvironment();
const { WardensEncounter } = await import("../client/encounters/wardens/encounter.js");
const controls = controlsOf("wardens");
const presets = controls.mechanicsToggles.find((t) => t.key === "wardenLevel").presets;
assert.deepEqual(
  presets.choices.map((c) => c.value),
  ["150", "300", "400", "450", "500"],
);
for (const { settings, value } of presets.choices) {
  assert.equal(settings.wardenLevel, value);
  for (const key of Object.keys(settings)) assert.ok(key in controls.defaultMechanicsConfig);
  assert.equal(settings.wardenSpeed, value === "150" ? "overclocked" : value === "300" ? "double" : "insanity");
  assert.equal(settings.ancientHaste, Number(value) >= 300);
  assert.equal(settings.acceleration, Number(value) >= 300);
  assert.equal(settings.penetration, Number(value) >= 300);
  assert.equal(settings.stayVigilant, Number(value) >= 450);
  assert.equal(settings.aerialAssault, value === "500");
}
// Reapplying a preset at the same level updates the first cast too.
for (const wardenStart of ["shield", "final"]) {
  const encounter = new WardensEncounter();
  encounter.configureRunStart({ wardenStart, wardenLevel: "500" });
  encounter.configureRunStart({ wardenStart, ...presets.choices.at(-1).settings }, { world: { getNpcs: () => [] } });
  if (wardenStart === "shield") assert.equal(encounter.beamAt, 15);
  else assert.equal(encounter.attackAt, 3);
}
const state = {
  config: presets.choices.at(-1).settings,
  full: true,
  won: true,
  phaseTicks: {},
  coreWindows: [],
  downs: 2,
  side: "east",
};
const report = (hits, change = {}) =>
  fightReport({
    encounter: { state: { ...state, ...change } },
    damageHistory: hits.map(([source, prayedCorrectly, effectiveDamage = 5], i) => ({
      tick: 10 + i,
      targetId: "player",
      source,
      effectiveDamage,
      prayedCorrectly,
    })),
  }).sections.slice(-2);
const safe = [
  ["Energy absorption"],
  ["Elidinis charged shot"],
  ["Akkha magic", true],
  ["Warden range", false, 0],
];
const [solo, practice] = report(safe);
assert.deepEqual(
  solo.rows.map(([, status]) => status),
  ["Met", "Met"],
);
assert.deepEqual(practice.rows, [
  ["Team required", "2+ players"],
  ["Setup", "Ready"],
  ["Avoidable hits", "0"],
]);
const [incomplete, failure] = report(
  [
    ...safe,
    ["Zebak range", false],
    ["Red lightning"],
    ["Floor slam"],
    ["Imprisonment"],
    ["Siphon shockwave"],
    ["Kephri impact", true],
    ["Tumeken drones"],
  ],
  { won: false },
);
assert.equal(incomplete.rows[0][1], "Incomplete");
assert.deepEqual(failure.rows.slice(-2), [
  ["Avoidable hits", "7"],
  ["First hit", "Zebak range · 0:08.4"],
]);
assert.match(
  report([], { full: false, config: presets.choices[0].settings })[1].rows[1][1],
  /Full fight.*Insanity/,
);

// Replay a complete fight. Rendering the same instant twice must leave
// the simulation untouched and produce identical positions after a seek.
const scene = { terrainHeights: { 32: { 34: 0, 37: 0 } }, YH: () => 1 };
const seen = new Set();
const result = await runScenario(scenarios[0], {
  onTick(tick, engine) {
    const {
      npcs,
      encounter: { state: s },
    } = engine.getState();
    const draw = () => {
      const queue = { commands: [] };
      drawParticles(scene, queue, s, tick + 0.4, npcs);
      assert.ok(queue.commands.length <= 1);
      return queue.commands[0];
    };
    const mesh = draw();
    if (s.energy.length) {
      assert.equal(markers(s).length, 0);
      assert.ok(markers(s, true).length);
      assert.equal(s.energyFrom.length, s.energy.length);
    }
    if (!mesh) return;
    assert.equal(mesh.animated, true);
    assert.ok(mesh.positions.length && mesh.positions.every(Number.isFinite));
    assert.equal(mesh.positions.length, mesh.normals.length);
    if (!seen.has(s.phase)) assert.deepEqual(draw().positions, mesh.positions);
    seen.add(s.phase);
    if (s.bursts?.length) seen.add("skulls");
    if (s.arrivalAt != null) seen.add("arrival");
    if (s.defeatAt != null) seen.add("victory");
  },
});
assert.equal(result.outcome, "victory");
for (const effect of [
  "obelisk",
  "waking",
  "shield",
  "falling",
  "core",
  "rising",
  "restoring",
  "arrival",
  "skulls",
  "enrage",
  "victory",
])
  assert.ok(seen.has(effect), effect);
console.log("Wardens feedback ok");
