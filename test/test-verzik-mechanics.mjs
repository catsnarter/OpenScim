// Edge cases for Verzik that the scripted kills don't guarantee.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { registry } = await loadEnvironment();
const { isArenaTileWalkable } = await import("../client/engine/arena.js");
const { computePlayerStepToTile } = await import("../client/engine/playerMovement.js");

function room(phase) {
  const fight = registry.factories.get("verzik")();
  fight.startPhase = phase;
  fight.reset({ encounterSeed: 7 });
  const boss = fight.boss(phase);
  const npcs = new Map([[boss.id, boss]]);
  const players = ["player", "player:1"].map((id) => ({ id, alive: true, equipment: {}, position: [32, 19] }));
  const events = [];
  const context = {
    players,
    world: { getNpc: (id) => npcs.get(id) },
    tickEvents: { emit: (event) => events.push(event) },
    spawnNpc: (actor) => npcs.set(actor.id, actor),
    despawnNpc: (id) => npcs.delete(id),
    teleportPlayer: (position, facing, id) => { players.find((player) => player.id === id).position = [...position]; },
  };
  fight.context = context;
  return { fight, boss, context, players, npcs, events };
}

// WIKI: Maximum damage cap. Rolls at or below the cap stand. Larger hits can
// reroll all the way down to zero. The Dawnbringer ignores both limits.
{
  const { fight, boss } = room("p1");
  for (const [style, cap] of [["melee", 10], ["range", 3], ["magic", 3]]) {
    const hit = (damage) => fight.playerHit(damage, {}, boss, { style });
    for (let n = 0; n <= cap; n++) assert.equal(hit(n), n);
    const rolls = Array.from({ length: 200 }, () => hit(cap + 1));
    assert.equal(Math.min(...rolls), 0);
    assert.equal(Math.max(...rolls), cap);
  }
  assert.equal(fight.playerHit(15, {}, boss, { style: "magic", weaponId: 22516 }), 15);
}

// OBS: lightning can bounce 9 tiles. The upper bound is inferred.
for (const [distance, bounces] of [[9, true], [10, false]]) {
  const { fight, context, players: [a, b], events } = room("p2");
  b.position = [a.position[0] + distance, a.position[1]];
  fight.lightningLands(context, a.id, 1);
  assert.equal(events.some((event) => event.projectiles?.some((p) => p.target.actorId === b.id)), bounces);
  assert.deepEqual(fight.flush()[0].baseDamage, bounces ? [3, 7] : [0, 48]);
}

// OBS: the south and west pushes, and re-entry before her next attack.
{
  const { fight, context, boss, players: [a, b] } = room("p3");
  fight.arenaSet = true;
  boss.position = [29, 21];
  a.position = [34, 21];
  b.position = [30, 22];
  fight.throwWebsSpecial(boss, context);
  assert.deepEqual(a.position, [32, 20]);
  assert.deepEqual(b.position, [28, 24]);
  assert.equal(boss.untargetable, false);
  fight.now = 30;
  fight.tickPhase3(context);
  assert.equal(isArenaTileWalkable(32, 24), false);
  assert.ok(computePlayerStepToTile(a.position, [32, 28]).stepTiles.every(([x, y]) => y < 21 || x < 29 || x > 35));
  fight.now = 31;
  fight.tickPhase3(context);
  assert.equal(isArenaTileWalkable(32, 24), true);
  assert.deepEqual(computePlayerStepToTile(a.position, [32, 28]).stepTiles[0], [32, 21]);
  fight.throwWebsSpecial(boss, context);
  fight.onNpcDefeated({ npcId: boss.id, tick: fight.now }, context, "encounter-owned");
  assert.equal(isArenaTileWalkable(32, 24), true);
}

// WIKI: Aranea boots protect against a snap once every 8 ticks, individually.
{
  const { fight, context, players: [a, b] } = room("p3");
  a.equipment.boots = b.equipment.boots = 29806;
  const snap = (tick) => {
    fight.now = tick;
    fight.held.clear();
    fight.webs.set("32,19", { id: "web", position: [32, 19], until: tick });
    fight.tickWebs(context);
    assert.equal(fight.moveDisplacedPlayer(a), false);
    return fight.flush().map((hit) => hit.targetPlayerId);
  };
  b.position = [33, 19];
  assert.deepEqual(snap(1), []);
  b.position = [32, 19];
  assert.deepEqual(snap(8), [a.id]);
  assert.deepEqual(snap(9), [b.id]);
  a.equipment.boots = null;
  assert.deepEqual(snap(17), [a.id]);
}

// OBS: a tornado stops on its owner's death and disappears 9 ticks later.
{
  const { fight, context, boss, players: [a], npcs } = room("p3");
  boss.vitals.hp = 500;
  fight.spawnTornado(context, a.id, [32, 20]);
  const [id] = fight.tornadoes.keys();
  a.alive = false;
  fight.processPostTick({ ...context, tick: 10 });
  assert.deepEqual(fight.moveNpc(npcs.get(id), context), []);
  fight.now = 18;
  fight.tickTornadoes(context);
  assert.ok(npcs.has(id));
  fight.now = 19;
  fight.tickTornadoes(context);
  assert.equal(npcs.has(id), false);
  assert.equal(boss.vitals.hp, 500);
  assert.equal(fight.tasks.length, 0);
}
