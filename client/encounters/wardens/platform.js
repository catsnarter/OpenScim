import { rowWidth, supported } from "./floor.js";
// Custom geometry supplements the cache models. Distances and colors inferred.
const identity = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

// Per-scene high-water buffers. Commands own their changing positions and
// colours because a replay seek may build again before a queue is consumed.
// The upward normals never change, so every mesh can share a prefix.
const buffers = new WeakMap();
export function geometry(scene, id) {
  if (!buffers.has(scene)) buffers.set(scene, { palette: new Map(), normals: new Float32Array(0) });
  const pool = buffers.get(scene);
  const { palette } = pool;
  let points = pool.points,
    shades = pool.shades,
    used = 0;

  function reserve(count) {
    if (shades && used + count <= shades.length) return;
    const size = Math.max(256, used + count, used * 2);
    pool.points = new Float32Array(size * 3);
    pool.shades = new Float32Array(size);
    if (used) {
      pool.points.set(points.subarray(0, used * 3));
      pool.shades.set(shades.subarray(0, used));
    }
    points = pool.points;
    shades = pool.shades;
    if (pool.normals.length < size * 3) {
      pool.normals = new Float32Array(size * 3);
      for (let i = 2; i < pool.normals.length; i += 3) pool.normals[i] = 1;
    }
  }
  function vertex(p, shade) {
    points[used * 3] = p[0];
    points[used * 3 + 1] = p[1];
    points[used * 3 + 2] = p[2];
    shades[used++] = shade;
  }
  function quad(a, b, c, d, color) {
    reserve(d ? 6 : 3);
    if (!palette.has(color)) palette.set(color, scene.YH(color));
    const shade = palette.get(color);
    vertex(a, shade);
    vertex(b, shade);
    vertex(c, shade);
    if (d) {
      vertex(a, shade);
      vertex(c, shade);
      vertex(d, shade);
    }
  }
  // Translate the already shaded faces of one drone to the rest of its volley.
  function repeat(from, centers) {
    const end = used;
    reserve((centers.length - 1) * (end - from));
    for (let i = 1; i < centers.length; i++) {
      const dx = centers[i][0] - centers[0][0],
        dy = centers[i][1] - centers[0][1];
      for (let j = from; j < end; j++) {
        points[used * 3] = points[j * 3] + dx;
        points[used * 3 + 1] = points[j * 3 + 1] + dy;
        points[used * 3 + 2] = points[j * 3 + 2];
        shades[used++] = shades[j];
      }
    }
  }
  function mesh(animated = false) {
    return {
      kind: "mesh3d",
      meshId: "wardens-" + id,
      materialId: "tile-outline",
      cullFace: "none",
      depth: "readwrite",
      blend: "normal",
      zIndex: 0,
      modelMatrix: identity(),
      positions: points.slice(0, used * 3),
      normals: pool.normals.subarray(0, used * 3),
      perVertexHslColors: shades.slice(0, used),
      animated,
    };
  }
  return {
    quad,
    triangle: (a, b, c, color) => quad(a, b, c, null, color),
    repeat,
    mesh,
    get size() {
      return used;
    },
    get empty() {
      return used === 0;
    },
  };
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
    for (const [x, y] of h.tiles) {
      if (!supported([x, y], s)) continue;
      // Inferred sweep within each damage tick. Roll out from the centre
      // through radius four, then from radius five to the outer edge.
      const dx = x - 32,
        dy = y - 41;
      const r = Math.max(Math.abs(dx), Math.abs(dy));
      const age = time - h.due + (r <= 4 ? (4 - r) / 5 : (10 - r) / 6);
      if (age < -0.35 || age >= 0.45) continue;
      const pulse = Math.sin((Math.PI * (age + 0.35)) / 0.8);
      const peak = z + 0.04 + pulse * 0.42;
      visible = true;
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

// Inferred contact flash beneath the CACHE bolt. It starts only on
// impact and decays inside one tick. No extra warning or tile outline.
function lightning(scene, s, z, time) {
  const { quad, mesh } = geometry(scene, "impact");
  let visible = false;
  for (const hit of s.strikes) {
    if (hit.source !== "Red lightning") continue;
    const age = Math.max(0, time - hit.due);
    if (age >= 0.85) continue;
    for (const [x, y] of hit.tiles) {
      if (!supported([x, y], s)) continue;
      visible = true;
      const r = 0.12 + 0.35 * age;
      const tint = age < 0.2 ? "#ffd8b0" : age < 0.5 ? "#ed5747" : "#7e292f";
      for (let i = 0; i < 5; i++) {
        const angle = x * 3 + y + (i * Math.PI * 2) / 5,
          dx = Math.cos(angle),
          dy = Math.sin(angle);
        const point = (along, across, h) => [
          x + 0.5 + along * dx - across * dy,
          y + 0.5 + along * dy + across * dx,
          z + 0.07 + h,
        ];
        const width = 0.04 * (1 - age);
        const height = age * (0.85 - age) * (i % 2 ? 1.8 : 0.9);
        // Inferred fork at contact. Keep every branch inside the hit
        // tile and let it fade out before the rising sparks disappear.
        if (age < 0.45) {
          const reach = 0.22 + age * 0.5;
          const bend = (i % 2 ? -1 : 1) * 0.06;
          const a = point(reach * 0.54, bend, 0.012);
          const b = point(reach * 0.54, bend + width, 0.012);
          quad(point(0, -width, 0), point(0, width, 0), b, a, tint);
          quad(a, b, point(reach, width, 0), point(reach, width / 2, 0), tint);
        }
        quad(
          point(r * age, 0, height),
          point(r * 0.9, width, height + width),
          point(r, 0, height + 2 * width),
          point(r * 0.9, -width, height + width),
          tint,
        );
      }
    }
  }
  return visible ? mesh(true) : null;
}

// CACHE animated scenery extends across the entire map square. Bound each
// model across all its animation frames, including the transparent parts.
// Local models share vertex buffers and vary by rotation and translation.
function sceneryBounds(renderer) {
  const sizes = new WeakMap(),
    bounds = new Map();
  for (const frames of renderer.animatedLocFrameMeshes.values()) {
    let radius = 0;
    for (const frame of frames)
      for (const cmd of frame) {
        const { positions, modelMatrix: m } = cmd;
        if (!positions || !m) continue;
        let size = sizes.get(positions);
        if (size === undefined) {
          let squared = 0;
          for (let i = 0; i < positions.length; i += 3)
            squared = Math.max(squared, positions[i] ** 2 + positions[i + 1] ** 2 + positions[i + 2] ** 2);
          size = Math.sqrt(squared);
          sizes.set(positions, size);
        }
        radius = Math.max(radius, size * Math.hypot(m[0], m[1], m[2]));
      }
    for (const frame of frames) for (const cmd of frame) if (radius) bounds.set(cmd, radius);
  }
  return bounds;
}

// Extract the six clip planes from projection * view. A rock is hidden
// only when its entire bounding sphere lies outside one of the planes.
function viewPlanes(camera) {
  const p = camera?.getProjectionMatrix?.(),
    v = camera?.getViewMatrix?.();
  if (!p || !v) return null;
  const planes = [];
  for (let axis = 0; axis < 3; axis++)
    for (const sign of [-1, 1]) {
      const a = p[3] + sign * p[axis],
        b = p[7] + sign * p[axis + 4],
        c = p[11] + sign * p[axis + 8],
        d = p[15] + sign * p[axis + 12];
      const row = (i) => a * v[i] + b * v[i + 1] + c * v[i + 2] + d * v[i + 3];
      const x = row(0),
        y = row(4),
        z = row(8),
        length = Math.hypot(x, y, z);
      if (length) planes.push([x / length, y / length, z / length, row(12) / length]);
    }
  return planes;
}

function drawRoom(room, queue, planes) {
  const commands = queue.commands,
    start = commands.length;
  room.renderLocs(queue);
  clipScenery(commands, start, room.boundsByCommand, planes);
}

// The temple's upper gallery adds animated scenery well beyond the
// camera. Keep static geometry (including both floors) intact.
export function clipTemple(scene, queue, camera) {
  const planes = viewPlanes(camera);
  if (!planes) return;
  const renderer = scene.locRenderer;
  if (scene.templeMeshes !== renderer.cachedLocMeshes) {
    scene.templeMeshes = renderer.cachedLocMeshes;
    scene.templeBounds = sceneryBounds(renderer);
  }
  clipScenery(queue.commands, 0, scene.templeBounds, planes);
}

function clipScenery(commands, start, bounds, planes) {
  if (!planes || !bounds?.size) return;
  let write = start;
  outer: for (let i = start; i < commands.length; i++) {
    const cmd = commands[i],
      r = bounds.get(cmd);
    if (r) {
      const m = cmd.modelMatrix;
      for (const plane of planes) {
        if (plane[0] * m[12] + plane[1] * m[13] + plane[2] * m[14] + plane[3] < -r) continue outer;
      }
    }
    commands[write++] = cmd;
  }
  commands.length = write;
}

// CACHE 15696 has scenery on three planes. Only the 147 decorations on
// plane 1 form the playable platform. Plane 2 is the collapsed floor.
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
      // Each renderer starts with the same source ID. The GPU cache keys
      // on the source, so otherwise every row evicts the previous one
      // and forces a rebuild on every frame. Parts share the same source.
      command.meshSource.id = id;
      command.meshId = id + (i ? "-" + i : "");
    }
    renderer.boundsByCommand = sceneryBounds(renderer);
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
  // CACHE plane 2 holds the collapsed floor ("Void", 45720..45738): two
  // template rows for each floor row from the north, one for a tile as it
  // falls and one once the tile south of it has gone too. OBS 14 raids
  // place them tile for tile on the fall tick.
  const voidLocs = map.locations.filter((l) => l.level === 2 && l.id >= 45720 && l.id <= 45745);
  const minX = Math.min(...voidLocs.map((l) => l.localX));
  const templateRows = [...new Set(voidLocs.map((l) => l.localY))].sort((a, b) => b - a);
  const voids = new Map(),
    voidTemplates = new Map();
  for (const location of voidLocs) {
    const index = templateRows.indexOf(location.localY);
    const x = location.localX - minX + 32 - Math.floor(rowWidth(45) / 2),
      y = 45 - Math.floor(index / 2);
    const key = [location.id, location.type, location.rotation].join("-");
    if (!voidTemplates.has(key)) {
      const entry = {
        location: { ...location, level: 1, localX: x, localY: y },
        locType: loader.loadLocType(location.id),
        terrainHeightPlanes,
        mapSquareOffset: { x: 0, y: 0 },
        terrainContextOrigin: { x: 0, y: 0 },
      };
      if (entry.locType) voidTemplates.set(key, { x, y, renderer: await make([entry], "wardens-void-" + key) });
    }
    const template = voidTemplates.get(key);
    if (!template) continue;
    const modelMatrix = identity();
    modelMatrix[12] = x - template.x;
    modelMatrix[13] = y - template.y;
    voids.set([x, y, index % 2].join(), template.renderer.cachedLocMeshes.map((cmd) => ({ ...cmd, modelMatrix })));
  }
  return {
    room,
    ruins,
    rows,
    voids,
    dispose() {
      room.dispose();
      ruins.dispose();
      for (const { renderer } of templates.values()) renderer.dispose();
      for (const { renderer } of voidTemplates.values()) renderer.dispose();
      for (const row of rows) row.dispose();
    },
  };
}

