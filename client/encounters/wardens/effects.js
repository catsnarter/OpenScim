import { createSeededRandom } from "../../engine/random.js";
import { emitInfernoVisual } from "../inferno/events.js";
import { finalFloor, safe, slamDelay, shieldFloor } from "./floor.js";

// OBS Outside 0BroP9WsrWeD8xn5aRj1Lg and Y3k7Kc7xmn5NN4hLyC94WQ.
// Only server sounds go here. The cache already plays the frame sounds
// for kneeling, core pulses, slams and attacks.
const sounds = {
  core: [[6201, 0, 15]],
  landing: [[6159, 0, 6]],
  pulse: [[6230, 0, 7]],
  clear: [
    [6087, 0],
    [6183, 50],
    [6038, 59],
    [6110, 73],
    [6243, 73],
    [6215, 120],
    [6115, 188],
  ],
  strike: [[6116, 0]],
  crack: [[6160, 0]],
  collapse: [
    [6247, 0, 9],
    [6153, 30, 9],
    [6124, 60, 9],
    [6219, 90, 9],
  ],
  awaken: [
    [6065, 0],
    [6167, 164],
  ],
  defeat: [
    [6143, 0],
    [6044, 330],
  ],
};

// Inferred mix, measured against the cached PCM. The renderer applies
// one gain per event, then the user's bus volume and distance falloff.
// Leave headroom for overlapping strikes, collapse and animation sounds.
const gain = {
  core: 0.32,
  landing: 0.25,
  pulse: 0.86,
  clear: 0.17,
  strike: 0.21,
  crack: 1,
  collapse: 0.16,
  awaken: 0.23,
  defeat: 0.44,
};

export const wardensAudio = {
  layerName: "wardens",
  rules: {
    inferno_visual: {
      preloadIds: Object.values(sounds)
        .flat()
        .map(([id]) => id),
      resolve({ wardenSound, soundTiles, strikeStep }) {
        if (!Object.hasOwn(sounds, wardenSound)) return { kind: "pass" };
        // CACHE 6116 lasts 1.75s, so three successive strikes overlap.
        // Inferred envelope keeps the first transient and backs off its
        // repeats. No wall clock or retained mixer state on restart/seek.
        const level = wardenSound === "strike" ? [1, 0.76, 0.64][strikeStep] ?? 1 : 1;
        return {
          kind: "play",
          volume: gain[wardenSound] * level,
          sound: sounds[wardenSound].flatMap(([id, delayCycles, range]) =>
            range
              ? soundTiles.map((position) => ({ channel: "area", id, delayCycles, range, position }))
              : [{ channel: "sfx", id, delayCycles }],
          ),
        };
      },
    },
  },
};

export function effect(ctx, { graphics = [], projectiles = [], animations = [], wardenSound, soundTiles, strikeStep }) {
  // All skulls start the same waveform in phase. Keep the loudest
  // source, using the audio renderer's Manhattan distance to the player.
  // The listener at emission also makes the sound stable on replay.
  if (soundTiles?.length > 1) {
    const [x, y] = ctx.world.getPlayer().position;
    const distance = ([a, b]) => Math.abs(x - a) + Math.abs(y - b);
    soundTiles = [soundTiles.reduce((a, b) => (distance(b) < distance(a) ? b : a))];
  }
  emitInfernoVisual(ctx.tickEvents, {
    graphics,
    projectiles,
    animations,
    ...(wardenSound ? { wardenSound, soundTiles } : {}),
    ...(strikeStep != null ? { strikeStep } : {}),
  });
}

const tile = (position) => ({ kind: "tile", position });
export const graphic = (spotAnimId, position, delayCycles = 0, height = 0) => ({
  spotAnimId,
  target: tile(position),
  height,
  delayCycles,
  onGround: height === 0,
});

// OBS 2220..2223 have the same footprint. Choose the cosmetic variant
// without consuming the seeded rolls used by the fight.
export function floorSlam(ctx, side) {
  const graphics = finalFloor
    .filter(([x]) => !safe(x, side))
    .map((p) => {
      const [x, y] = p;
      const variant = (x * 37 + y * 19 + x * y * 7 + ctx.tick * 13) % 4;
      return graphic(2220 + variant, p, Math.round(slamDelay(p) * 30));
    });
  effect(ctx, { graphics });
}

