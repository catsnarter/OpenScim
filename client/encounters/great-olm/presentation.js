// What draws the Great Olm: the default scene on its chamber's map square, and
// the Olm as the game draws it, as locs in the wall's sockets with their
// sequences (the NPCs the player clicks have a placeholder model), with what
// its powers leave on the floor: acid, crystal bombs, the crystal burst's
// crystals and the flame wall's flames. All from the encounter's snapshot;
// the ids are the game cache's (ids.js).
import { buildScene } from "../shared/buildScene.js";
import { greatOlmKind, greatOlmMapSquare } from "./encounter.js";
import { npcTypeIds, locIds, locSeqIds, spotAnims, sides, floorX } from "./ids.js";
import { greatOlmAudio } from "./audio.js";

const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const loc = (id, locId, [x, y], { rotation = 0, seqId = -1, start, decal = false } = {}) => ({
  id,
  meshId: `${id}-${locId}`,
  materialId: "osrs-npc",
  modelMatrix: identity,
  lifecycle: { kind: "sync" },
  classification: decal ? "groundDecal" : "sceneMesh",
  data: { kind: "loc", locId, modelType: 10, rotation, localX: x, localY: y, level: 0, seqId, ...(start === undefined ? {} : { animationStartTick: start }) },
});
const partLocs = {
  head: { rising: locIds.headRising, active: locIds.head },
  leftClaw: { rising: locIds.leftRising, active: locIds.leftClaw },
  rightClaw: { rising: locIds.rightRising, active: locIds.rightClaw },
};
const olmObjects = () => ({
  consumeEvents() {},
  update({ state }) {
    const olm = state.encounter?.state;
    if (!olm) return [];
    const tick = state.tick ?? 0;
    const side = sides[olm.side];
    const drawn = [];
    for (const [name, look] of Object.entries(olm.looks ?? {})) {
      if (!look || look.stage === "socket") continue;
      const locId = partLocs[name][look.stage];
      drawn.push(loc(`great-olm-${name}`, locId, side.sockets[name], { rotation: side.rotation, seqId: look.seqId, start: look.start }));
    }
    for (const [x, y] of olm.pools ?? []) drawn.push(loc(`great-olm-acid-${x}-${y}`, locIds.acidPool, [x, y], { rotation: (x * 7 + y) % 4, decal: true }));
    for (const { tile: [x, y] } of olm.bombs ?? []) drawn.push(loc(`great-olm-bomb-${x}-${y}`, locIds.crystalBomb, [x, y]));
    for (const { tile: [x, y], large } of olm.crystals ?? []) {
      drawn.push(loc(`great-olm-crystals-${x}-${y}`, large ? locIds.largeCrystals : locIds.smallCrystals, [x, y]));
    }
    const wall = olm.wall;
    if (wall && tick >= wall.flamesAt) {
      for (const row of wall.rows) for (let x = floorX[0]; x <= floorX[1]; x++) drawn.push(loc(`great-olm-flame-${x}-${row}`, locIds.flame, [x, row]));
    }
    return drawn;
  },
});

const renderConfig = {
  terrainMapSquare: greatOlmMapSquare,
  // The whole map square's scenery, not only what is near the walkable area: the walls, the sockets and the floor's
  // rubble all round (CACHE: 22652 to 22655 and 30036 to 30045, which the recordings show over the whole floor).
  locRender: { bounds: null },
  createSceneObjectController: olmObjects,
  spotAnimIds: [...new Set(Object.values(spotAnims))],
  preloadNpcTypes: [
    { npcTypeId: npcTypeIds.head, attackClips: {} },
    { npcTypeId: npcTypeIds.leftClaw, attackClips: {} },
    { npcTypeId: npcTypeIds.rightClaw, attackClips: {} },
    { npcTypeId: npcTypeIds.fire, idleSeqId: locSeqIds.fire, attackClips: {} },
  ],
};

export const presentation = (BaseScene) => ({
  kind: greatOlmKind,
  renderConfig,
  sceneBuilder: (context) => buildScene(BaseScene, renderConfig, context),
  audio: greatOlmAudio,
  // The player comes in from the south: the camera looks north, up the chamber, both walls in sight.
  defaultCamera: { yaw: 0, pitch: -58, zoom: 300 },
  presentation: {
    title: "Great Olm",
    tagline: "Chambers of Xeric",
    blurb: "Solo, three phases: orbs and spheres, crystal bursts, lightning and portals, falling crystals, acid and the flame wall.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Great_Olm",
  },
});
