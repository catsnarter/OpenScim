import { rowWidth, supported, slamDelay } from "./floor.js";
// Practice lightning is drawn above the cache floor.
const identity = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

function geometry(scene, id) {
  const points = [],
    shades = [],
    palette = new Map();
  function quad(a, b, c, d, color) {
    if (!palette.has(color)) palette.set(color, scene.YH(color));
    const shade = palette.get(color);
    for (const p of [a, b, c, a, c, d]) {
      points.push(...p);
      shades.push(shade);
    }
  }
  function diamond(x, y, r, z, color) {
    quad([x - r, y, z], [x, y - r, z], [x + r, y, z], [x, y + r, z], color);
  }
  function mesh(animated = false) {
    const normals = new Float32Array(points.length);
    for (let i = 2; i < points.length; i += 3) normals[i] = 1;
    return {
      kind: "mesh3d",
      meshId: "wardens-" + id,
      materialId: "tile-outline",
      cullFace: "none",
      depth: "readwrite",
      blend: "normal",
      zIndex: 0,
      modelMatrix: identity(),
      positions: new Float32Array(points),
      normals,
      perVertexHslColors: new Float32Array(shades),
      animated,
    };
  }
  function ring(x, y, r, z, color) {
    const point = (i, radius) => [
      x + radius * Math.cos((i * Math.PI) / 8),
      y + radius * Math.sin((i * Math.PI) / 8),
      z,
    ];
    for (let i = 0; i < 16; i++)
      quad(point(i, r), point(i + 1, r), point(i + 1, r - 0.05), point(i, r - 0.05), color);
  }
  return { quad, diamond, ring, mesh };
}

function lightning(scene, s, z, time) {
  const { quad, diamond, ring, mesh } = geometry(scene, "lightning");
  let visible = false;
  for (const hit of [...s.warnings, ...s.strikes]) {
    if (hit.source !== "Red lightning") continue;
    const left = hit.due - time;
    for (const [x, y] of hit.tiles) {
      if (!supported([x, y], s)) continue;
      visible = true;
      const a = x + 0.5,
        b = y + 0.5;
      const r = 0.46 - 0.08 * Math.max(0, left);
      ring(a, b, r, z + 0.035, left > 1 ? "#ff4868" : "#ffbe77");
      diamond(a, b, r * 0.66, z + 0.04, left > 1 ? "#98203b" : "#ff3021");
      diamond(a, b, r * 0.33, z + 0.045, left > 1 ? "#ff7080" : "#fff7b3");
      if (hit.due !== s.tick) continue;
      const pulse = Math.max(0.08, 1 + left);
      const bend = Math.sin(x * 7 + y + hit.due + left * 9) * 0.16;
      // Two crossed ribbons keep the flash visible when the camera turns.
      for (const axis of [0, 1]) {
        const point = (offset, h, width) => [
          a + (axis ? width * pulse : offset),
          b + (axis ? offset : width * pulse),
          z + h,
        ];
        const path = [
          [0, 0.03],
          [-0.16 + bend, 0.64],
          [0.09, 0.53],
          [-0.08 - bend, 1.35],
          [0.15, 1.21],
          [bend, 2.25],
        ];
        for (let i = 1; i < path.length; i++) {
          const p = path[i - 1],
            q = path[i];
          quad(
            point(...p, -0.07),
            point(...p, 0.07),
            point(...q, 0.044),
            point(...q, -0.044),
            i % 2 ? "#ff3b38" : "#ffc27c",
          );
        }
      }
    }
  }
  return visible ? mesh(true) : null;
}

