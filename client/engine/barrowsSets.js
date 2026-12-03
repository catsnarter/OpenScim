// The Barrows brothers' set effects that change what the player's attack does.
//
// Dharok the Wretched's equipment, Wretched Strength (WIKI: Dharok the Wretched's equipment): "The full set,
// including Dharok's greataxe, must be equipped", and with it "the following damage modifier is applied to a
// player's hit after the damage roll": 1 + (maximum Hitpoints - current Hitpoints) / 100 x maximum Hitpoints / 100.
// "At 99 hitpoints ... reduced to 1, the set effect will deal close to double damage (97.02% higher)."
// - After the roll, so it goes with the attack's damage multiplier (launch.js), which the hit takes rounded down,
//   not into the max hit's stages. The wiki's DPS calculator scales the same way: damage x (10000 + (maximum -
//   current) x maximum) / 10000, rounded down.
// - On melee attacks only (the calculator's condition; the set's weapon has no other).
// - inferred: Hitpoints boosted over the level do not lower the damage; the modifier is at least 1.
// - Each piece counts whole or degraded (100, 75, 50, 25); a broken one (0) cannot be worn in the game.

// CACHE (item ids): the piece as bought, then its degraded states 100, 75, 50 and 25.
const dharokSet = {
  head: new Set([4716, 4880, 4881, 4882, 4883]),
  weapon: new Set([4718, 4886, 4887, 4888, 4889]),
  body: new Set([4720, 4892, 4893, 4894, 4895]),
  legs: new Set([4722, 4898, 4899, 4900, 4901]),
};

function wearsSet(equipment, set) {
  return Object.entries(set).every(([slot, ids]) => equipment?.[slot] !== undefined && ids.has(equipment[slot]));
}

export const wearsDharokSet = (equipment) => wearsSet(equipment, dharokSet);

/**
 * What Wretched Strength multiplies a melee hit of the player by, after its roll: 1 without the set.
 * The sum a floating-point product could land just under (1.15 x 20) is nudged over; the terms are whole
 * ten-thousandths, so nothing else moves.
 */
export function getDharokDamageMultiplier(player, formulaStyle) {
  if (!formulaStyle?.startsWith("melee_") || !wearsDharokSet(player.equipment)) return 1;
  const maximum = player.stats.hitpoints.max;
  const current = player.vitals?.hp ?? player.stats.hitpoints.current;
  const lost = Math.max(0, maximum - current);
  return lost === 0 ? 1 : (10000 + lost * maximum) / 10000 + 1e-9;
}
