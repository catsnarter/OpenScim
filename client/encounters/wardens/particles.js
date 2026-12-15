import { droneCenters, slamDelay, supported } from "./floor.js";
import { geometry } from "./platform.js";

// Inferred artistic geometry, colours, arc lengths and fade times. All
// motion samples the simulation clock, including on pause and rewind.
// One dynamic mesh for the whole pass, with no combat RNG or per-tile draws.
const amber = ["#ffb542", "#cc5326", "#fff6ba"];
const blue = ["#58caff", "#285cb8", "#dcffff"];
const red = ["#fe6650", "#922644", "#ffe3b3"];
const stone = ["#ac7563", "#644340", "#e3b284"];
const jade = ["#74dfa8", "#178778", "#deffe6"];
const west = droneCenters("west"),
  east = droneCenters("east");
const tau = 2 * Math.PI;
const mix = (a, b, t) => a + (b - a) * t;

export function drawParticles(scene, queue, s, time, npcs) {
  if (!scene.terrainHeights) return;
  const { phase, tick } = s;
  const final = ["final", "siphons", "enrage"].includes(phase);
  const base = -scene.terrainHeights[32][final ? 37 : 34] / 128; // CACHE
  const batch = geometry(scene, "particles");
  const { quad } = batch;
  const step = Math.max(0, Math.min(1, time - tick));

  function gem(x, y, z, r, h, palette) {
    const a = [x - r, y, z],
      b = [x, y + r, z],
      c = [x + r, y, z],
      d = [x, y - r, z];
    const top = [x, y, z + h],
      bottom = [x, y, z - h];
    quad(top, a, bottom, b, palette[0]);
    quad(top, b, bottom, c, palette[1]);
    quad(top, c, bottom, d, palette[0]);
    quad(top, d, bottom, a, palette[2]);
  }
  function arc(x, y, z, r, width, start, span, n, color) {
    const point = (t, radius) => [x + radius * Math.cos(t), y + radius * Math.sin(t), z];
    let a = point(start, r),
      b = point(start, r - width);
    for (let i = 1; i <= n; i++) {
      const angle = start + (span * i) / n;
      const c = point(angle, r - width),
        d = point(angle, r);
      quad(a, b, c, d, color);
      a = d;
      b = c;
    }
  }
  function burst(x, y, z, age, size, palette, count = 7) {
    if (age < 0 || age >= 1) return;
    const r = (1 - age) * size * 0.092;
    for (let i = 0; i < count; i++) {
      const angle = x + y * 3 + (tau * i) / count;
      const reach = size * (0.12 + age) * (i % 2 ? 0.75 : 1);
      const h = size * age * (1 - age) * ((i % 3) + 1.6);
      gem(x + reach * Math.cos(angle), y + reach * Math.sin(angle), z + h + r, r, 2 * r, palette);
    }
  }
  const route = s.side === "west" ? blue : amber;
  if (phase === "obelisk") {
    for (const [i, [x, y]] of s.energy.entries()) {
      const [a, b] = s.energyFrom?.[i] ?? [x, y];
      const palette = x < 32 ? blue : amber;
      const z = base + 0.36 + 0.05 * Math.sin(time * 3 + i);
      for (let k = 0; k < 3; k++) {
        const t = Math.max(0, step - 0.19 * k);
        if (k && (t === 0 || (x === a && y === b))) break;
        const r = 0.21 / (1 + k);
        gem(0.5 + mix(a, x, t), 0.5 + mix(b, y, t), z, r, r * 1.18, palette);
      }
    }
    for (const hit of s.warnings) {
      if (!hit.source.endsWith(" drones")) continue;
      const left = hit.due - time,
        elidinis = hit.source.startsWith("Elidinis");
      const palette = elidinis ? blue : amber;
      for (const [a, b] of elidinis ? west : east) {
        const x = a + 0.5,
          y = b + 0.5,
          z = base + 0.35 + Math.min(1, left) * 0.96;
        gem(x, y, z, 0.28, 0.29, palette);
        arc(x, y, z, 0.53, 0.22, time, tau, 8, palette[1]);
        arc(x, y, z + 0.025, 0.56, 0.07, time, tau, 8, palette[0]);
        arc(x, y, base + 0.06, 1.46 - 0.24 * left, 0.07, time, tau, 8, left < 1 ? palette[2] : palette[0]);
      }
    }
  }
  // CACHE five-tile actors. Follow the actual moving footprint rather
  // than anchoring the effect to the initial position of either statue.
  const id = {
    waking: s.side,
    shield: "shield",
    falling: "kneeling",
    rising: "kneeling",
    restoring: "dormant",
  }[phase];
  const actor = id && npcs.find((npc) => npc.id === id);
  if (actor) {
    const [a, b] = actor.previousPosition ?? actor.position,
      [u, v] = actor.position;
    const x = mix(a, u, step) + 2.5,
      y = mix(b, v, step) + 2.5;
    const left = s.deadline - time;
    if (phase === "shield" || phase === "rising") {
      const palette = s.style === "magic" ? blue : jade;
      const radius = phase === "rising" ? 2.2 - left * 0.8 : 2.2;
      for (let i = 0; i < 3; i++) {
        const angle = time * 0.68 + (i * tau) / 3;
        const z = base + 0.38 + 0.13 * Math.sin(angle * 2);
        arc(x, y, z, radius, 0.062, angle, 1.35, 6, palette[0]);
        gem(x + radius * Math.cos(angle), y + radius * Math.sin(angle), z, 0.085, 0.2, palette);
      }
    } else if (phase === "falling") {
      burst(x, y, base + 0.1, (7 - left) / 1.4, 2.4, route, 14); // OBS seven ticks to landing
      burst(x, y, base + 2.3, 2 - left, 1.15, route);
    } else if (left <= 15) {
      const palette = phase === "waking" ? route : route === amber ? blue : amber;
      for (let i = 0; i < 14; i++) {
        const t = (time * 0.34 + i / 14) % 1,
          angle = time * 0.8 + i * 2.4;
        const r = 2.6 - 1.9 * t;
        gem(x + r * Math.cos(angle), y + r * Math.sin(angle), base + 0.3 + 4 * t, 0.1, 0.26, palette);
      }
    }
  }
  if (phase === "core") {
    const core = npcs.find((n) => n.id === "core");
    if (core) {
      const [x, y] = core.position;
      const window = s.coreWindows.at(-1);
      if (window) burst(x + 0.5, y + 0.5, base + 0.1, time - window.opensAt + 2, 1.15, route);
      const closing = s.deadline - time;
      if (closing <= 2) arc(x + 0.5, y + 0.5, base + 0.1, 0.35 + 0.45 * closing, 0.08, time, tau, 12, route[0]);
    }
  }
  if (phase === "restoring" || s.arrivalAt != null) {
    const t = phase === "restoring" ? time - s.deadline : time - s.arrivalAt;
    if (t >= -2 && t < 2) {
      const r = 1 + Math.abs(t) * 5;
      arc(32.5, 34.5, base + 0.12, r, 0.22, time, tau, 36, amber[0]);
      arc(32.5, 34.5, base + 0.15, r + 0.28, 0.08, time, tau, 36, amber[2]);
    }
  }
  if (final) {
    for (const [x, y] of s.bursts ?? []) burst(x + 0.5, y + 0.5, base + 0.14, step, 1.2, red, 10);
    for (const hit of [...s.warnings, ...s.strikes]) {
      if (hit.source === "Floor slam") {
        for (const p of hit.tiles) {
          const age = time - hit.castAt - slamDelay(p);
          if (age < 0 || age >= 0.7) continue;
          const [x, y] = p;
          const h = age * (0.7 - age) * 2;
          gem(x + 0.5, y + 0.5, base + 0.1 + h, 0.12 * (1 - age), 0.13, stone);
        }
      } else if (hit.due === tick && ["Kephri impact", "Ba-Ba impact"].includes(hit.source)) {
        const [x, y] = hit.center ?? hit.tiles[0];
        if (supported([x, y], s))
          burst(x + 0.5, y + 0.5, base + 0.12, step, 1.35, hit.center ? amber : stone, 12);
      }
    }
    if (s.fall)
      for (const [x, at] of Object.entries(s.fall.at))
        if (at === tick) burst(Number(x) + 0.5, s.fall.y + 0.5, base + 0.1, step, 0.63, stone, 4);
    if (s.defeatAt != null) {
      // OBS destruction runs for 22 ticks before the backdrop dissipates.
      const t = time - s.defeatAt;
      if (t < 22)
        for (let i = 0; i < 3; i++)
          burst(32.5 + 1.5 * Math.cos((i * tau) / 3), 34.5, base + 1.5, (t * 0.65 + i / 3) % 1, 1.9, amber);
      else burst(32.5, 34.5, base + 1, (t - 22) / 3, 4, amber, 22);
    }
  }
  if (!batch.empty) queue.commands.push(batch.mesh(true));
}
