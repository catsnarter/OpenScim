// What draws Moia: the default scene, with her sequences and her binders', and the
// spot animations of her attacks. The ids are the game cache's and the recording's
// (ids.js). Before she comes, and while she is away (enraged, the 10 ticks before she
// comes back in the middle), the scene does not draw her: in the game she is not in the room.
import { buildScene } from "../shared/buildScene.js";
import { moiaKind, moiaMapSquare, bossActorId } from "./encounter.js";
import { npcTypeIds, seqIds, spotAnims, sides, bossSize } from "./ids.js";
import { moiaAudio } from "./audio.js";

const bossClips = {
  attack: seqIds.attack,
  smoke: seqIds.smoke,
  strength: seqIds.strength,
  vanish: seqIds.vanish,
};

const renderConfig = {
  terrainMapSquare: moiaMapSquare,
  primaryNpc: { actorId: bossActorId, npcTypeId: npcTypeIds.moia, basePosition: sides.west, size: bossSize, deathSeqId: seqIds.death },
  spotAnimIds: [...new Set(Object.values(spotAnims))],
  preloadNpcTypes: [
    { npcTypeId: npcTypeIds.moia, idleSeqId: seqIds.idle, attackClips: bossClips, deathSeqId: seqIds.death, bossDeathAnimationEnabled: true },
    { npcTypeId: npcTypeIds.binder, idleSeqId: seqIds.binderIdle, walkSeqId: seqIds.binderWalk, attackClips: { attack: seqIds.binderAttack, death: seqIds.binderDeath }, deathSeqId: seqIds.binderDeath },
  ],
};

export const presentation = (BaseScene) => ({
  kind: moiaKind,
  renderConfig,
  sceneBuilder(context) {
    class MoiaScene extends BaseScene {
      syncNpcInstances(npcs, hidden, state, ...rest) {
        const gone = state?.encounter?.state?.hidden === true;
        if (gone) this.npcInstanceManager.removeInstance(this.getNpcRenderInstanceId(bossActorId));
        return super.syncNpcInstances(gone ? npcs.filter((npc) => npc.id !== bossActorId) : npcs, hidden, state, ...rest);
      }
    }
    return buildScene(MoiaScene, renderConfig, context);
  },
  audio: moiaAudio,
  // The player comes in east of the binders' square and looks west, at her first side.
  defaultCamera: { yaw: 90, pitch: -45, zoom: 330 },
  presentation: {
    title: "Moia",
    tagline: "The Fractured Archive",
    blurb: "Her throws and blades, the smoke's cough, the Undead binders' route, and the countdown once she is enraged.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Moia",
    portrait: { npcTypeId: npcTypeIds.moia, framing: { yaw: -30, pitch: -12, focusHeight: 0.7, span: 0.5 } },
  },
});
