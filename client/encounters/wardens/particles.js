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
        const r = 0.27 / (1 + k);
        gem(0.5 + mix(a, x, t), 0.5 + mix(b, y, t), z, r, r * 1.18, palette);
      }
    }
    for (const hit of s.warnings) {
      if (!hit.source.endsWith(" drones")) continue;
      const left = hit.due - time,
        elidinis = hit.source.startsWith("Elidinis");
      const palette = elidinis ? blue : amber;
      // Build one faceted housing per volley. Its contact shadow shrinks
      // as the crystal lifts, then the rim flares just before impact.
      const centers = elidinis ? west : east;
      const start = batch.size;
      const x = centers[0][0] + 0.5,
        y = centers[0][1] + 0.5,
        lift = Math.min(1, Math.max(0, left)),
        z = base + 0.32 + lift * (0.94 + 0.08 * Math.sin(time * 3));
      const point = (angle, r, h) => [x + r * Math.cos(angle), y + r * Math.sin(angle), h];
      const hot = left < 1;
      const radius = 0.42 + (1 - lift) * 0.16;
      for (let i = 0; i < 6; i++) {
        const a = (i * tau) / 6 + (elidinis ? time : -time) * 0.58,
          b = a + tau / 6;
        const u = point(a, 0.56, z),
          v = point(b, 0.56, z);
        batch.triangle([x, y, base + 0.05], point(a, radius, base + 0.05), point(b, radius, base + 0.05), "#39272d");
        batch.triangle(u, v, [x, y, z - 0.29], i % 2 ? "#593839" : "#282533");
        quad(u, v, point(b, 0.31, z + 0.1), point(a, 0.31, z + 0.1), i % 2 ? palette[1] : "#b88a48");
        batch.triangle(point(a, 0.31, z + 0.1), point(b, 0.31, z + 0.1), [x, y, z + 0.5],
          hot || i === 2 ? palette[2] : palette[i % 2]);
        if (i % 2) {
          const r = 0.8 + 0.66 * (1 - lift);
          arc(x, y, base + 0.07, r, 0.095, a, 0.93, 2, hot ? palette[2] : palette[0]);
        }
      }
      batch.repeat(start, centers);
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
        // Taper each ribbon toward its tail as it rises off the floor.
        for (let k = 0; k < 6; k++) {
          const at = (j, inner) => {
            const a = angle - j * 0.22;
            const r = radius - (inner ? 0.115 * (1 - j / 6) : 0);
            return [x + r * Math.cos(a), y + r * Math.sin(a), z + j * 0.052];
          };
          quad(at(k, false), at(k, true), at(k + 1, true), at(k + 1, false), palette[k === 0 ? 2 : k < 4 ? 0 : 1]);
        }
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
      if (window) {
        const age = time - window.opensAt;
        burst(x + 0.5, y + 0.5, base + 0.1, age + 2, 1.15, route);
        // Inferred sparks converge through the landing animation and flare
        // on the first damageable tick. Follow either side's actual core.
        if (age < 0) {
          for (let i = 0; i < 8; i++) {
            const a = time + i * tau / 8;
            const r = 0.3 - age * 0.43;
            gem(x + 0.5 + r * Math.cos(a), y + 0.5 + r * Math.sin(a), base + 0.28 - age * 0.24, 0.07, 0.13, route);
          }
        } else burst(x + 0.5, y + 0.5, base + 0.08, age, 0.92, route);
      }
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
    // OBS returns take 58 cycles. The reflected hit lands at +2.
    if (s.returnAt != null && tick === s.returnAt + 2)
      burst(32.5, 36.5, base + 2.65, step, 1.7, red, 14);
    if (s.fall) {
      // Follow each departing slab with angular fragments that fall into
      // the pit, never a second tile or a lingering lightning marker.
      for (const [column, at] of Object.entries(s.fall.at)) {
        const t = time - at;
        if (t < 0 || t >= 1) continue;
        const x = Number(column);
        for (let i = 0; i < 4; i++) {
          const spin = x * 3 + i * 5 + t * (i + 2);
          const a = x + 0.15 + i * 0.23 + t * Math.cos(spin) * 0.15;
          const b = s.fall.y + 0.45 + t * (0.16 + (i % 2) * 0.3);
          const z = base + 0.08 + t * (1 + i * 0.32 - 2.6 * t);
          const r = 0.14 * (1 - t);
          const u = [a + r * Math.cos(spin), b, z + r * Math.sin(spin)];
          const v = [a - r, b + r, z - r];
          batch.triangle(u, v, [a, b - r, z + r], stone[i % 3]);
          batch.triangle(u, v, [a + r, b, z - r], "#483038");
        }
      }
    }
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