// Inferred practice effects. Derive every frame from the snapshot so a
// replay seek or reset never retains particles from the previous timeline.
function waves(scene, s, z, time) {
  const { quad, diamond, ring, mesh } = geometry(scene, "waves");
  let visible = false;
  for (const h of [...s.warnings, ...s.strikes]) {
    const slam = h.source === "Floor slam";
    const shock = h.source === "Siphon shockwave";
    if (!slam && !shock && !h.source.endsWith(" impact")) continue;
    for (const p of h.tiles) {
      if (!supported(p, s)) continue;
      const [x, y] = p;
      if (!slam && !shock) {
        const high = z + 0.12 + Math.max(0, h.due - time) ** 2 * 0.42;
        diamond(x + 0.5, y + 0.5, 0.36, z + 0.04, "#a02c19");
        diamond(x + 0.5, y + 0.5, 0.23, high, "#ffca73");
        visible = true;
        continue;
      }
      const age = time - (slam ? h.castAt + slamDelay(p) : h.due);
      if (age < -0.35 || age >= 1) continue;
      visible = true;
      const peak = z + 0.04 + 0.36 * Math.sin((Math.PI * (age + 0.35)) / 1.35);
      const top = [x + 0.5, y + 0.5, peak];
      const corners = [
        [x, y, z + 0.03],
        [x + 1, y, z + 0.03],
        [x + 1, y + 1, z + 0.03],
        [x, y + 1, z + 0.03],
      ];
      for (let i = 0; i < 4; i++)
        quad(
          corners[i],
          corners[(i + 1) % 4],
          top,
          top,
          shock ? (i % 2 ? "#c33c5e" : "#842443") : i % 2 ? "#cc7028" : "#8a482b",
        );
      diamond(x + 0.5, y + 0.5, 0.17, peak + 0.01, shock ? "#ffbaba" : "#ffdf87");
    }
  }
  // OBS 2226 waits 30 cycles, travels 90 from (32,36) and takes
  // about two ticks to return on clear. Inferred arc and trail.
  const landing = s.phase === "siphons" && s.tick < s.spawnAt;
  const returning = s.returnAt != null && time >= s.returnAt && time < s.returnAt + 2;
  if (landing || returning) {
    const age = returning ? time - s.returnAt : time - s.siphonAt - 1;
    for (const [x, y] of s.skullTiles) {
      visible = true;
      if (landing) ring(x + 0.5, y + 0.5, 0.44 - 0.035 * age, z + 0.06, "#ffb75f");
      for (let i = 0; i < 7; i++) {
        const progress = (age - i * 0.06) / (returning ? 2 : 3);
        if (progress < 0 || progress > 1) continue;
        const u = returning ? 1 - progress : progress;
        const a = 32.5 + (x - 32) * u,
          b = 36.5 + (y - 36) * u;
        const h = z + 2.73 - 2.1 * u + 1.15 * Math.sin(Math.PI * u);
        const r = 0.17 - i * 0.02;
        const color = i === 0 ? "#fff3cb" : returning ? "#53f3da" : "#ff604d";
        diamond(a, b, r, h, color);
        quad([a - r, b, h], [a, b, h - r], [a + r, b, h], [a, b, h + r], color);
      }
    }
  }
  if (s.phase === "siphons" && !landing) {
    // OBS 2227 travels from (32,35) to each active skull over three ticks,
    // with another pulse every two. Inferred arc and colour.
    for (const [x, y] of s.activeSkulls) {
      visible = true;
      const age = time - s.spawnAt - 1; // OBS 2227 starts one tick after spawn
      ring(
        x + 0.5,
        y + 0.5,
        0.4 + 0.04 * Math.sin(age * Math.PI),
        z + 0.04,
        s.deadline - s.tick <= 3 ? "#ff3528" : "#ff9c61",
      );
      for (let t = age % 2; t <= 3; t += 2) {
        if (t > age) break;
        for (let i = 0; i < 5; i++) {
          const u = (t - i * 0.07) / 3;
          if (u < 0) continue;
          diamond(
            32.5 + (x - 32) * u,
            35.5 + (y - 35) * u,
            0.16 - i * 0.025,
            z + 3.1 - 2.5 * u + Math.sin(Math.PI * u),
            i ? "#e84265" : "#ffe3bd",
          );
        }
      }
    }
  }
  return visible ? mesh(true) : null;
}

// CACHE 15696 has scenery on two planes. Only the 147 decorations on
// plane 1 form the playable platform. Plane 2 is a separate room.
export const finalSquare = { x: 61, y: 80 };

