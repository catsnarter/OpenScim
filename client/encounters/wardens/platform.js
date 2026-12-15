// Original geometry in local tile units. Inferred platform dimensions match
// floor.js. Keep the terrain heights for picking and actor placement.
const identity = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const colors = ["#423554", "#453958", "#493c5d", "#4c405e", "#403550"];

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
  function rect(x, y, w, h, z, color) {
    quad([x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z], color);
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
  return { rect, quad, diamond, mesh };
}

function lightning(scene, s, z) {
  const { quad, diamond, mesh } = geometry(scene, "lightning");
  let visible = false;
  for (const hit of [...s.warnings, ...s.strikes]) {
    if (hit.source !== "Red lightning") continue;
    const left = hit.due - s.tick;
    for (const [x, y] of hit.tiles) {
      if (y < s.edge) continue;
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

function platformRow(scene, y, z) {
  const { rect, diamond, quad, mesh } = geometry(scene, "row-" + y);
  const trim = "#c49150";
  const north = y >= 40;
  rect(22, y, 21, 1, z - 0.025, "#211930");
  for (let x = 22; x <= 42; x++) {
    const border = x === 22 || x === 42 || y === 45 || y === 40;
    const stone = colors[(x * 13 + y * 7 + x * y * 3) % colors.length];
    rect(x + 0.012, y + 0.012, 0.976, 0.976, z, border ? "#60445a" : north ? "#332940" : stone);
    rect(x + 0.025, y + 0.94, 0.95, 0.028, z + 0.002, "#796681");
    if (border) {
      diamond(x + 0.5, y + 0.5, 0.28, z + 0.003, trim);
      diamond(x + 0.5, y + 0.5, 0.2, z + 0.005, "#32223c");
      diamond(x + 0.5, y + 0.5, 0.08, z + 0.007, "#efa953");
    }
    // Dark fractured sides become visible as each row falls away.
    const bottom = z - 0.55 - ((x * 7 + y * 11) % 9) / 15;
    quad([x, y, z], [x + 1, y, z], [x + 1, y, bottom], [x, y, bottom - 0.16], "#2b1c36");
    for (const a of [x, x + 1]) {
      if (a === 22 || a === 43) quad([a, y, z], [a, y + 1, z], [a, y + 1, bottom], [a, y, bottom], "#21192e");
    }
  }
  for (const x of [22.03, 22.94, 42.03, 42.94]) rect(x, y, 0.03, 1, z + 0.004, trim);
  if (y === 40 || y === 45) rect(22, y + 0.04, 21, 0.045, z + 0.005, trim);
  if (!north) {
    for (const x of [32.03, 32.94]) rect(x, y, 0.03, 1, z + 0.004, "#a17970");
    if (y % 3 === 0) diamond(32.5, y + 0.5, 0.12, z + 0.004, "#cda370");
  }
  return mesh();
}

function sky(scene, z) {
  const { rect, diamond, mesh } = geometry(scene, "void");
  rect(-64, -64, 192, 192, z - 7, "#100c20");
  // Fixed low-discrepancy distribution, independent of simulation RNG.
  for (let i = 1; i <= 1800; i++) {
    const x = 64 * ((i * 0.754877666) % 1),
      y = 64 * ((i * 0.569840291) % 1);
    diamond(x, y, i % 17 === 0 ? 0.07 : 0.031, z - 6.95, i % 11 === 0 ? "#ead2a8" : "#836994");
  }
  return mesh();
}

export function drawPlatform(scene, queue, s, time) {
  if (!scene.terrainHeights || !scene.cachedTerrainMeshes?.length) return;
  const hidden = new Set([...scene.cachedTerrainMeshes, ...scene.locRenderer.cachedLocMeshes]);
  // CACHE animated troughs are submitted separately from the static tomb.
  if (!scene.tombFrames) {
    scene.tombFrames = new Set();
    for (const frames of scene.locRenderer.animatedLocFrameMeshes.values())
      for (const frame of frames) for (const command of frame) scene.tombFrames.add(command);
  }
  if (!queue.commands.some((c) => scene.cachedTerrainMeshes.includes(c))) return;
  // Only replace the tomb's scenery in this frame. The shared scene's
  // cached meshes remain available when seeking back through restoration.
  queue.commands = queue.commands.filter((c) => !hidden.has(c) && !scene.tombFrames.has(c));
  const z = -scene.terrainHeights[32][36] / 128; // CACHE height units
  if (!scene.platform) {
    scene.platform = {
      sky: sky(scene, z),
      rows: Array.from({ length: 23 }, (_, i) => platformRow(scene, i + 23, z)),
    };
  }
  queue.commands.unshift(scene.platform.sky, ...scene.platform.rows.slice(s.edge - 23));
  if (s.phase === "enrage") {
    if (scene.flashTick !== s.tick || scene.flashEdge !== s.edge) {
      scene.flashTick = s.tick;
      scene.flashEdge = s.edge;
      scene.flash = lightning(scene, s, z);
    }
    if (scene.flash) queue.commands.push(scene.flash);
  }
  const age = time - s.fellAt;
  if (s.edge > 23 && age >= 0 && age < 2) {
    const modelMatrix = identity();
    modelMatrix[14] = -1.6 * age * age;
    queue.commands.push({ ...scene.platform.rows[s.edge - 24], modelMatrix });
  }
}
