// CACHE region 15184 floor 0. Inferred playable rectangle inside the tomb.
// Reuse coordinates for the void so the engine needn't switch scenes mid-run.
export const center = [32, 34];
export const floor = [];
for (let y = 23; y <= 45; y++) for (let x = 22; x <= 42; x++) floor.push([x, y]);
export const key = ([x, y]) => x + 64 * y; // CACHE local stride
export const distance = ([x, y], [a, b]) => Math.max(Math.abs(x - a), Math.abs(y - b));

export function trough(side) {
  const sign = side === "east" ? 1 : -1;
  // WIKI two troughs. Inferred lanes either side of each feed.
  return floor.filter(([x, y]) => (x - 32) * sign >= 2 && (x - 32) * sign <= 6 && Math.abs(y - 34) <= 1);
}
export function drones(side) {
  // Inferred interleaved pyramids. WIKI edges by the stairs stay clear.
  return floor.filter(
    ([x, y]) => y > 23 && y < 45 && (Math.floor(x / 2) + Math.floor(y / 2)) % 2 === (side === "east" ? 1 : 0),
  );
}
export function circle(tile, radius) {
  return floor.filter((p) => distance(tile, p) <= radius);
}
export function beams(type, step, origin) {
  // WIKI axes converge, four arms rotate, skull's cardinal neighbours are safe.
  // Inferred discrete sectors, spacing and rotation step.
  if (type === "skull")
    return circle(origin, 3).filter(
      ([x, y]) =>
        !(distance(origin, [x, y]) <= 2 && (x === origin[0] || y === origin[1]) && distance(origin, [x, y]) > 0),
    );
  return floor.filter(([x, y]) => {
    const dx = x - 32,
      dy = y - 34;
    if (type === "converge") {
      const [along, across] = step < 5 ? [dy, dx] : [dx, dy];
      return Math.abs(along) >= Math.abs(across) && Math.floor(Math.abs(along) / 2) === 5 - (step % 5);
    }
    const angle = (step * Math.PI) / 16;
    return (
      Math.abs(dx * Math.cos(angle) - dy * Math.sin(angle)) < 0.66 ||
      Math.abs(dy * Math.cos(angle) + dx * Math.sin(angle)) < 0.66
    );
  });
}
export const safe = (x, slam) => (slam === "east" ? x < 32 : slam === "west" ? x > 32 : x === 32); // WIKI
// Inferred solo routes, ordered for one-tick melee. WIKI four batches.
export const layouts = [
  [
    [30, 35],
    [32, 35],
    [34, 35],
  ],
  [
    [29, 35],
    [31, 35],
    [33, 35],
    [35, 35],
  ],
  [
    [28, 35],
    [30, 35],
    [32, 35],
    [34, 35],
    [36, 35],
  ],
  [
    [27, 35],
    [29, 35],
    [31, 35],
    [33, 35],
    [35, 35],
    [37, 35],
  ],
];
export function markers(state, flat = false) {
  const result = new Map();
  function paint(tile, color, opacity = 0.65, label) {
    result.set(key(tile), { x: tile[0], y: tile[1], color, opacity, ...(label ? { label } : {}) });
  }
  if (state.phase === "obelisk") {
    for (const side of ["east", "west"]) {
      for (const p of trough(side)) paint(p, side === "east" ? "#FFA634" : "#4FD7FA", 0.36);
      paint([side === "east" ? 36 : 28, 34], "#FFDF8F", 0.75, side === "east" ? "Tumeken" : "Elidinis");
    }
  }
  if (state.phase === "final") {
    for (const x of [31, 32, 33]) paint([x, 36], safe(x, state.slam) ? "#37F597" : "#FB6B42", 0.8);
  }
  if (state.phase === "enrage") {
    if (flat)
      for (const tile of floor)
        if (tile[1] < state.edge) {
          paint(tile, "#1D0D2B", 0.96);
          result.get(key(tile)).fillOpacity = 1;
        }
    if (state.collapseAt !== null && state.collapseAt - state.tick <= 3)
      for (let x = 22; x <= 42; x++) paint([x, state.edge], "#FF9339", 0.95);
  }
  // The most imminent impact owns the tile when attacks overlap.
  for (const warning of [...state.warnings].sort((a, b) => b.due - a.due))
    for (const tile of warning.tiles) {
      if (tile[1] < state.edge) continue;
      const urgent = warning.due - state.tick <= 1;
      const color =
        warning.source === "Red lightning"
          ? "#ff626b"
          : warning.source === "Obelisk windmill"
            ? "#57ceff"
            : warning.source === "Imprisonment"
              ? "#cc95ff"
              : "#ffb229";
      paint(tile, urgent ? "#ff3723" : color, urgent ? 1 : 0.65);
      result.get(key(tile)).fillOpacity = urgent ? 0.44 : 0.16;
    }
  return [...result.values()];
}
