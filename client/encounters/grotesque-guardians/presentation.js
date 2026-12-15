// What draws the Grotesque Guardians: the default scene with both guardians'
// sequences in each of their forms, the spot animations of their attacks, and
// the energy spheres and the prison's flames as the map objects the game uses
// for them (from the encounter's snapshot). The ids are the game cache's
// (ids.js).
import { buildScene } from "../shared/buildScene.js";
import { grotesqueGuardiansKind, grotesqueGuardiansMapSquare, duskActorId } from "./encounter.js";
import { grotesqueGuardiansAudio } from "./audio.js";
import { npcTypeIds, seqIds, spotAnims, locIds, duskStart, size } from "./ids.js";

const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const loc = (prefix, locId, [x, y]) => ({
  id: `${prefix}-${x}-${y}`,
  meshId: `${prefix}-${x}-${y}`,
  materialId: "osrs-npc",
  modelMatrix: identity,
  lifecycle: { kind: "sync" },
  classification: "groundDecal",
  data: { kind: "loc", locId, modelType: 10, rotation: 0, localX: x, localY: y, level: 0, seqId: -1 },
});
const roofObjects = () => ({
  consumeEvents() {},
  update({ state }) {
    const roof = state.encounter.state;
    return [
      ...(roof.spheres ?? []).map((sphere) => loc("grotesque-sphere-" + sphere.size, locIds.spheres[sphere.size], sphere.tile)),
      ...(roof.prison?.flames ?? []).map((tile) => loc("grotesque-flame", locIds.flame, tile)),
    ];
  },
});

const dawnClips = { kick: seqIds.dawnKick, ranged: seqIds.dawnRanged, cast: seqIds.dawnCast, lightning: seqIds.dawnLightning, leave: seqIds.dawnLeave, return: seqIds.dawnReturn, death: seqIds.dawnDeath, crumble: seqIds.dawnCrumble };
const duskClips = {
  swing: seqIds.duskSwing, slash: seqIds.duskSlash, otherSlash: seqIds.duskOtherSlash, blinding: seqIds.duskBlinding, lightning: seqIds.duskLightning,
  absorb: seqIds.duskAbsorb, grow: seqIds.duskGrow, finalMelee: seqIds.duskFinalMelee, finalRanged: seqIds.duskFinalRanged, death: seqIds.duskDeath, crumble: seqIds.duskCrumble,
};
const dawnForm = (npcTypeId) => ({ npcTypeId, idleSeqId: seqIds.dawnIdle, walkSeqId: seqIds.dawnIdle, attackClips: dawnClips, deathSeqId: seqIds.dawnDeath });
const duskForm = (npcTypeId, idleSeqId, walkSeqId) => ({ npcTypeId, idleSeqId, walkSeqId, attackClips: duskClips, deathSeqId: seqIds.duskDeath, bossDeathAnimationEnabled: true });

const renderConfig = {
  terrainMapSquare: grotesqueGuardiansMapSquare,
  primaryNpc: { actorId: duskActorId, npcTypeId: npcTypeIds.dusk, basePosition: duskStart, size, deathSeqId: seqIds.duskDeath },
  createSceneObjectController: roofObjects,
  spotAnimIds: [...new Set(Object.values(spotAnims).flat())],
  preloadNpcTypes: [
    dawnForm(npcTypeIds.dawn), dawnForm(npcTypeIds.dawnAway), dawnForm(npcTypeIds.dawnBack), dawnForm(npcTypeIds.dawnDead),
    duskForm(npcTypeIds.dusk, seqIds.duskIdle, seqIds.duskWalk),
    duskForm(npcTypeIds.duskAlone, seqIds.duskAloneIdle, seqIds.duskAloneWalk),
    duskForm(npcTypeIds.duskLightning, seqIds.duskLightningIdle, seqIds.duskLightningIdle),
    duskForm(npcTypeIds.duskGuard, seqIds.duskIdle, seqIds.duskWalk),
    duskForm(npcTypeIds.duskTurning, seqIds.duskIdle, seqIds.duskWalk),
    duskForm(npcTypeIds.duskAbsorbing, seqIds.duskFinalIdle, seqIds.duskFinalWalk),
    duskForm(npcTypeIds.duskFinal, seqIds.duskFinalIdle, seqIds.duskFinalWalk),
    duskForm(npcTypeIds.duskDead, seqIds.duskFinalIdle, seqIds.duskFinalWalk),
  ],
};

export const presentation = (BaseScene) => ({
  kind: grotesqueGuardiansKind,
  renderConfig,
  sceneBuilder: (context) => buildScene(BaseScene, renderConfig, context),
  defaultCamera: { yaw: 180, pitch: -60, zoom: 250 },
  audio: grotesqueGuardiansAudio,
  presentation: {
    title: "Grotesque Guardians",
    tagline: "Slayer Tower roof",
    blurb: "Dawn and Dusk in four phases: the blinding attack, rockfall, lightning, energy spheres and the prison of flames.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Grotesque_Guardians",
    portrait: { npcTypeId: npcTypeIds.dusk, framing: { yaw: -30, pitch: -12, focusHeight: 0.6, span: 0.7 } },
  },
});