export async function loadPlatform(scene, loader) {
  const { mapLoader } = scene.lastTerrainArgs;
  const [map, terrain] = await Promise.all([
    mapLoader.loadLocations(finalSquare.x, finalSquare.y),
    mapLoader.loadMapSquare(finalSquare.x, finalSquare.y),
  ]);
  if (!map || !terrain) throw new Error("Missing Wardens final map 15696");
  // Anchor both planes to the actor surface without mutating the shared
  // map cache. CACHE local (32,37) is the centre of the last intact row.
  const offset = scene.terrainHeights[32][37] - terrain.tileHeights[1][32][37];
  const terrainHeightPlanes = terrain.tileHeights
    .slice(0, 2)
    .map((plane) => plane.map((column) => column.map((height) => height + offset)));
  const entries = map.locations
    .filter((loc) => loc.level === 0 || loc.level === 1)
    .map((location) => ({
      location,
      locType: loader.loadLocType(location.id),
      terrainHeightPlanes,
      mapSquareOffset: { x: 0, y: 0 },
      terrainContextOrigin: { x: 0, y: 0 },
    }))
    .filter((e) => e.locType);
  const tiles = entries.filter(({ location: l }) => l.level === 1 && l.id >= 45646 && l.id <= 45648);
  const make = async (locations, id) => {
    const renderer = new scene.locRenderer.constructor();
    renderer.setTerrainHeights(terrainHeightPlanes[0]);
    await renderer.load(loader, locations, { bounds: null, levels: [0, 1] });
    for (const [i, command] of renderer.cachedLocMeshes.entries()) {
      command.meshId = id + (i ? "-" + i : "");
    }
    return renderer;
  };

  const room = await make(
    entries.filter((e) => e.location.level === 1 && !tiles.includes(e)),
    "wardens-15696",
  );
  const ruins = await make(
    entries.filter((e) => e.location.level === 0),
    "wardens-ruins",
  );
  const rows = [];
  // OBS/CACHE actual decoration placements, partitioned for row loss.
  for (let y = 37; y <= 45; y++) {
    const row = tiles.filter(({ location: l }) => l.localY === y);
    if (row.length !== rowWidth(y)) throw new Error("Incomplete Wardens floor at " + y);
    const intact = await make(row, "wardens-row-" + y);
    intact.tiles = new Map();
    // Keep a single draw for intact rows. Only split the breaking row.
    if (y > 37)
      for (const entry of row) {
        const x = entry.location.localX;
        intact.tiles.set(x, await make([entry], "wardens-tile-" + x + "-" + y));
      }
    rows.push(intact);
  }
  return {
    room,
    ruins,
    rows,
    dispose() {
      room.dispose();
      ruins.dispose();
      for (const row of rows) {
        for (const tile of row.tiles.values()) tile.dispose();
        row.dispose();
      }
    },
  };
}

export function drawPlatform(scene, queue, s, time) {
  if (!scene.terrainHeights || !scene.cachedTerrainMeshes?.length) return;
  const hidden = new Set([...scene.cachedTerrainMeshes, ...scene.locRenderer.cachedLocMeshes]);
  if (!queue.commands.some((c) => scene.cachedTerrainMeshes.includes(c))) return;
  if (!scene.tombFrames) {
    scene.tombFrames = new Set();
    for (const frames of scene.locRenderer.animatedLocFrameMeshes.values())
      for (const frame of frames) for (const command of frame) scene.tombFrames.add(command);
  }
  queue.commands = queue.commands.filter((c) => !hidden.has(c) && !scene.tombFrames.has(c));
  const { room, ruins, rows } = scene.platform;
  ruins.renderLocs(queue);
  room.renderLocs(queue);
  for (let y = 37; y <= s.edge; y++) if (y !== s.fall?.y) rows[y - 37].renderLocs(queue);
  const z = -scene.terrainHeights[32][37] / 128; // CACHE height units
  if (s.fall) {
    const { y, at } = s.fall;
    for (const [x, tile] of rows[y - 37].tiles) {
      const age = time - at[x];
      if (age < 0) tile.renderLocs(queue);
      else if (age < 3) {
        // OBS 2228 leaves each lost tile for (32,10), duration 90 cycles.
        // Inferred shrinking fragment and arc in place of a full slab.
        const u = age / 3,
          scale = (1 - u) ** 3;
        const modelMatrix = identity();
        modelMatrix[0] = modelMatrix[5] = modelMatrix[10] = scale;
        modelMatrix[12] = (x + 0.5) * (1 - scale) + (32 - x) * u;
        modelMatrix[13] = (y + 0.5) * (1 - scale) + (10 - y) * u;
        modelMatrix[14] = z * (1 - scale) + 6.25 * u + 1.8 * Math.sin(Math.PI * u);
        for (const cmd of tile.cachedLocMeshes) queue.commands.push({ ...cmd, modelMatrix });
      }
    }
  }
  const wave = waves(scene, s, z, time);
  if (wave) queue.commands.push(wave);
  if (s.phase === "enrage") {
    const flash = lightning(scene, s, z, time);
    if (flash) queue.commands.push(flash);
  }
}
