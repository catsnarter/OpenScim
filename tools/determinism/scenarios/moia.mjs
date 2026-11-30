// Moia (client/encounters/moia/). Her room's floor is the 9 x 9 of 27..35; she
// stands off it, on its west side first (her south-west tile 23,30), and her
// binders on the nine tiles of their route. The player comes in at 27,31, out of the binders' reach. The
// snapshot tells what a player watches for: her phase ("waiting", "fighting",
// "away", "enraged", "dead"), her side, her next special, the blade's landing,
// the binders, the cough and the countdown. Each script decides from it and the
// tick alone.
import { attack, protect, setBossHp, use, item, rangedGear } from "./common.mjs";

const KIND = "moia";
const BOSS = "moia";
const sanfew = 10925;

const state = (api) => api.engine.getEncounterSnapshot().state;
const chebyshev = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
// Protect from Missiles, and Protect from Magic for the tick the blade lands (WIKI: switch on her throw's animation).
const pray = (api) => {
  const { bladeLandsAt } = state(api);
  const tick = api.engine.worldState.tick;
  const wanted = bladeLandsAt !== null && bladeLandsAt - tick <= 1 ? "ProtectMagic" : "ProtectRange";
  if (api.player().activePrayer !== wanted) protect(api, wanted);
};
// The binder nearest him within its reach of 2 first, else her.
const target = (api) => {
  const you = api.player().position;
  const near = api.npcs().filter((npc) => npc.id.startsWith("moia-binder") && npc.alive && npc.vitals.hp > 0 && chebyshev(npc.position, you) <= 3);
  near.sort((a, b) => chebyshev(a.position, you) - chebyshev(b.position, you));
  if (near.length) return near[0].id;
  return state(api).hidden ? null : BOSS;
};

export const scenarios = [
  // A fresh fight: she comes, her binders rise, her first throw.
  {
    name: "moia/start",
    kind: KIND,
    seed: 1,
    ticks: 14,
    script() {},
  },
  {
    // Her first phase with the Twisted bow: Protect from Missiles, Magic for each blade as it lands; binders that come
    // near him first. Her specials go round: a blade from another side, another, the smoke. Infinite health.
    name: "moia/first-phase",
    kind: KIND,
    seed: 2,
    ticks: 160,
    mechanics: { infiniteHealth: true },
    ...rangedGear,
    script(tick, api) {
      if (tick < 2) return;
      pray(api);
      const id = target(api);
      if (id && api.player().attackTarget !== id) attack(api, id);
    },
  },
  {
    // No prayer, standing still: her throws, the blades and the smoke unprotected; the cough's four, 2, 5, 13 and 20,
    // and the binders' strikes on him as they walk past.
    name: "moia/unprotected",
    kind: KIND,
    seed: 3,
    ticks: 110,
    mechanics: { infiniteHealth: true },
    equipment: { weapon: item.twistedBow },
    supplies: { equippedAmmo: { id: item.dragonArrow } },
    script() {},
  },
  {
    // The cough cured: a Sanfew serum after each, so that every cough is the first's 2 again.
    name: "moia/cough-cured",
    kind: KIND,
    seed: 4,
    ticks: 110,
    mechanics: { infiniteHealth: true },
    equipment: { weapon: item.twistedBow },
    supplies: { equippedAmmo: { id: item.dragonArrow } },
    inventory: [sanfew, sanfew, sanfew, sanfew],
    script(tick, api) {
      const { coughs } = state(api);
      if (coughs > 0 && api.player().inventory[coughs - 1]?.id === sanfew) use(api, coughs - 1);
    },
  },
  {
    // To her death, the long part cut short with the boss hitpoints control: her hitpoints to 640, so that the next
    // arrows enrage her. She goes, her binders walk to the ring, and she comes back in the middle, her countdown
    // starting; the player shoots her from beside her, her binders striking him. It runs out with five binders standing:
    // her explosion. Her hitpoints to 1 after it, and she dies.
    name: "moia/enraged-kill",
    kind: KIND,
    seed: 5,
    ticks: 300,
    mechanics: { infiniteHealth: true },
    ...rangedGear,
    script(tick, api) {
      if (tick < 2) return;
      pray(api);
      const { phase, hidden } = state(api);
      const moia = api.npcs().find((npc) => npc.id === BOSS);
      if (phase === "fighting" && moia.vitals.hp > 640) setBossHp(api, 640);
      if (phase === "enraged" && tick > 120 && moia.vitals.hp > 1) setBossHp(api, 1);
      if (!hidden && api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  },
  {
    // Practice, "Start enraged": she enrages at her first turn; away, back in the middle with her first binders on the
    // ring; the countdown runs out on them (her explosion); Protect from Melee for the binders, his bow on her.
    name: "moia/practice-enraged",
    kind: KIND,
    seed: 6,
    ticks: 90,
    mechanics: { infiniteHealth: true, moiaStartEnraged: true },
    ...rangedGear,
    script(tick, api) {
      if (tick < 2) return;
      if (api.player().activePrayer !== "ProtectMelee") protect(api, "ProtectMelee");
      if (!state(api).hidden && api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  },
];
