// WIKI Sarachnis/Strategies, off task. Choose single-hit crush weapons from
// the tables. Skip travel items and replace divine boosts with drinkable
// super combat potions. CACHE item IDs. Inferred food quantities for a full bag.
const supplies = {
  equippedAmmo: { id: 22947 },
  quiverAmmo: null,
  runePouch: null,
  blowpipe: null,
  selectedSpell: null,
  spellbook: "standard",
};
export const loadouts = {
  cudgel: {
    name: "Cudgel and dragon boots",
    equipment: {
      head: 10828,
      amulet: 6585,
      cape: 6570,
      body: 4736,
      legs: 4738,
      weapon: 23528,
      shield: 12954,
      hands: 7462,
      boots: 11840,
      ring: 11773,
    },
    inventory: [5698, 12695, 12695, ...Array(5).fill(3024), ...Array(20).fill(3144)],
    supplies,
  },
  mace: {
    name: "Inquisitor's mace and aranea boots",
    equipment: {
      head: 26382,
      amulet: 29801,
      cape: 21295,
      body: 27238,
      legs: 27241,
      weapon: 24417,
      shield: 22322,
      hands: 22981,
      boots: 29806,
      ring: 28307,
    },
    inventory: [13652, 12695, 12695, ...Array(6).fill(3024), ...Array(19).fill(385)],
    supplies,
  },
};
