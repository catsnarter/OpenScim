import assert from 'node:assert/strict'; import {loadEnvironment} from '../tools/determinism/harness.mjs'; const KIND='great_olm';// OBS: player-targeted acid and Deep Burn have a different slope from the orbs and spheres.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  olm.side = "west";
  olm.facing = "mid";
  const player = { id: "player", position: [31, 44], size: 1 };
  for (const [id, slope] of [[1354, 0], [1349, 0], [1339, 5], [1340, 5], [1341, 5], [1343, 5], [1345, 5]]) {
    assert.equal(olm.shotVisual(id, player, 66).slope, slope, `slope of shot ${id}`);
  }

  // OBS: the two pools of one cast can arrive at different times (136 and 86 cycles).
  const tiles = [[36, 44], [30, 48]];
  olm.randomFloorTile = () => tiles.shift();
  olm.floor = olm.newFloor();
  const events = [];
  olm.lifeSiphon({ tick: 10, tickEvents: { emit: (event) => events.push(event) } });
  const visual = events.find((event) => event.type === "inferno_visual");
  assert.deepEqual(visual.projectiles.map((shot) => shot.endDelayCycles), [136, 86]);
  assert.deepEqual(visual.graphics.map((pool) => pool.delayCycles), [136, 86]);
  assert.equal(olm.floor.siphon.at, 18, "the eight-tick damage check stays fixed");
}


