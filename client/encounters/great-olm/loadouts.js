// The Great Olm's setups (the descriptor's `loadouts`, encounters/registry.js).
//
// - max: the first column of the Chambers of Xeric guide's tables (WIKI: Chambers
//   of Xeric/Strategies, "Recommended equipment", read 30 November 2026): ranged
//   worn for the head, with the melee switch for the left claw and the magic
//   switch for the right. The Twisted bow counts the head's Magic up to 350 in
//   the Chambers (#195). Melee is the Dragon hunter lance: the Olm is a dragon
//   (TABLE), and the guide lists the lance first of the stab weapons.
// - recorded: what the recorder wore and carried into the room (OBS, ids.js):
//   magic worn, melee and ranged switches.
// - budget: a mid-level account's three styles (inferred).
//
// What differs, and why: the raid's own potions (overloads, Xeric's aids,
// revitalisations, prayer enhances) are not in the client: the nearest it has,
// divine super combat and divine ranging, Saradomin brews and super restores.
const anglerfish = 13441;
const brew = 6685; // Saradomin brew(4)
const superRestore = 3024; // Super restore(4)
const divineCombat = 23685; // Divine super combat potion(4)
const divineRanging = 23733; // Divine ranging potion(4)
const stamina = 12625; // Stamina potion(4)
const runePouch = 27281; // Divine rune pouch

export const greatOlmLoadouts = {
  max: {
    name: "Max (Twisted bow)",
    equipment: {
      head: 27235, // Masori mask (f)
      cape: 28951, // Dizana's quiver
      amulet: 19547, // Necklace of anguish
      weapon: 20997, // Twisted bow
      body: 27238, // Masori body (f)
      legs: 27241, // Masori chaps (f)
      hands: 26235, // Zaryte vambraces
      boots: 31097, // Avernic treads (max)
      ring: 28310, // Venator ring
    },
    inventory: [
      22978, 22322, 29801, 21295, // Dragon hunter lance, Avernic defender, Amulet of rancour, Infernal cape: the left claw
      27275, 21018, 21021, 21024, // Tumeken's shadow, Ancestral hat, robe top and robe bottom: the right claw
      12002, 19544, 28313, 21791, // Occult necklace, Tormented bracelet, Magus ring, Imbued Saradomin cape
      divineCombat, divineRanging, stamina, superRestore,
      superRestore, superRestore, brew, brew,
      brew, brew, anglerfish, anglerfish,
      anglerfish, anglerfish, anglerfish, anglerfish,
    ],
    supplies: { equippedAmmo: { id: 11212 }, selectedSpell: null, spellbook: "standard" }, // Dragon arrows
  },
  recorded: {
    name: "Recorded (Trident, lance, Bow of Faerdhinen)",
    equipment: {
      head: 13197, // Tanzanite helm
      cape: 21791, // Imbued Saradomin cape
      amulet: 12002, // Occult necklace
      weapon: 12899, // Trident of the Swamp
      body: 29037, // Blue Moon chestplate
      shield: 25818, // Book of the Dead
      legs: 4874, // Ahrim's robeskirt 100
      hands: 31106, // Confliction gauntlets
      boots: 13239, // Primordial boots
      ring: 11773, // Berserker ring (i)
    },
    inventory: [
      11832, 6570, 27721, 27725, // Bandos chestplate, Fire cape, Crystal body, Crystal legs
      13576, 12954, 21000, 19547, // Dragon warhammer, Dragon defender, Twisted buckler, Necklace of anguish
      29801, 7462, 22109, 26219, // Amulet of rancour, Barrows gloves, Ava's assembler, Osmumten's fang
      11834, 25867, 22978, 21012, // Bandos tassets, Bow of Faerdhinen (c), Dragon hunter lance, Dragon hunter crossbow
      divineCombat, divineRanging, superRestore, superRestore, // for the overload and the prayer enhance
      brew, brew, brew, brew, // for the Xeric's aids
      stamina, anglerfish, anglerfish, runePouch,
    ],
    supplies: { equippedAmmo: { id: 9243 }, selectedSpell: null, spellbook: "standard" }, // Diamond bolts (e), for the crossbow
  },
  budget: {
    name: "Budget (Rune crossbow)",
    equipment: {
      head: 10828, // Helm of Neitiznot
      cape: 10499, // Ava's accumulator
      amulet: 1712, // Amulet of glory(4)
      weapon: 9185, // Rune crossbow
      body: 2503, // Black d'hide body
      legs: 2497, // Black d'hide chaps
      hands: 2491, // Black d'hide vambraces
      boots: 4131, // Rune boots
      ring: 2550, // Ring of recoil
    },
    inventory: [
      12006, 11907, 4089, 4091, // Abyssal tentacle, Trident of the Seas, Mystic hat and robe top
      4093, superRestore, superRestore, superRestore, // Mystic robe bottom
      2444, 12695, brew, brew, // Ranging potion(4), Super combat potion(4)
      brew, brew, anglerfish, anglerfish,
      anglerfish, anglerfish, anglerfish, anglerfish,
      anglerfish, anglerfish, anglerfish, anglerfish,
      anglerfish, anglerfish, stamina, anglerfish,
    ],
    supplies: { equippedAmmo: { id: 9243 }, selectedSpell: null, spellbook: "standard" },
  },
};
