import { rowWidth } from "./floor.js";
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
  return { quad, diamond, mesh };
}

function lightning(scene, s, z) {
  const { quad, diamond, mesh } = geometry(scene, "lightning");
  let visible = false;
  for (const hit of [...s.warnings, ...s.strikes]) {
    if (hit.source !== "Red lightning") continue;
    const left = hit.due - s.tick;
    for (const [x, y] of hit.tiles) {
      if (y > s.edge) continue;
      visible = true;
      const a = x + 0.5,
        b = y + 0.5;
      diamond(a, b, left > 1 ? 0.24 : 0.45, z + 0.014, left > 1 ? "#952449" : "#ef182b");
      diamond(a, b, left > 1 ? 0.13 : 0.26, z + 0.018, left > 1 ? "#421128" : "#ff9d62");
      if (left !== 0) continue;
      // Two crossed ribbons keep the flash visible when the camera turns.
      for (const axis of [0, 1]) {
        const point = (offset, h, width) => [a + (axis ? width : offset), b + (axis ? offset : width), z + h];
        const path = [
          [0, 0.03],
          [-0.16, 0.64],
          [0.09, 0.53],
          [-0.08, 1.35],
          [0.15, 1.21],
          [0, 2.25],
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

// CACHE 15696 plane 1. The plane below is the rewards chamber. OBS: 147 walkable floor decorations.
export const finalSquare = { x: 61, y: 80 };
const finalConfig = { terrainMapSquare: finalSquare, floorLevel: 1 };

export async function loadPlatform(scene, loader) {
  const map = await scene.lastTerrainArgs.mapLoader.loadLocations(
    finalSquare.x,
    finalSquare.y,
    undefined,
    finalConfig,
  );
  if (!map) throw new Error("Missing Wardens final map 15696");
  const entries = map.locations
    .filter((loc) => loc.level === 0)
    .map((location) => ({
      location, locType: loader.loadLocType(location.id),
      terrainHeightPlanes: [scene.terrainHeights],
      mapSquareOffset: { x: 0, y: 0 }, terrainContextOrigin: { x: 0, y: 0 },
    }))
    .filter((e) => e.locType);
  const tiles = entries.filter(({ location: l }) => l.id >= 45646 && l.id <= 45648);
  const make = async (locations, id) => {
    const renderer = new scene.locRenderer.constructor();
    renderer.setTerrainHeights(scene.terrainHeights);
    await renderer.load(loader, locations, { bounds: null, levels: [0] });
    for (const [i, command] of renderer.cachedLocMeshes.entries()) {
      command.meshId = id + (i ? "-" + i : "");
    }
    return renderer;
  };

  const room = await make(
    entries.filter((e) => !tiles.includes(e)),
    "wardens-15696",
  );
  const rows = [];
  // OBS/CACHE actual decoration placements, partitioned for row loss.
  for (let y = 37; y <= 45; y++) {
    const row = tiles.filter(({ location: l }) => l.localY === y);
    if (row.length !== rowWidth(y)) throw new Error("Incomplete Wardens floor at " + y);
    rows.push(await make(row, "wardens-row-" + y));
  }
  return {
    room,
    rows,
    dispose() {
      room.dispose();
      for (const row of rows) row.dispose();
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
  const { room, rows } = scene.platform;
  room.renderLocs(queue);
  for (let y = 37; y <= s.edge; y++) rows[y - 37].renderLocs(queue);
  if (s.phase === "enrage") {
    if (scene.flashTick !== s.tick || scene.flashEdge !== s.edge) {
      scene.flashTick = s.tick;
      scene.flashEdge = s.edge;
      scene.flash = lightning(scene, s, -scene.terrainHeights[32][37] / 128); // CACHE height units
    }
    if (scene.flash) queue.commands.push(scene.flash);
  }
  const age = time - s.fellAt;
  // OBS row removal spans four ticks. Inferred fall curve.
  if (s.edge < 45 && age >= 0 && age < 4) {
    const modelMatrix = identity();
    modelMatrix[14] = -0.5 * age * age;
    for (const command of rows[s.edge + 1 - 37].cachedLocMeshes) queue.commands.push({ ...command, modelMatrix });
  }
}
