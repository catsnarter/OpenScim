// What draws Ezekiel: the default scene, with his sequences and his swords', and
// the spot animations of his attacks (on the tiles they strike, from the
// encounter's events). The ids are the game cache's and the recordings' (ids.js).
//
// His stun (pose 14692) and his last phase's stance (14696) are poses the game
// holds him in; the default scene keeps one stand animation for an NPC type, so
// here he plays the stun and the enrage and stands as before.
import { buildScene } from "../shared/buildScene.js";
import { ezekielKind, ezekielMapSquare, bossActorId } from "./encounter.js";
import { npcTypeIds, seqIds, spotAnims, fallenSwordDrops, lightningSwords, bossStart, bossSize } from "./ids.js";
import { ezekielAudio } from "./audio.js";

const bossClips = {
  cleave: seqIds.cleave,
  special: seqIds.special,
  magic: seqIds.special, // inferred: his magic attack is in no recording (encounter.js)
  stunned: seqIds.stunned,
  recover: seqIds.recover,
  enrage: seqIds.enrage,
};
// The fixtures' clips are named by their animation (encounter.js: "drop14731", "risetip", "falltip").
const fallenClips = Object.fromEntries([...new Set(Object.values(fallenSwordDrops))].map((seqId) => ["drop" + seqId, seqId]));
const lightningClips = Object.fromEntries(Object.entries(lightningSwords).flatMap(([part, { rise, fall }]) => [["rise" + part, rise], ["fall" + part, fall]]));

const renderConfig = {
  terrainMapSquare: ezekielMapSquare,
  primaryNpc: { actorId: bossActorId, npcTypeId: npcTypeIds.ezekiel, basePosition: bossStart, size: bossSize, deathSeqId: seqIds.death },
  spotAnimIds: [...new Set([spotAnims.special, ...spotAnims.star, spotAnims.cleave, ...spotAnims.enrage, ...spotAnims.lightning, ...Object.values(lightningSwords).map(({ struck }) => struck)])],
  preloadNpcTypes: [
    { npcTypeId: npcTypeIds.ezekiel, idleSeqId: seqIds.idle, walkSeqId: seqIds.walk, attackClips: bossClips, deathSeqId: seqIds.death, bossDeathAnimationEnabled: true },
    { npcTypeId: npcTypeIds.animatedSword, idleSeqId: seqIds.animatedSword },
    { npcTypeId: npcTypeIds.fallenSword, idleSeqId: seqIds.fallenSword, attackClips: fallenClips },
    { npcTypeId: npcTypeIds.lightningSword, idleSeqId: seqIds.lightningSword, attackClips: lightningClips },
    { npcTypeId: npcTypeIds.sword, idleSeqId: seqIds.sword },
  ],
};

export const presentation = (BaseScene) => ({
  kind: ezekielKind,
  renderConfig,
  sceneBuilder: (context) => buildScene(BaseScene, renderConfig, context),
  audio: ezekielAudio,
  // The player comes in south of him: the camera looks north, over his shoulder.
  defaultCamera: { yaw: 0, pitch: -40, zoom: 250 },
  presentation: {
    title: "Ezekiel",
    tagline: "The Fractured Archive",
    blurb: "His cleave, the Star Explosion, the Animated Swords to turn on him, and the lightning of the last 3 x 3.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Ezekiel",
    portrait: { npcTypeId: npcTypeIds.ezekiel, framing: { yaw: -30, pitch: -12, focusHeight: 0.5, span: 0.8 } },
  },
});
