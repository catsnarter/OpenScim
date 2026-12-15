import { buildScene } from "../shared/buildScene.js";
import { mapSquare, start } from "./encounter.js";

// CACHE NPCs, sequences and projectiles. The spawns share the boss rig.
// Inferred reuse of the ranged animation for the web and magic bolt.
const renderConfig = {
  terrainMapSquare: mapSquare,
  locRender: { bounds: null, levels: [0] },
  primaryNpc: { actorId: "sarachnis", npcTypeId: 8713, basePosition: start, size: 5, deathSeqId: 8318 },
  spotAnimIds: [1682, 1686, 1687],
  preloadNpcTypes: [8713, 8714, 8715].map((npcTypeId) => ({
    npcTypeId,
    idleSeqId: 8320,
    walkSeqId: 8319,
    deathSeqId: 8318,
    bossDeathAnimationEnabled: true,
    attackClips: { melee: 8147, ranged: 4410 },
  })),
};
export const presentation = (BaseScene) => ({
  kind: "sarachnis",
  renderConfig,
  sceneBuilder: (context) => buildScene(BaseScene, renderConfig, context),
  defaultCamera: { yaw: 0, pitch: -50, zoom: 512 }, // inferred
  presentation: {
    title: "Sarachnis",
    tagline: "Forthos Dungeon • Solo",
    blurb: "Block her attacks to deny her healing. Two pairs of spiders join the fight as her health drops.",
    setupContext:
      "Start with Protect from Melee. After four attacks, watch for Hsss! Switch to Protect from Missiles while she retreats, then close the gap. Aranea boots prevent the bind.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Sarachnis/Strategies",
    portrait: { npcTypeId: 8713, framing: { yaw: -30, pitch: -12, focusHeight: 0.55, span: 0.55 } }, // inferred
  },
});
