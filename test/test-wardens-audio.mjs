// Render the two densest Wardens sound sequences to mono samples.
// Measure the scripted layer independently of player volume and device.
import assert from "node:assert/strict";
import fs from "node:fs";
import { unpack, unzipCache } from "../tools/assets/cache.mjs";
import { synthesizeSoundEffect, SAMPLE_RATE } from "../client/audio/soundEffects.js";
import { loadEnvironment } from "../tools/determinism/harness.mjs";
import { layouts } from "../client/encounters/wardens/floor.js";

await loadEnvironment();
const { effect, wardensAudio } = await import("../client/encounters/wardens/effects.js");
const cache = await unzipCache(fs.readFileSync(new URL("../client/osrs-cache/disk.zip", import.meta.url)));
const samples = new Map();
const rule = wardensAudio.rules.inferno_visual;
const player = { position: [32, 41] };
async function peak(events) {
  const mix = new Float32Array(16 * SAMPLE_RATE);
  for (const [tick, wardenSound, soundTiles] of events) {
    let event;
    effect(
      { world: { getPlayer: () => player }, tickEvents: { emit: (e) => (event = e) } },
      { wardenSound, soundTiles },
    );
    const { sound, volume } = rule.resolve(event);
    for (const s of sound) {
      if (!samples.has(s.id)) samples.set(s.id, synthesizeSoundEffect(await unpack(await cache.group(4, s.id))));
      const wave = samples.get(s.id);
      // CACHE 30 cycles per tick, 20ms each. Treat area sounds as if
      // the listener were beside the source, before distance falloff.
      const start = ((tick * 30 + s.delayCycles) * SAMPLE_RATE) / 50;
      assert.ok(start + wave.length <= mix.length);
      for (let i = 0; i < wave.length; i++) mix[start + i] += (volume * wave[i]) / 128;
    }
  }
  return mix.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
}
const skulls = layouts[3],
  center = [player.position];
const fourthWave = await peak([
  [0, "landing", skulls],
  [1, "pulse", skulls],
  [3, "pulse", skulls],
  [5, "pulse", skulls],
  [6, "clear"],
]);
const storm = await peak([
  [0, "crack"],
  [2, "collapse", center],
  ...[3, 4, 5, 9, 10, 11].map((t) => [t, "strike"]),
]);
for (const level of [fourthWave, storm]) {
  assert.ok(level > 0.1 && level < 0.8, "Expected audible cues and mix headroom, measured " + level);
}
