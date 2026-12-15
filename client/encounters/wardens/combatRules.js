// Numerical combat rules only. Times are simulation ticks, never wall time.
// WIKI: https://oldschool.runescape.wiki/w/Tombs_of_Amascut/Strategies
// WIKI: https://oldschool.runescape.wiki/w/Core

// Evaluate the health band once when the core becomes targetable. A hit
// crossing a boundary affects the next exposure, not the current deadline.
export function exposeCore({ hp, maxHp }, tick) {
  if (!(maxHp > 0 && hp > 0 && hp <= maxHp)) throw new RangeError("Invalid core health");
  // WIKI: inclusive lower bounds of 80% and 60%. Compare before rounding.
  const duration = hp * 100 >= maxHp * 80 ? 21 : hp * 100 >= maxHp * 60 ? 29 : 37;
  // Inferred: opening tick included, closing tick excluded. Spawn and
  // despawn animations alone do not establish the hittable interval.
  return { opensAt: tick, closesAt: tick + duration };
}

export function coreIsExposed(window, tick) {
  return !!window && window.opensAt <= tick && tick < window.closesAt;
}

// One hit per call, including each hit of a multi-hit special. The caller
// supplies the per-hit maximum after weapon and special attack modifiers.
// Return actual HP loss so overkill cannot inflate damage totals.
export function coreDamage(window, tick, hp, { attackKind, maxHit, damage }) {
  if (!coreIsExposed(window, tick) || hp <= 0) return 0;
  // WIKI: melee deals its maximum. Each point transfers five HP.
  const hit = attackKind.startsWith("melee") ? maxHit : damage;
  if (!Number.isSafeInteger(hit) || hit < 0) throw new RangeError("Invalid core hit");
  return Math.min(hp, hit * 5);
}

// WIKI: siphon waves at 80%, 60%, 40% and 20%. OBS: four separate
// spawn groups in Outside replays cWzt-Ete93nYAkePYl1PvA,
// YHu-m-uO7KTxa6SzUn-2Rw and D_NXF4SgHCWCqT0aI_-2DQ.
const thresholds = [80, 60, 40, 20];

// completed counts resolved waves in this phase. Recheck after resolving
// each one so a large hit can't skip a wave or start two simultaneously.
export function nextSiphonThreshold({ hp, maxHp }, completed) {
  const threshold = thresholds[completed];
  return hp > 0 && threshold !== undefined && hp * 100 <= maxHp * threshold ? threshold : null;
}
