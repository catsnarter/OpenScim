// The Doom of Mokhaiotl's own judges of his combat achievements (his descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). His 15 tasks are the wiki's (client/combatAchievements/tasks.js); seven are
// judged here. A fight here is one delve, chosen in the set-up (encounter.js), where the game's delve follows those
// before it: so a kill at a delve stands for reaching it. inferred: the tasks of a delve level count a kill at it or
// deeper. Not tracked yet: the tasks of levels 1 to 8 in one go.
// - Doom Adept, Doom Veteran, It's Dark Down Here: a kill at delve 3, 8, 16 or deeper (his snapshot's `delve`);
// - Doom Crawler: a kill at delve 1 in less than 30 seconds;
// - Mokhaiotl Drift: a kill at delve 8 or deeper before his first burrow ends (his snapshot's `burrowed`, gone).
// - Exposed Doom (WIKI: "during its Melee charge phase"): the kill within a tick of a melee punish, as the encounter
//   tells his death by a punish (encounter.js, the holy water): a melee attack of the player's at him started while
//   he charged for it (his snapshot the tick before: `charging`, neither shielded nor burrowed). A melee hit ends
//   the charge, so the kill is the punish's.
// - Mopping up (WIKI: "at least 8 acid splats in a single Volatile Earth special attack"): the acid pools the
//   earthen shield's centre clears as it walks (hazards.js, `walk`), counted while one shield stands. inferred: the
//   pools it clears are the special's; a punish's or the holy water's are not.
import { killTicks, ticksUnder } from "../../combatAchievements/runs.js";

const bossActorId = "doom"; // encounter.js's; not imported, as encounter.js imports this
const shieldNpcId = "doom-earthen-shield"; // hazards.js
const mostPools = 8; // WIKI: Mopping up, "at least 8"
const key = ([x, y]) => `${x},${y}`;

const atDelve = (level) => ({ check: (run) => (run.facts.delve ?? 0) >= level });

export const doomOfMokhaiotlCombatAchievements = {
  observe(state, facts, { events = [], engine } = {}) {
    if (state.delve) facts.delve = state.delve;
    const tick = engine?.getState?.().currentTick;
    for (const event of events) {
      if (event.type === "attack_started" && event.sourceId === "player" && event.targetId === bossActorId && event.attackKind?.startsWith("melee") && facts.meleeCharge) facts.punishTick = tick;
    }
    facts.meleeCharge = Boolean(state.charging && !state.burrowed && state.shieldPoints == null);
    // The earthen shield: the pools gone from the tiles its centre has stood on.
    const acid = new Set((state.acid ?? []).map(key));
    const shield = engine?.worldState?.getNpcs?.().find((npc) => npc.id === shieldNpcId && npc.alive !== false);
    for (const tile of facts.lastAcid ?? []) if (!acid.has(tile) && facts.shieldCentres?.includes(tile)) facts.poolsCleared = (facts.poolsCleared ?? 0) + 1;
    facts.mostPoolsCleared = Math.max(facts.mostPoolsCleared ?? 0, facts.poolsCleared ?? 0);
    if (shield) (facts.shieldCentres ??= []).push(key([shield.position[0] + 1, shield.position[1] + 1]));
    else facts.shieldCentres = facts.poolsCleared = undefined;
    facts.lastAcid = [...acid];
    if (state.burrowed) facts.burrowing = true;
    else if (facts.burrowing) facts.burrowEnded = true;
  },
  judges: {
    "Doom Adept": atDelve(3),
    "Doom Veteran": atDelve(8),
    "It's Dark Down Here": atDelve(16),
    "Doom Crawler": { check: (run) => run.facts.delve === 1 && killTicks(run) <= ticksUnder(30) }, // WIKI: Doom Crawler, "less than 30 seconds"
    "Exposed Doom": { check: (run) => run.facts.punishTick !== undefined && run.killTick - run.facts.punishTick <= 1 },
    "Mopping up": { check: (run) => (run.facts.mostPoolsCleared ?? 0) >= mostPools },
    "Mokhaiotl Drift": { check: (run) => (run.facts.delve ?? 0) >= 8 && !run.facts.burrowEnded },
  },
};
