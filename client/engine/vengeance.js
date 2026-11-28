// Vengeance, the Lunar spell (WIKI: Vengeance): cast on the player, it waits for the next hit that deals damage,
// and rebounds 75% of it, rounded down and at least 1, onto the one who dealt it. It can be cast once every 50 ticks.
// The state is two of the player's combat timers (playerState.js): `vengeanceActive` and `vengeanceCooldownTicks`.
// - Which hits: those of an NPC's attack (CombatSystem.applyHit), as the ring of recoil's, and stacked with it
//   (WIKI: "Vengeance's effect does stack with the ring of recoil"). Not poison, venom or disease (WIKI: "will not be
//   activated on poison, venom or disease hits"), which do not come through an attack. The damage an encounter deals
//   on its own (a wave, a fireball) has no attacker to rebound to, and does not use it up.
// - Not here yet: the monsters immune to it (WIKI: "Category:Monsters immune to recoil"), as there is no immunity to
//   recoil here either; the cast's animation, graphic and sound, and its 112 experience.
const cooldownTicks = 50; // WIKI: "cooldown = 50 ticks", "once every 30 seconds"
const reboundShare = 0.75; // WIKI: "rebounds 75% of the damage taken in the next hit"
export const vengeanceOverhead = "Taste vengeance!"; // WIKI: the player says it as the rebound is activated
export const vengeanceOverheadTicks = 5; // inferred: as long as Minimus's lines (ColosseumEncounter.js)

/** The timers with Vengeance cast, or null while it is on cooldown. */
export function activateVengeance(combatTimers) {
  if (combatTimers.vengeanceCooldownTicks > 0) return null;
  return { ...combatTimers, vengeanceActive: true, vengeanceCooldownTicks: cooldownTicks };
}

/** A tick's countdown of the cooldown. */
export function tickVengeanceCooldown(ticks) {
  return ticks > 0 ? ticks - 1 : 0;
}

/** The rebound of a hit of `damage` (WIKI: "rounded down to the nearest integer, but has a minimum of 1"). */
export const vengeanceRebound = (damage) => Math.max(1, Math.floor(damage * reboundShare));
