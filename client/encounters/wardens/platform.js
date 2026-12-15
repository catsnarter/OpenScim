import { rowWidth, supported } from "./floor.js";
// Only the unrecorded shockwave uses custom attack geometry.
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
  return { quad, mesh };
}

// Inferred: keep the front tied to the same tiles and ticks used by
// damage. The lit crest runs along the ring instead of rising at every
// tile centre. Adjacent sections meet at their diagonal corners.
function waves(scene, s, z, time) {
  if (!s.waveEnd && !s.strikes.some((h) => h.source === "Siphon shockwave")) return;
  const { quad, mesh } = geometry(scene, "waves");
  let visible = false;
  for (const h of [...s.warnings, ...s.strikes]) {
    if (h.source !== "Siphon shockwave") continue;
    const age = time - h.due;
    if (age < -0.65 || age >= 0.85) continue;
    const pulse = Math.sin((Math.PI * (age + 0.65)) / 1.5);
    const peak = z + 0.04 + pulse * 0.42;
    for (const [x, y] of h.tiles) {
      if (!supported([x, y], s)) continue;
      visible = true;
      // Same centre as the inferred shockwave collision rings.
      const dx = x - 32,
        dy = y - 41;
      const r = Math.max(Math.abs(dx), Math.abs(dy));
      for (const [axis, sign] of [
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
      ]) {
        if ((axis ? dy : dx) * sign !== r) continue;
        const cross = axis ? dx : dy;
        const at = (d, side, level) => {
          const along = sign * d;
          const across = cross === side * r ? side * d : side * 0.5;
          return [x + 0.5 + (axis ? across : along), y + 0.5 + (axis ? along : across), level];
        };
        const crest = age * 0.36;
        const a = at(crest, -1, peak),
          b = at(crest, 1, peak);
        const c = at(crest + 0.08, 1, peak - 0.03),
          d = at(crest + 0.08, -1, peak - 0.03);
        quad(at(-0.5, -1, z + 0.025), at(-0.5, 1, z + 0.025), b, a, "#902446");
        quad(a, b, c, d, "#ffd1b3");
        quad(d, c, at(0.5, 1, z + 0.025), at(0.5, -1, z + 0.025), "#f44357");
      }
    }
  }
  return visible ? mesh(true) : null;
}

// Inferred mask for the lower-plane scenery visible through the pit.
// Draw only the missing rows so it cannot cover any surviving tile.
function pit(scene, edge) {
  const z = -scene.terrainHeights[32][37] / 128 + 0.038; // CACHE units, inferred clearance
  const { quad, mesh } = geometry(scene, "pit-" + edge);
  const colors = ["#06050b", "#05050a", "#050409", "#040409", "#040408", "#040308", "#030307", "#030306"];
  for (let y = edge + 1; y <= 45; y++) {
    const lo = 32 - Math.floor(rowWidth(y) / 2),
      hi = lo + rowWidth(y);
    quad([lo, y, z], [hi, y, z], [hi, y + 1, z], [lo, y + 1, z], colors[y - 38]);
  }
  return mesh();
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
    pits: rows.slice(0, -1).map((_, i) => pit(scene, 37 + i)),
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
  if (!queue.commands.some((c) => scene.cachedTerrainMeshes.includes(c))) return;
  // The temple contains many static meshes. Index them once per load.
  if (scene.tombTerrain !== scene.cachedTerrainMeshes || scene.tombLocs !== scene.locRenderer.cachedLocMeshes) {
    scene.tombTerrain = scene.cachedTerrainMeshes;
    scene.tombLocs = scene.locRenderer.cachedLocMeshes;
    scene.tombFrames = new Set([...scene.tombTerrain, ...scene.tombLocs]);
    for (const frames of scene.locRenderer.animatedLocFrameMeshes.values())
      for (const frame of frames) for (const command of frame) scene.tombFrames.add(command);
  }
  queue.commands = queue.commands.filter((c) => !scene.tombFrames.has(c));
  const { room, ruins, rows, pits } = scene.platform;
  ruins.renderLocs(queue);
  if (s.edge < 45) queue.commands.push(pits[s.edge - 37]);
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