// OBS 2226 from the Warden to the floor and back, 2227 to surviving skulls.
export function siphon(ctx, positions, stage) {
  const out = stage === "launch",
    pulse = stage === "pulse";
  const projectiles = positions.map((p) => ({
    spotAnimId: pulse ? 2227 : 2226,
    sourcePosition: pulse ? [32, 35] : out ? [32, 36] : p,
    target: tile(out || pulse ? p : [32, 36]),
    startDelayCycles: out ? 30 : 0,
    endDelayCycles: out ? 120 : pulse ? 90 : 58,
    startHeight: pulse ? 400 : out ? 350 : 80,
    endHeight: pulse ? 20 : out ? 80 : 350,
    slope: pulse ? 0 : 20,
    startOffset: pulse ? 70 : 0,
  }));
  effect(ctx, {
    projectiles,
    graphics: out ? positions.map((p) => graphic(1447, p)) : [],
    wardenSound: out ? null : stage,
    soundTiles: pulse ? positions : undefined,
  });
}

export function enrageEffects(f, ctx) {
  // OBS the crack precedes each 2228 volley by two ticks.
  if (f.edge > 37 && ctx.tick === f.collapseAt - 2) effect(ctx, { wardenSound: "crack" });
  if (f.fall && ctx.tick - f.fall.start < 4) {
    const { y, at, start } = f.fall;
    const projectiles = Object.keys(at)
      .filter((x) => at[x] === ctx.tick)
      .map((x) => ({
        spotAnimId: 2228,
        sourcePosition: [Number(x), y],
        target: tile([32, 10]),
        startDelayCycles: 0,
        endDelayCycles: 90,
        startHeight: 0,
        endHeight: 800,
        slope: 20,
        startOffset: 0,
      }));
    effect(ctx, { projectiles, wardenSound: ctx.tick === start ? "collapse" : null, soundTiles: [[32, y]] });
  }
  for (const h of f.pending) {
    if (h.source !== "Red lightning") continue;
    const left = h.due - ctx.tick;
    if (left !== 3 && left !== 0) continue;
    // OBS 2197 persists over a newly collapsed row. Collision is separate.
    const graphics = h.tiles.map((p) => graphic(left ? 1446 : 2197, p));
    if (graphics.length) {
      // OBS three impacts starting three ticks into each six-tick burst.
      const strikeStep = left ? undefined : (ctx.tick - f.lightningAt - 3) % 6;
      effect(ctx, { graphics, wardenSound: left ? null : "strike", strikeStep });
    }
  }
}

// OBS 0BroP9WsrWeD8xn5aRj1Lg: three flashes per tick for four ticks,
// including repeats, on the outside of a five-tile square. Inferred
// uniform sampling, independent of combat rolls.
const rim = Array.from({ length: 16 }, (_, i) => {
  const step = i % 4;
  return [
    [30 + step, 32],
    [34, 32 + step],
    [34 - step, 36],
    [30, 36 - step],
  ][Math.floor(i / 4)];
});
export function pillarFlashes(f, ctx, type) {
  const id = { skull: 2198, converge: 2199, windmill: 2200 }[type];
  const random = createSeededRandom(f.seed ^ ctx.tick);
  const graphics = Array.from({ length: 12 }, (_, i) =>
    graphic(id, rim[Math.floor(random() * rim.length)], 30 * Math.floor(i / 3)),
  );
  effect(ctx, { graphics });
}

// OBS 2236 leads the windmill by three ticks. Queue each moving front
// only while the pillar is active so a down cancels future fronts.
export function pillarEffects(f, ctx) {
  for (const h of f.pending) {
    const left = h.due - ctx.tick;
    if (h.source === "Obelisk windmill" && (left === 0 || left === 3)) {
      effect(ctx, {
        graphics: h.tiles.map(([x, y]) =>
          graphic(left ? 2236 : 2234, [x, y], left ? 30 : 2 * Math.max(Math.abs(x - 32), Math.abs(y - 34))),
        ),
      });
    } else if (left === 1 && h.source === "Obelisk converge" && h.fanAt === h.due) {
      // OBS xxu3uGr2SMplZGVEySOUUw +160/+166 and +302/+308.
      // A line races outward one tick before each returning fan.
      const graphics = shieldFloor
        .filter(([x, y]) =>
          h.axis === "vertical" ? x === 32 && Math.abs(y - 34) >= 2 : y === 34 && Math.abs(x - 32) >= 2,
        )
        .map(([x, y]) => graphic(2234, [x, y], 2 * Math.max(Math.abs(x - 32), Math.abs(y - 34))));
      effect(ctx, { graphics });
    } else if (h.source === "Obelisk converge" && h.fanAt === ctx.tick) {
      // OBS 2235 is emitted as one fan with per-tile start delays.
      // The renderer can finish it even if the shield breaks mid-sweep.
      effect(ctx, { graphics: h.tiles.map((p) => graphic(2235, p, left * 30)) });
    } else if (left === 0 && h.source === "Obelisk skull") {
      effect(ctx, { graphics: h.tiles.map((p) => graphic(2198, p)) });
    } else if (left === 0 && h.source === "Imprisonment") {
      effect(ctx, { graphics: h.tiles.map((p) => graphic(2212, p, 0, 10)) });
    }
  }
}
