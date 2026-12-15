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
  encounter.configureRunStart(
    { wardenStart, ...presets.choices.at(-1).settings },
    { world: { getNpcs: () => [] } },
  );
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
const cleared = [];
let parity;
const result = await runScenario(scenarios[0], {
  onTick(tick, engine) {
    const {
      npcs,
      encounter: { state: s },
    } = engine.getState();
    const wave = s.waveHistory.at(-1);
    const events = engine.getLastTickEvents();
    const flights = events.flatMap((e) => e.projectiles ?? []);
    const boss = engine.worldState.getNpc("restored");
    if (s.phase === "siphons") {
      assert.equal(boss.npcTypeId, 11764);
      assert.equal(boss.untargetable, true);
      if (tick < s.siphonAt) assert.equal(s.skullTiles.length, 0);
      if (tick === s.siphonAt - 2) {
        assert.ok(events.some((e) => e.animations?.some((clip) => clip.clipId === "siphon")));
        assert.equal(flights.filter((f) => f.spotAnimId === 2226).length, 0);
      }
      if (tick === s.siphonAt) {
        assert.equal(flights.filter((f) => f.spotAnimId === 2226).length, wave.total);
        assert.equal(s.spawnAt - tick, 4);
      }
      const pulse = flights.filter((f) => f.spotAnimId === 2227);
      if (pulse.length) {
        parity ??= tick % 2;
        assert.equal(tick % 2, parity);
        assert.equal(pulse.length, wave.total);
      }
      for (const n of npcs.filter((n) => n.npcTypeId === 11772 && n.alive))
        assert.equal(n.lockedFacing, 1024);
      const spent = npcs.filter((n) => n.npcTypeId === 11773);
      if (spent.length) {
        seen.add("reversed skulls");
        for (const n of spent) {
          assert.ok(engine.worldState.getNpc(n.id).untargetable);
          assert.equal(n.facingAngle, 1056);
          assert.equal(n.actionFacing, 0);
        }
      }
      if (s.returnAt === tick) {
        assert.equal(tick - s.spawnAt, wave.clearTicks + 1);
        assert.equal(wave.reversed, wave.total);
        assert.equal(spent.length, 0);
        assert.equal(flights.filter((f) => f.spotAnimId === 2226).length, wave.total);
      }
    }
    if (s.returnAt != null && tick === s.returnAt + 1) {
      assert.equal(boss.npcTypeId, 11762);
      assert.equal(boss.untargetable, false);
      assert.equal(wave.reflected, undefined);
    }
    if (s.returnAt != null && tick === s.returnAt + 2) {
      assert.ok(wave.reflected > 0);
      assert.ok(
        events.some(
          (e) => e.type === "hitsplat_spawned" && e.targetId === "restored" && e.amount === wave.reflected,
        ),
      );
      cleared.push(wave.wave);
    }
    if (s.won) {
      const section = fightReport(engine.getState()).sections.find(({ title }) =>
        title.startsWith("Energy Siphon"),
      );
      assert.equal(section.rows.length, 4);
      assert.ok(section.rows.every(([, outcome]) => outcome.includes("HP reflected")));
    }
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
assert.deepEqual(cleared, [1, 2, 3, 4]);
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
  "reversed skulls",
  "enrage",
  "victory",
])
  assert.ok(seen.has(effect), effect);
console.log("Wardens feedback ok");
