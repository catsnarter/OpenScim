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
  walkToSide: seqIds.walk, // OBS (REC): as he goes to his side of the middle at his last phase
  stunnedPose: seqIds.stunnedPose,
  lastPhasePose: seqIds.lastPhasePose,
};
// His stand by the pose the encounter says he holds (its snapshot's pose).
const bossPoseClips = { stunned: "stunnedPose", lastPhase: "lastPhasePose" };
// The fixtures' clips are named by their animation (encounter.js: "drop14731", "risetip", "falltip"), and the poses
// they hold after it ("hold14732", "holdtip"), which the scene below makes each one's stand.
const fallenClips = Object.fromEntries(Object.values(fallenSwordDrops).flatMap(({ drop, hold }) => [["drop" + drop, drop], ["hold" + hold, hold]]));
const lightningClips = Object.fromEntries(Object.entries(lightningSwords).flatMap(([part, { rise, hold, fall }]) => [["rise" + part, rise], ["hold" + part, hold], ["fall" + part, fall]]));
// OBS (REC, 4 of 4): each of them holds a pose of its own (by its block, or its place in the V); one NPC type each,
// where the default scene keeps one stand animation a type. Its pose's clip, by its id (encounter.js).
const holdClipOf = (npcId) => {
  const fallen = /^ezekiel-fallen-sword-(\d+)-(\d+)$/.exec(npcId);
  if (fallen) return "hold" + fallenSwordDrops[fallen[1] + "," + fallen[2]]?.hold;
  const vee = /^ezekiel-lightning-sword-(tip|left|right)$/.exec(npcId);
  return vee ? "hold" + vee[1] : null;
};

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
  sceneBuilder(context) {
    class EzekielScene extends BaseScene {
      // A fixture drawn for the first time: its stand is the pose it holds (its animation set's idle), the animation it
      // comes with playing over it until it ends.
      syncNpcInstances(npcs, ...rest) {
        const result = super.syncNpcInstances(npcs, ...rest);
        this.holdBossPose(rest[1]?.encounter?.state?.pose ?? null);
        for (const npc of npcs ?? []) {
          const clipName = holdClipOf(npc.id);
          if (!clipName) continue;
          const controller = this.npcInstanceManager.instanceRegistry.get(this.getNpcRenderInstanceId(npc.id))?.animController;
          const clip = controller?.animationSet?.attackClips?.[clipName];
          if (!clip || controller.animationSet.idle === clip) continue;
          controller.animationSet = { ...controller.animationSet, idle: clip };
          controller.baseTrack = controller.makeIdleTrack();
        }
        return result;
      }
      // OBS (REC): stunned he holds 14692 until he recovers, and from his enrage to his death 14696, not his stand.
      holdBossPose(pose) {
        const controller = this.npcInstanceManager.instanceRegistry.get(this.getNpcRenderInstanceId(bossActorId))?.animController;
        if (!controller?.animationSet) return;
        this.bossStand ??= controller.animationSet.idle;
        const clip = pose ? controller.animationSet.attackClips?.[bossPoseClips[pose]] : this.bossStand;
        if (!clip || controller.animationSet.idle === clip) return;
        controller.animationSet = { ...controller.animationSet, idle: clip };
        controller.baseTrack = controller.makeIdleTrack();
      }
    }
    return buildScene(EzekielScene, renderConfig, context);
  },
  audio: ezekielAudio,
  // The player comes in east of him (ids.js): the camera looks west, over his shoulder.
  defaultCamera: { yaw: 90, pitch: -40, zoom: 250 },
  presentation: {
    title: "Ezekiel",
    tagline: "The Fractured Archive",
    blurb: "His cleave, the Star Explosion, the Animated Swords to turn on him, and the lightning of the last 3 x 3.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Ezekiel",
    portrait: { npcTypeId: npcTypeIds.ezekiel, framing: { yaw: -30, pitch: -12, focusHeight: 0.5, span: 0.8 } },
  },
});
