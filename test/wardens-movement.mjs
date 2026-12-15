import { attack } from "../tools/determinism/scenarios/common.mjs";

export function dodge(api, s) {
  const p = api.player();
  const unsafe = new Set(
    s.warnings
      .filter((h) => h.due <= s.tick + 2)
      .flatMap((h) => h.tiles.map(String)),
  );
  const [x, y] = p.position;
  if (
    !unsafe.has(String(p.position)) &&
    y <= 41 &&
    y >= 37 &&
    Math.abs(x - 32) <= 1
  )
    return false;
  const allowed = api.engine.encounter.getArenaConfig().walkableTiles;
  const options = [];
  for (let a = 31; a <= 33; a++)
    for (let b = 38; b <= 41; b++) {
      const tile = [a, b];
      if (allowed.has(String(tile)) && !unsafe.has(String(tile)))
        options.push(tile);
    }
  if (!options.length) return false;
  const distance = ([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - y));
  options.sort(
    (a, b) =>
      distance(a) - distance(b) || Math.abs(a[0] - 32) - Math.abs(b[0] - 32),
  );
  attack(api, null);
  api.moveTo(...options[0]);
  return true;
}
