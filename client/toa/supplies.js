import { combatStatNames } from "../engine/playerState.js";

// WIKI Tombs of Amascut supplies. IDs in descending dose order. The
// shared three-tick potion cooldown and disappearing last dose are inferred.
function tombsDoses(name, ids, effects) {
  return Object.fromEntries(
    ids.map((id, i) => [
      id,
      {
        name: name + " (" + (ids.length - i) + ")",
        action: name === "Smelling salts" ? "Crush" : "Drink",
        track: "potion",
        delayTicks: 3,
        consume: ids[i + 1] ? { type: "replace", withId: ids[i + 1] } : { type: "remove" },
        effects,
      },
    ]),
  );
}
// WIKI Smelling salts: +16% +11 and 25% run on use, refreshed every
// 15 seconds for eight minutes. Let boosts decay normally after expiry.
const saltPulse = [
  ...combatStatNames.map((stat) => ({
    op: "boost_formula",
    stat,
    scaleStat: stat,
    percent: 0.16,
    flat: 11,
    fromBase: true,
  })),
  { op: "restore_run", amount: 2500, prepot: true },
];
export const tombsSupplies = {
  ...tombsDoses(
    "Smelling salts",
    [27343, 27345],
    [
      ...saltPulse,
      {
        op: "pulsed_effect",
        effectType: "smelling_salts",
        prepot: true,
        durationTicks: 800,
        pulses: [{ firstTick: 25, everyTicks: 25, count: 31, effects: saltPulse }],
      },
    ],
  ),
  // WIKI Liquid adrenaline: halve special costs for 150 seconds.
  // Save the limited doses for manual use even with auto pre-pot on.
  ...tombsDoses(
    "Liquid adrenaline",
    [27339, 27341],
    [{ op: "apply_timed_effect", effectType: "liquid_adrenaline", durationTicks: 250, prepot: false }],
  ),
  // WIKI Nectar: 15% + 3 HP, drains all five stats (5% of current + 5).
  ...tombsDoses(
    "Nectar",
    [27315, 27317, 27319, 27321],
    [
      { op: "overheal_formula", scaleStat: "hitpoints", percent: 0.15, flat: 3 },
      ...combatStatNames.map((stat) => ({ op: "drain_formula", stat, percent: 0.05, flat: 5 })),
    ],
  ),
  // WIKI Ambrosia: full HP +25% +2, full prayer +20% +5, full run
  // and anti-venom (41 poison pulses, as for an anti-venom dose).
  ...tombsDoses(
    "Ambrosia",
    [27347, 27349],
    [
      { op: "overheal_formula", scaleStat: "hitpoints", percent: 0.25, flat: 2, fill: true },
      { op: "restore_prayer", fill: true, percent: 0.2, flat: 5 },
      { op: "restore_run", amount: 10000 },
      { op: "cure_poison", immunityTicks: 1230, curesVenom: true, prepot: false },
    ],
  ),
};
