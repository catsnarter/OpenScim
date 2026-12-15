import { rowWidth, supported } from "./floor.js";
// Only unrecorded skip waves and Kephri impacts use practice geometry.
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

function waves(scene, s, z, time) {
  const { quad, diamond, mesh } = geometry(scene, "waves");
  let visible = false;
  for (const h of [...s.warnings, ...s.strikes]) {
    const shock = h.source === "Siphon shockwave";
    if (!shock && h.source !== "Kephri impact") continue;
    for (const p of h.tiles) {
      if (!supported(p, s)) continue;
      const [x, y] = p;
      if (!shock) {
        const high = z + 0.12 + Math.max(0, h.due - time) ** 2 * 0.42;
        diamond(x + 0.5, y + 0.5, 0.36, z + 0.04, "#a02c19");
        diamond(x + 0.5, y + 0.5, 0.23, high, "#ffca73");
        visible = true;
        continue;
      }
      const age = time - h.due;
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
      for (let i = 0; i < 4; i++) quad(corners[i], corners[(i + 1) % 4], top, top, i % 2 ? "#c33c5e" : "#842443");
      diamond(x + 0.5, y + 0.5, 0.17, peak + 0.01, "#ffbaba");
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
  const rows = [],
    templates = new Map();
  // OBS/CACHE actual decoration placements, partitioned for row loss.
  for (let y = 37; y <= 45; y++) {
    const row = tiles.filter(({ location: l }) => l.localY === y);
    if (row.length !== rowWidth(y)) throw new Error("Incomplete Wardens floor at " + y);
    const intact = await make(row, "wardens-row-" + y);
    intact.tiles = new Map();
    // Keep a single draw for intact rows. Only split the breaking row.
    if (y > 37)
      for (const entry of row) {
        // CACHE flat decorations repeat across the platform. Each model and
        // orientation needs one renderer, translated only during a row break.
        const { id, localX: x, type, rotation } = entry.location;
        const key = [id, type, rotation].join("-");
        if (!templates.has(key)) {
          templates.set(key, { x, y, renderer: await make([entry], "wardens-tile-" + key) });
        }
        const template = templates.get(key);
        const modelMatrix = identity();
        modelMatrix[12] = x - template.x;
        modelMatrix[13] = y - template.y;
        intact.tiles.set(
          x,
          template.renderer.cachedLocMeshes.map((cmd) => ({ ...cmd, modelMatrix })),
        );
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
      for (const { renderer } of templates.values()) renderer.dispose();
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
  const { room, ruins, rows } = scene.platform;
  ruins.renderLocs(queue);
  room.renderLocs(queue);
  for (let y = 37; y <= s.edge; y++) if (y !== s.fall?.y) rows[y - 37].renderLocs(queue);
  const z = -scene.terrainHeights[32][37] / 128; // CACHE height units
  if (s.fall?.y === s.edge) {
    // OBS 2228 carries away each removed tile. Never also draw the slab.
    for (const [x, commands] of rows[s.edge - 37].tiles) {
      if (s.fall.at[x] > s.tick) queue.commands.push(...commands);
    }
  }
  const wave = waves(scene, s, z, time);
  if (wave) queue.commands.push(wave);
}
