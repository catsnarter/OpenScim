import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/fixture.mjs";
import { createCommandRunner, stateHash } from "../client/engine/commands.js";

// A player the encounter moves (context.teleportPlayer) does not walk on to the tile clicked before it: he stands
// where he was put until the next click (SimulationEngine.js, dropWalkTarget, with its source). Both players of
// fixture/thrown-while-walking, in the harness (the application's way), in a replay and in lockstep.
const scenario = scenarios.find(({ name }) => name === "fixture/thrown-while-walking");
const ids = ["player", "player:1"];
const at = { player: [], "player:1": [] };
const tileOf = (engine, id) => engine.worldState.actors.get(id).position.join(",");
let checked = false;

const run = await runScenario(scenario, {
  onTick(tick, engine) {
    for (const id of ids) at[id][tick] = tileOf(engine, id);
  },
  onRecorded({ engine: live, frames, rebuild }) {
    // Lockstep: the same inputs as commands.
    const engine = rebuild(0);
    const runner = createCommandRunner(engine);
    for (let tick = 1; tick <= scenario.ticks; tick++) {
      const commands = frames[tick].actions.map((action) => ({ playerId: "player", type: "action", action }));
      if ([1, 7, 14].includes(tick)) commands.push({ playerId: "player", type: "walk", tile: [24, 37] }, { playerId: "player:1", type: "walk", tile: [39, 37] });
      runner.tick(commands);
    }
    assert.equal(stateHash(engine), stateHash(live), "lockstep ends as the harness does");
    // A replay rebuilt on any tick, the thrown ones too, stands where the run did.
    for (let tick = 1; tick <= scenario.ticks; tick++) {
      const rebuilt = rebuild(tick);
      for (const id of ids) assert.equal(tileOf(rebuilt, id), at[id][tick], `${id} on tick ${tick} of the replay`);
      assert.equal(rebuilt.isWalkTargetDropped(), [3, 5, 10].includes(tick), `the clicked tile is dropped on tick ${tick}`);
    }
    checked = true;
  },
});
assert.ok(checked);
for (const [id, before, standing, after] of [["player", "31,38", "32,37", "31,39"], ["player:1", "33,38", "34,37", "33,39"]]) {
  assert.notEqual(at[id][2], at[id][0], `${id} walks before he is thrown`);
  for (const tick of [3, 4]) assert.equal(at[id][tick], before, `${id} stands where he was thrown on tick ${tick}`);
  for (const tick of [5, 6]) assert.equal(at[id][tick], standing, `${id}, thrown as he stood, does not step back on tick ${tick}`);
  assert.notEqual(at[id][7], standing, `${id} walks again on a click`);
  for (const tick of [10, 11, 12, 13]) assert.equal(at[id][tick], after, `${id} stands where he was thrown on tick ${tick}`);
  assert.notEqual(at[id][14], after, `${id} walks again on the same tile clicked again`);
}
assert.ok(run.replayMatches, JSON.stringify(run.replayDifference));
console.log("teleport drops the walk ok");
