// What draws Ocellus: the default scene on his room's plane 1, his forms with
// their sequences, and the spot animations of his attacks, cracks and slam. The
// ids are the game cache's and the recordings' (ids.js).
import { buildScene } from "../shared/buildScene.js";
import { ocellusKind, ocellusMapSquare, bossActorId } from "./encounter.js";
import { npcTypeIds, seqIds, spotAnims, crackGraphics, slamRing, bossStart, bossSize, plane, portalLocs } from "./ids.js";
import { allBorderPortals } from "./bladePhase.js";
import { ocellusAudio } from "./audio.js";

// The height of a plane's terrain under a point (its tile corners' heights, [x][y], blended), as the scene finds
// its own (as Phosani's Nightmare's presentation does).
const heightAt = (heights, x, y) => {
  const tx = Math.max(0, Math.min(63, Math.floor(x)));
  const ty = Math.max(0, Math.min(63, Math.floor(y)));
  const fx = Math.max(0, Math.min(1, x - tx));
  const fy = Math.max(0, Math.min(1, y - ty));
  const at = (dx, dy) => heights[tx + dx]?.[ty + dy] ?? 0;
  const south = at(0, 0) + (at(1, 0) - at(0, 0)) * fx;
  const north = at(0, 1) + (at(1, 1) - at(0, 1)) * fx;
  return south + (north - south) * fy;
};

const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
// His second phase's border portals, as the game's map objects (shape 10, each arm turned its own way): idle, or
// open while they charge (from the encounter's snapshot).
const portal = ({ tile: [x, y], rotation }, open) => ({
  id: `ocellus-portal-${x}-${y}`,
  meshId: `ocellus-portal-${x}-${y}-${open ? "open" : "idle"}`,
  materialId: "osrs-npc",
  modelMatrix: identity,
  lifecycle: { kind: "sync" },
  classification: "sceneMesh",
  data: { kind: "loc", locId: open ? portalLocs.open : portalLocs.idle, modelType: 10, rotation, localX: x, localY: y, level: plane, seqId: -1 },
});
const borderPortals = () => ({
  consumeEvents() {},
  update({ state }) {
    const blade = state.encounter?.state?.blade;
    if (!blade?.portalsPlaced) return [];
    const charging = new Set(blade.charging.map((tile) => tile.join()));
    return allBorderPortals.map((each) => portal(each, charging.has(each.tile.join())));
  },
});

const bossClips = {
  travel: seqIds.travel,
  arrive: seqIds.arrive,
  gather: seqIds.gather,
  slam: seqIds.slam,
  charge: seqIds.charge,
  teleport: seqIds.teleport,
  release: seqIds.release,
  break: seqIds.breakShield,
  phase2Start: seqIds.phase2Start,
  enough: seqIds.enough,
  phase3Start: seqIds.phase3Start,
};
const crackSpots = ["0,1", "0,-1", "-1,0", "1,0", "1,1", "1,-1", "-1,-1", "-1,1"].flatMap((flow) => crackGraphics(flow.split(",").map(Number)));

const renderConfig = {
  terrainMapSquare: ocellusMapSquare,
  // OBS (REC): the room's floor and walls are on plane 1, and the levels round it: every plane is drawn, each at its
  // own height.
  locRender: { bounds: null, levels: [0, 1, 2, 3] },
  primaryNpc: { actorId: bossActorId, npcTypeId: npcTypeIds.phase1, basePosition: bossStart, size: bossSize },
  spotAnimIds: [...new Set([...Object.values(spotAnims).flat(), ...crackSpots, ...slamRing])],
  createSceneObjectController: borderPortals,
  preloadNpcTypes: [
    { npcTypeId: npcTypeIds.dormant, idleSeqId: seqIds.idle, walkSeqId: seqIds.move, attackClips: bossClips },
    { npcTypeId: npcTypeIds.phase1, idleSeqId: seqIds.idle, walkSeqId: seqIds.move, attackClips: bossClips },
    { npcTypeId: npcTypeIds.phase2, idleSeqId: seqIds.phase2Idle, attackClips: bossClips },
    { npcTypeId: npcTypeIds.phase3, idleSeqId: seqIds.phase3Idle, attackClips: bossClips },
    { npcTypeId: npcTypeIds.blade, idleSeqId: -1 },
  ],
};

export const presentation = (BaseScene) => ({
  kind: ocellusKind,
  renderConfig,
  sceneBuilder(context) {
    class OcellusScene extends BaseScene {
      // OBS (REC): the player, Ocellus and his graphics stand on plane 1.
      setTerrainHeightsAndBounds(map, bounds) {
        super.setTerrainHeightsAndBounds(map, bounds);
        const heights = map.tileHeights?.[plane];
        if (!heights) return;
        this.terrainHeights = heights;
        this.npcInstanceManager.setTerrainHeights(heights);
        this.spotAnimRenderer.setTerrainHeights(heights);
        // Projectiles fly from and to the surface the scene resolves, plane 0's unless told otherwise.
        this.resolveSurfaceHeight = (x, y) => heightAt(heights, x, y);
      }
      // The scene draws an NPC as the type it was first drawn as: as the fight starts (16673 to 16674) the old form
      // is taken away and drawn again as the new (as Phosani's Nightmare's scene does).
      syncNpcInstances(npcs, ...rest) {
        const { instanceRegistry, dyingInstances } = this.npcInstanceManager;
        for (const npc of npcs ?? []) {
          if (!npc.alive) continue;
          const id = this.getNpcRenderInstanceId(npc.id);
          const drawn = instanceRegistry.get(id) ?? dyingInstances?.get(id)?.instance;
          if (drawn && drawn.npcTypeId !== npc.npcTypeId && this.isNpcTypeLoaded(npc.npcTypeId)) this.npcInstanceManager.removeInstance(id);
        }
        return super.syncNpcInstances(npcs, ...rest);
      }
    }
    return buildScene(OcellusScene, renderConfig, context);
  },
  audio: ocellusAudio,
  // inferred: the player comes in south of him; the camera looks north, over his shoulder.
  defaultCamera: { yaw: 0, pitch: -40, zoom: 380 },
  presentation: {
    title: "Ocellus",
    tagline: "The Fractured Archive",
    blurb: "His first two phases: the quadrants and their cracks, his slam and the centre's release; then the Blade, its portals' lanes and the orange portals.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Ocellus",
    portrait: { npcTypeId: npcTypeIds.phase1, framing: { yaw: -30, pitch: -12, focusHeight: 0.5, span: 0.8 } },
  },
});