export function drawPlatform(scene, queue, s, time, camera) {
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
  // CACHE 2250. The transparent part of Ba-Ba's rock projects a long
  // vertical streak across the pit. Retain the falling model and warning.
  let kept = 0;
  for (const c of queue.commands) {
    if (scene.tombFrames.has(c)) continue;
    if (c.meshId?.startsWith("spotanim-2250-frame-") && c.meshId.endsWith("-transparent")) continue;
    queue.commands[kept++] = c;
  }
  queue.commands.length = kept;
  const { room, ruins, rows, voids } = scene.platform;
  const planes = viewPlanes(camera);
  drawRoom(ruins, queue, planes);
  drawRoom(room, queue, planes);
  for (let y = 37; y <= s.edge; y++) if (y !== s.fall?.y) rows[y - 37].renderLocs(queue);
  const z = -scene.terrainHeights[32][37] / 128; // CACHE height units
  if (s.fall?.y === s.edge) {
    // OBS 2228 carries away each removed tile. Never also draw the slab.
    for (const [x, commands] of rows[s.edge - 37].tiles) {
      if (s.fall.at[x] > s.tick) queue.commands.push(...commands);
    }
  }
  // CACHE void tiles where the floor has gone. A tile uses its second form
  // once the tile south of it has fallen as well.
  const lost = (x, y) => y >= 38 && y <= 45 && Math.abs(x - 32) < rowWidth(y) / 2 && !supported([x, y], s);
  for (let y = Math.max(38, s.edge); y <= 45; y++) {
    const half = Math.floor(rowWidth(y) / 2);
    for (let x = 32 - half; x <= 32 + half; x++)
      if (lost(x, y)) queue.commands.push(...(voids.get([x, y, lost(x, y - 1) ? 1 : 0].join()) ?? []));
  }
  if (s.phase === "enrage" && s.strikes.length) {
    const flash = lightning(scene, s, z, time);
    if (flash) queue.commands.push(flash);
  }
  const wave = waves(scene, s, z, time);
  if (wave) queue.commands.push(wave);
}
