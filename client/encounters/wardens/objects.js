import { droneCenters } from "./floor.js";

// CACHE the statues' plinths and the drones, drawn from the cache as the
// game spawns them during phase one. The plinth 45605 sits under each
// statue (5x5, level 1); 45606 to 45625 are its charge stages and 45626
// the charged one (attacks.js, plinth). The drones are 3x3 objects on model
// 46210: 45748 and 45750 for Elidinis, 45749 and 45751 for Tumeken. OBS the
// recorded object tile is the middle of its footprint, as the statue's
// plinth shows; the scene places objects by their south-west tile.
const sides = {
  west: { first: 45748, drone: 45750 },
  east: { first: 45749, drone: 45751 },
};
const stages = Array.from({ length: 22 }, (_, i) => 45605 + i);
// OBS for a strike on tick D (all 23 recordings): 45748 on 9525 from D-4,
// 45750 on 9527 from D-3, 9524 from D and 9526 from D+4, gone at D+5.
const clips = [
  [-4, "first", 9525],
  [-3, "drone", 9527],
  [0, "drone", 9524],
  [4, "drone", 9526],
];
const gone = 5;

// A copy of the cache's loc type that plays another sequence.
const playing = (locType, seqId) => Object.assign(Object.create(Object.getPrototypeOf(locType)), locType, { seqId });

export async function loadObjects(scene, loader, entries) {
  const bases = entries.filter((e) => e.location?.id === 45605);
  if (bases.length !== 2) throw new Error("Missing Wardens plinths 45605");
  const renderers = [];
  const make = async (base, list, id) => {
    const renderer = new scene.locRenderer.constructor();
    renderer.setTerrainHeights(scene.terrainHeights);
    await renderer.load(
      loader,
      list.map(([location, locType]) => ({ ...base, location, locType })),
      { bounds: null, levels: [0, 1] },
    );
    // A renderer's meshes start with a shared source ID. Give each its own
    // so the GPU cache keeps every stage (see platform.js, make).
    for (const [i, command] of renderer.cachedLocMeshes.entries()) {
      command.meshSource.id = id;
      command.meshId = id + (i ? "-" + i : "");
    }
    renderers.push(renderer);
    return renderer;
  };
  const objects = { plinths: {}, drones: {} };
  for (const side of ["west", "east"]) {
    const base = bases.find((e) => e.location.localX < 32 === (side === "west"));
    objects.plinths[side] = new Map();
    for (const id of stages) {
      const location = { ...base.location, id };
      objects.plinths[side].set(id, await make(base, [[location, loader.loadLocType(id)]], `wardens-plinth-${side}-${id}`));
    }
    objects.drones[side] = [];
    for (const [offset, kind, seqId] of clips) {
      const id = sides[side][kind];
      const locType = playing(loader.loadLocType(id), seqId);
      const list = droneCenters(side).map(([x, y]) => [
        { ...base.location, id, localX: x - 1, localY: y - 1, type: 10, rotation: 0 },
        locType,
      ]);
      const renderer = await make(base, list, `wardens-drone-${side}-${seqId}`);
      const lengths = loader.loadSeqType(seqId)?.frameLengths ?? [30];
      objects.drones[side].push({ offset, renderer, lengths, loop: seqId === 9527 });
    }
  }
  objects.dispose = () => {
    for (const renderer of renderers) renderer.dispose();
  };
  return objects;
}

// The frame a sequence shows after `cycles` client cycles (30 a tick).
export function frameAt(lengths, cycles, loop) {
  const total = lengths.reduce((a, b) => a + b, 0);
  let left = loop ? ((cycles % total) + total) % total : Math.max(0, Math.min(cycles, total - 1));
  for (let i = 0; i < lengths.length; i++) {
    if (left < lengths[i]) return i;
    left -= lengths[i];
  }
  return lengths.length - 1;
}

// The clip a drone shows at `time`, and its cycles in, or null.
export function droneClip(list, strike, time) {
  if (strike == null || time < strike + list[0].offset || time >= strike + gone) return null;
  const clip = list.findLast((c) => time >= strike + c.offset);
  return { clip, cycles: (time - strike - clip.offset) * 30 };
}

export function drawObjects(scene, queue, s, time) {
  const objects = scene.objects;
  if (!objects) return;
  for (const side of ["west", "east"]) {
    const plinth = objects.plinths[side].get(s.plinths?.[side] ?? 45605);
    if (plinth) queue.commands.push(...plinth.cachedLocMeshes);
    const shown = droneClip(objects.drones[side], s.droneStrikes?.[side], time);
    if (!shown) continue;
    const { clip, cycles } = shown;
    const frame = frameAt(clip.lengths, cycles, clip.loop);
    for (const frames of clip.renderer.animatedLocFrameMeshes.values())
      for (const command of frames[frame] ?? frames[0] ?? []) queue.commands.push(command);
  }
}
