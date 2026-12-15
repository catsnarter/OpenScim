import { attack, protect } from "./common.mjs";
import { loadouts } from "../../../client/encounters/sarachnis/loadouts.js";
export const scenarios = Object.entries(loadouts).map(([name, { equipment, supplies }]) => ({
  name: "sarachnis/" + name,
  kind: "sarachnis",
  seed: 17,
  ticks: 220,
  equipment,
  supplies,
  mechanics: name === "cudgel" ? { infiniteHealth: true } : {},
  script(tick, api) {
    if (tick !== 1) return;
    if (name === "mace") protect(api, "ProtectMelee");
    attack(api, "sarachnis");
  },
}));
