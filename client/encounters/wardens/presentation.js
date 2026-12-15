import { buildScene } from "../shared/buildScene.js";
import { mapSquare } from "./encounter.js";
import { ids } from "./actors.js";
import { markers } from "./floor.js";
import { drawPlatform, loadPlatform } from "./platform.js";

// CACHE sequence and spot IDs. OBS 11762 east, west, both. Paired 11761 clips inferred.
const preload = (npcTypeId, idleSeqId, attackClips = {}, extra = {}) => ({
  npcTypeId,
  idleSeqId,
  attackClips,
  ...extra,
});
const renderConfig = {
  terrainMapSquare: mapSquare,
  locRender: { bounds: null, levels: [0], excludedLocIds: [45627, 45747] }, // CACHE static obelisk
  spotAnimIds: [
    2177, 2179, 2181, 2187, 2197, 2198, 2204, 2206, 2208, 2210, 2224, 2225, 2227, 2235, 2237, 2238, 2240, 2241,
  ],
  preloadNpcTypes: [
    preload(ids.obelisk, 9720, { charge: 9721 }),
    preload(ids.broken, 9723, { charge: 9724, beam: 9728 }),
    preload(ids.skull, 9736),
    ...[ids.west, ids.east].flatMap((side) => [
      preload(side.statue, 9665, { release: 9667 }),
      preload(side.core, 9704),
      preload(side.down, 9671, { kneel: 9670 }),
      ...side.shield.map((id) =>
        preload(id, 9653, { melee: 9659, range: 9660, magic: 9661, rise: 9672 }, { walkSeqId: 9649 }),
      ),
      preload(
        side.final,
        9657,
        {
          ...(side === ids.east ? { east: 9675, west: 9677, both: 9679 } : { east: 9674, west: 9676, both: 9678 }),
          siphon: 9682,
          enrage: 9684,
          roar: 9685,
        },
        { deathSeqId: 9663, bossDeathAnimationEnabled: true },
      ),
    ]),
    preload(11774, 9618, { spit: 9626 }),
    preload(11775, 9738, { throw: 9743 }),
    preload(11776, 9572),
    preload(11777, 9764),
  ],
};

export const presentation = (BaseScene) => ({
  kind: "wardens",
  renderConfig,
  sceneBuilder(context) {
    class WardensScene extends BaseScene {
      async loadLocs(loader, entries) {
        await super.loadLocs(loader, entries);
        if (this._disposed) return;
        this.voidLoad ??= loadPlatform(this, loader);
        this.platform = await this.voidLoad;
        if (this._disposed) this.platform.dispose();
      }
      isLocsLoaded() {
        return !!this.platform && super.isLocsLoaded();
      }
      build(input, ...rest) {
        const s = input.simulationState?.encounter?.state;
        if (!s?.phase) return super.build(input, ...rest);
        const options = input.options ?? {};
        if (this.markerState !== s || this.markerMode !== options.renderMode) {
          this.markerState = s;
          this.markerMode = options.renderMode;
          this.tiles = markers(s, options.renderMode === "2d");
        }
        const queue = super.build(
          {
            ...input,
            options: { ...options, showTileMarkers: true },
            tileMarkers: [...(options.showTileMarkers ? (input.tileMarkers ?? []) : []), ...this.tiles],
          },
          ...rest,
        );
        if (this.platform && options.renderMode !== "2d" && ["final", "siphons", "enrage"].includes(s.phase)) {
          drawPlatform(this, queue, s, input.interpolatedTick ?? s.tick);
        }
        return queue;
      }
      dispose(...rest) {
        this.platform?.dispose();
        return super.dispose?.(...rest);
      }
    }
    return buildScene(WardensScene, renderConfig, context);
  },
  defaultCamera: { yaw: 0, pitch: -58, zoom: 285 }, // inferred
  presentation: {
    title: "The Wardens",
    tagline: "Tombs of Amascut • Solo",
    blurb: "Choose your opponent at the obelisk, expose its core and survive the final stand.",
    setupContext:
      "Block the orange east trough for Elidinis or the blue west trough for Tumeken. Switch styles at each shield and use melee on cores and siphons. Follow the green lane and step off marked hazards.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Tombs_of_Amascut/Strategies#The_Wardens",
  },
});
