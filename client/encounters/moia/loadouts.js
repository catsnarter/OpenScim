// Moia's setups (the descriptor's `loadouts`, encounters/registry.js).
//
// - max: the wiki's (WIKI: The_Fractured_Archive/Strategies, read 2026-11-29). Its
//   Moia table, most effective first: the Obligator and the Scythe of Vitur "only once
//   enraged", the Twisted bow, the Toxic blowpipe, the Ascension crossbows. So the
//   Twisted bow is worn, and the Obligator waits in the inventory for the enrage; the
//   other slots are the first column of the raid's Ranged and Melee tables. The page
//   names the Venator bow against the binders (its ricochet), the Tonalztics of Ralos
//   for her Defence (two specials to its floor), and Sanfew serums against the cough
//   (they mitigate the poison and the prayer drain both).
// - recorded: what the recorder wore and carried into her room (OBS (REC):
//   outside.wiki/sendtherapy/fight/ajJJnsqeCxpOj-7OS8o8zQ, tick 537 to 544): the
//   Venator bow worn after the opening Tonalztics special, the Oathplate and the
//   Obligator for the enrage.
// - budget: the table's third ranged tier, the Toxic blowpipe, and the Abyssal
//   bludgeon (the Melee table's third tier) for the enrage.
//
// What differs from the guide and the recording, and why:
// - The quiver is the plain Dizana's quiver, not the recording's "(l)"; the treads the
//   (max) ones: the same stats in the client.
// - The recorder was on the Lunar spellbook (Cure Me, its runes in the inventory);
//   here the standard book, and Sanfew serums in its stead.
// - The Book of the Dead's thrall is the recording's; here it is carried, unused.
const superRestore = 3024;
const brew = 6685; // Saradomin brew(4)
const sanfew = 10925; // Sanfew serum(4): WIKI, against the cough
const anglerfish = 13441;

const meleeSwitch = [
  34715, // Obligator: WIKI, the first weapon, once she is enraged
  28256, // Sanguine torva platebody
  28258, // Sanguine torva platelegs
  29804, // Amulet of rancour (s)
  21295, // Infernal cape
  28307, // Ultor ring
];

export const moiaLoadouts = {
  max: {
    name: "Max (Twisted bow, Obligator)",
    equipment: {
      head: 27235, // Masori mask (f)
      cape: 28951, // Dizana's quiver
      amulet: 33639, // Necklace of rupture
      weapon: 20997, // Twisted bow: WIKI, the first weapon before the enrage
      body: 27238, // Masori body (f)
      legs: 27241, // Masori chaps (f)
      hands: 26235, // Zaryte vambraces
      boots: 31097, // Avernic treads (max)
      ring: 28310, // Venator ring
    },
    inventory: [
      ...meleeSwitch,
      27610, // Venator bow: WIKI, against the binders
      28922, // Tonalztics of Ralos: WIKI, her Defence to its floor
      23733, // Divine ranging potion(4)
      23685, // Divine super combat potion(4)
      sanfew, sanfew,
      superRestore, superRestore, superRestore,
      brew, brew, brew,
      ...Array(9).fill(anglerfish),
      27281, // Divine rune pouch
    ],
    supplies: {
      equippedAmmo: { id: 33595 }, // Seeking dragon arrow: WIKI, the first ammunition
      runePouch: { kind: "divine", slots: [null, null, null, null] },
      selectedSpell: null,
      spellbook: "standard",
    },
  },
  recorded: {
    name: "Recorded (Venator bow, Obligator)",
    equipment: {
      head: 27226, // Masori mask
      cape: 28951, // Dizana's quiver (the recording's (l) one)
      amulet: 33639, // Necklace of rupture
      weapon: 27610, // Venator bow
      body: 27229, // Masori body
      legs: 27232, // Masori chaps
      hands: 7462, // Barrows gloves
      boots: 31097, // Avernic treads (max) (the recording's (pr)(et) ones)
      ring: 25975, // Lightbearer
    },
    inventory: [
      34715, // Obligator
      30753, // Oathplate chest
      26770, // Berserker ring (i)
      28922, // Tonalztics of Ralos
      30750, // Oathplate helm
      6570, // Fire cape
      29801, // Amulet of rancour
      29591, // Scorching bow
      25818, // Book of the Dead
      28688, // Blazing blowpipe
      3028, // Super restore(2)
      21015, // Dinh's bulwark
      anglerfish, anglerfish,
      superRestore, superRestore,
      31650, 31650, // Armadyl brew(4)
      superRestore, superRestore,
      31650,
      2444, // Ranging potion(4)
      sanfew, // in the place of the Lunar spellbook's Cure Me (above)
      23685, // Divine super combat potion(4)
      12695, // Super combat potion(4)
      sanfew,
      27281, // Divine rune pouch (the recording's (l) one)
    ],
    supplies: {
      equippedAmmo: { id: 33595 }, // Seeking dragon arrow
      runePouch: { kind: "divine", slots: [null, null, null, null] },
      selectedSpell: null,
      spellbook: "standard",
    },
  },
  budget: {
    name: "Budget (Toxic blowpipe, Abyssal bludgeon)",
    equipment: {
      head: 12931, // Serpentine helm: WIKI, it mitigates the cough's ramping poison
      cape: 22109, // Ava's assembler
      amulet: 19547, // Necklace of anguish
      weapon: 12926, // Toxic blowpipe: WIKI, the third tier
      body: 11828, // Armadyl chestplate
      legs: 11830, // Armadyl chainskirt
      hands: 7462, // Barrows gloves
      boots: 31097, // Avernic treads (max)
      ring: 28310, // Venator ring
    },
    inventory: [
      13263, // Abyssal bludgeon: WIKI, the Melee table's third tier, once she is enraged
      2444, // Ranging potion(4)
      12695, // Super combat potion(4)
      sanfew, sanfew,
      superRestore, superRestore, superRestore,
      brew, brew, brew, brew,
      ...Array(15).fill(anglerfish),
      12791, // Rune pouch
    ],
    supplies: {
      blowpipe: { id: 11230 }, // Dragon darts
      runePouch: { kind: "standard", slots: [null, null, null] },
      selectedSpell: null,
      spellbook: "standard",
    },
  },
};
