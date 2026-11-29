// Ocellus's rules (client/encounters/ocellus/), his first phase, each fought out
// in the engine on the trimmed cache: he starts with his line, his fighting form
// and, 4 ticks later, sets off with Protect from Melee, a tile a tick, an attack
// every 5 ticks (Protect from Magic stops the orange, Protect from Missiles the
// blue); in the quadrant he drops his prayer and gathers seven cracks, whose
// tiles are the recordings'; a crack blocked hurts the player 3 to 5, one missed
// heals Ocellus; his slam hurts a player within 2 tiles of his edge, not one at
// 3; a third of his shield gone, he charges, teleports to the centre and turns
// clockwise through four rounds, then releases one blow for a centre blocked and
// eight for one missed; his shield gone, he breaks and the phase ends; the room
// is his plane 1's floor; his setups are the wiki's (loadouts.js).
// Plain Node with the harness's module hooks and the trimmed cache.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { prepareArena, engineModule, objTypeLoader } = await loadEnvironment();
const { ocellusDefinition, quadrantCrack, centreCrack } = await import("../client/encounters/ocellus/encounter.js");
const { quadrants, isFloor } = await import("../client/encounters/ocellus/ids.js");
const { setLanes, inLanes, gapPatterns, quadrantOf } = await import("../client/encounters/ocellus/bladePhase.js");

// --- the setups ----------------------------------------------------------------
const loadouts = ocellusDefinition.descriptor.loadouts;
assert.deepEqual(Object.keys(loadouts), ["max", "recorded", "budget"]);
for (const [key, { inventory }] of Object.entries(loadouts)) assert.ok(inventory.length <= 28, key);
assert.equal(loadouts.max.equipment.weapon, 34681); // WIKI: the Ascension crossbows
assert.equal(loadouts.max.inventory[0], 34715); // WIKI: the Obligator, for his gathering
assert.equal(loadouts.max.inventory.length, 28);

// --- his cracks are the recordings' ---------------------------------------------
// OBS (REC: outside.wiki/vaerric/fight/4s6ZkBsFJJ86HEwjhtL6lw, ticks 15 to 32): in the north-west quadrant, his
// middle row from the east, the diagonal to his inner corner, the two beside it, his middle column from the south.
const tiles = (crack) => crack.tiles.map((tile) => tile.join()).join(" ");
const nw = quadrants.northWest;
assert.equal(tiles(quadrantCrack(nw.position, nw.inward, "row")), "34,47 33,47 32,47 31,47 30,47 29,47 28,47 27,47");
assert.equal(tiles(quadrantCrack(nw.position, nw.inward, "diagonal")), "34,38 33,39 32,40 31,41 30,42 29,43 28,44 27,45");
assert.equal(tiles(quadrantCrack(nw.position, nw.inward, "diagonalInner")), "33,38 32,39 31,40 30,41 29,42 28,43 27,44 26,45");
assert.equal(tiles(quadrantCrack(nw.position, nw.inward, "diagonalOuter")), "34,39 33,40 32,41 31,42 30,43 29,44 28,45 27,46");
assert.equal(tiles(quadrantCrack(nw.position, nw.inward, "column")), "25,38 25,39 25,40 25,41 25,42 25,43 25,44 25,45");
// OBS (REC, 21 of 152): the row and the column a tile toward the room's inside.
assert.equal(tiles(quadrantCrack(nw.position, nw.inward, "rowInner")), "34,46 33,46 32,46 31,46 30,46 29,46 28,46 27,46");
assert.equal(tiles(quadrantCrack(nw.position, nw.inward, "columnInner")), "26,38 26,39 26,40 26,41 26,42 26,43 26,44 26,45");
assert.deepEqual(quadrantCrack(nw.position, nw.inward, "row").flow, [-1, 0]);
// OBS (REC, ticks 81 to 111): the centre's rounds, facing west, north, east, south: each from its front corners.
assert.equal(tiles(centreCrack([-1, 0], "left")), "24,35 25,36 26,37 27,38 28,39 29,40");
assert.equal(tiles(centreCrack([-1, 0], "right")), "24,47 25,46 26,45 27,44 28,43 29,42");
assert.equal(tiles(centreCrack([0, 1], "left")), "25,48 26,47 27,46 28,45 29,44 30,43");
assert.equal(tiles(centreCrack([0, 1], "right")), "37,48 36,47 35,46 34,45 33,44 32,43");
assert.equal(tiles(centreCrack([1, 0], "left")), "38,47 37,46 36,45 35,44 34,43 33,42");
assert.equal(tiles(centreCrack([0, -1], "right")), "25,34 26,35 27,36 28,37 29,38 30,39");
// OBS (REC): the floor of plane 1, an octagon.
assert.ok(isFloor([31, 41]) && isFloor([19, 41]) && isFloor([31, 52]) && !isFloor([19, 52]) && !isFloor([44, 41]));

await prepareArena("ocellus");
const BOSS = "ocellus";
// The encounter draws its own seed from Math.random as it is made: a seeded one for that, as the harness does.
const seededRandom = (seed) => () => ((seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 2 ** 32);
const fight = ({ seed = 2, ...rest } = {}) => {
  const random = Math.random;
  Math.random = seededRandom(seed);
  try {
    return makeFight({ seed, ...rest });
  } finally {
    Math.random = random;
  }
};
const makeFight = ({ equipment = { weapon: 20997 }, ammo = 11212, seed = 2 } = {}) =>
  engineModule.createSimulationEngine({
    encounterConfig: { kind: "ocellus", mechanics: { infiniteHealth: true } },
    objTypeLoader,
    combatSeed: seed,
    inventory: [],
    equipment,
    combatSupplies: { ...engineModule.createEmptyCombatSupplies(), equippedAmmo: ammo === null ? null : { id: ammo } },
  });
const state = (engine) => engine.getEncounterSnapshot().state;
const boss = (engine) => engine.worldState.actors.get(BOSS);
const tick = (engine, tile) => engine.advanceTick(tile ?? engine.getState().playerPosition);
const run = (engine, ticks, each = () => {}) => {
  for (let i = 0; i < ticks; i++) {
    each(engine);
    tick(engine);
  }
};
const until = (engine, done, limit = 400, each = () => {}) => {
  for (let i = 0; i < limit && !done(engine); i++) {
    each(engine);
    tick(engine);
  }
  assert.ok(done(engine), "never came");
};
const said = (engine, text) => engine.getLastTickEvents().some((event) => event.type === "overhead_text" && event.overheadText === text);
const hits = (engine, source, from = 0) => engine.damageHistory.filter((entry) => entry.source === source && entry.tick >= from);

// --- the start, and his travel ---------------------------------------------------------
{
  const engine = fight();
  assert.equal(state(engine).phase, "dormant");
  assert.equal(boss(engine).untargetable, true);
  let started = false;
  run(engine, 2, (e) => (started ||= said(e, "Now... ascension...")));
  started ||= said(engine, "Now... ascension...");
  assert.ok(started); // OBS (REC, 6 of 6)
  assert.equal(boss(engine).npcTypeId, 16674); // OBS (REC): his fighting form
  assert.deepEqual(boss(engine).vitals, { hp: 2500, maxHp: 2500 }); // WIKI: phase 1, team size 1
  assert.deepEqual(engine.getState().npcs.find((npc) => npc.id === BOSS).shieldBar, { ratio: 1, value: 2500, max: 2500 });
  until(engine, (e) => state(e).phase === "travel");
  assert.equal(engine.worldState.tick, 5); // OBS (REC, 6 of 6): 4 ticks after the start
  const rules = engine.encounter.getEngineRules();
  // WIKI: Protect from Melee as he travels; drawn over him.
  run(engine, 1);
  assert.deepEqual(boss(engine).overheadPrayers, ["melee"]);
  assert.equal(rules.isPlayerAttackProtected("melee", boss(engine)), true);
  assert.equal(rules.isPlayerAttackProtected("range", boss(engine)), false);
  // A tile a tick toward his quadrant: OBS (REC, 4s6ZkB and ZpDI5R) from his start, 3 tiles north, then
  // diagonally to the north-west or north-east.
  const destination = quadrants[state(engine).heading].position;
  const path = [boss(engine).position.join()];
  until(engine, (e) => state(e).phase === "gather", 40, (e) => path.at(-1) !== boss(e).position.join() && path.push(boss(e).position.join()));
  if (path.at(-1) !== boss(engine).position.join()) path.push(boss(engine).position.join());
  const side = destination[0] < 30 ? -1 : 1;
  const expected = ["30,37", "30,38", "30,39", "30,40", ...[1, 2, 3, 4, 5, 6].map((k) => `${30 + side * k},${40 + k}`)];
  assert.ok(path.length >= 5);
  assert.deepEqual(path, expected.slice(-path.length));
  assert.deepEqual(boss(engine).position, destination);
  tick(engine);
  assert.equal(boss(engine).overheadPrayers, undefined); // WIKI: he drops it to gather
  assert.equal(rules.isPlayerAttackProtected("melee", boss(engine)), false);
}

// --- his attacks: the orange through Protect from Magic, the blue through Protect from Missiles ----------------
{
  const attacks = (prayer) => {
    const engine = fight({ seed: 6 });
    let travelled = 0;
    for (let i = 0; i < 600 && travelled < 400; i++) {
      if (prayer && engine.player().activePrayer !== prayer) engine.injectAction({ type: "protectionPrayer", prayer });
      tick(engine);
      travelled++;
    }
    return hits(engine, "Ocellus");
  };
  const open = attacks(null);
  assert.ok(open.some(({ attackType }) => attackType === "magic") && open.some(({ attackType }) => attackType === "range"));
  assert.ok(Math.max(...open.map(({ effectiveDamage }) => effectiveDamage)) <= 36); // WIKI
  assert.ok(open.some(({ effectiveDamage }) => effectiveDamage > 0));
  // OBS (REC): streaky, the same style again 39 times in 57.
  const styles = [...attacks(null), ...attacks("ProtectMagic"), ...attacks("ProtectRange")].map(({ attackType }) => attackType);
  const again = styles.slice(1).filter((style, i) => style === styles[i]).length / (styles.length - 1);
  assert.ok(again > 0.55 && again < 0.85, String(again));
  const magic = attacks("ProtectMagic");
  assert.ok(magic.filter(({ attackType }) => attackType === "magic").every(({ effectiveDamage }) => effectiveDamage === 0));
  const range = attacks("ProtectRange");
  assert.ok(range.filter(({ attackType }) => attackType === "range").every(({ effectiveDamage }) => effectiveDamage === 0));
}

// --- a quadrant: seven cracks, a crack blocked hurts 3 to 5, one missed heals him; the slam ----------------------
{
  // He stands far off: every crack missed, each heals him 2; the slam out of reach.
  const engine = fight();
  until(engine, (e) => state(e).phase === "gather");
  const start = engine.worldState.tick;
  let telegraphs = 0;
  until(engine, (e) => state(e).phase === "travel", 30, (e) => (telegraphs += e.getLastTickEvents().filter((event) => event.type === "ocellus_crack_telegraph").length));
  assert.equal(state(engine).unblocked, 7);
  assert.equal(boss(engine).vitals.hp, 2500); // heals stop at his maximum
  assert.equal(hits(engine, "Slam", start).length, 0);
  assert.ok(telegraphs >= 6);
}
{
  // Standing on each crack's near end as it strikes, then 2 tiles out before the slam: seven blocks, 3 to 5 each,
  // no slam. Then on the next quadrant, he stays beside him: the slam lands, 25 to 35.
  const engine = fight();
  until(engine, (e) => state(e).phase === "gather");
  const bossTile = [...boss(engine).position];
  const start = engine.worldState.tick;
  for (let i = 0; i < 25 && state(engine).phase !== "travel"; i++) {
    const next = state(engine).cracks.find(({ inTicks }) => inTicks >= 2);
    let goal = next ? next.tiles[next.tiles.length - 1] : null;
    if (!next && state(engine).phase === "gather") {
      const [px, py] = engine.player().position;
      goal = [px + Math.sign(px - bossTile[0] - 1) * 2, py + Math.sign(py - bossTile[1] - 1) * 2];
    }
    tick(engine, goal ?? undefined);
  }
  const blocks = hits(engine, "Crack", start);
  assert.ok(state(engine).blocked >= 6, JSON.stringify(state(engine)));
  assert.ok(blocks.every(({ effectiveDamage }) => effectiveDamage >= 3 && effectiveDamage <= 5));
  assert.equal(hits(engine, "Slam", start).length, 0);
  // The next quadrant: he waits beside it.
  until(engine, (e) => state(e).phase === "gather");
  const here = boss(engine).position;
  const beside = [here[0] + 3, here[1] + 1];
  const slamFrom = engine.worldState.tick;
  for (let i = 0; i < 25 && state(engine).phase !== "travel"; i++) tick(engine, beside);
  const slams = hits(engine, "Slam", slamFrom);
  assert.equal(slams.length, 1);
  assert.ok(slams[0].effectiveDamage >= 25 && slams[0].effectiveDamage <= 35);
}

// --- the centre: a third of the shield gone, the charge, the teleport, four rounds clockwise, the release -----------
{
  const engine = fight();
  run(engine, 2);
  engine.setBossHp(1600);
  until(engine, (e) => state(e).phase === "charge");
  const charged = engine.worldState.tick;
  until(engine, (e) => boss(e).position[0] === 30 && boss(e).position[1] === 40);
  assert.equal(engine.worldState.tick - charged, 4); // OBS (REC): 4 ticks
  const facings = [];
  until(engine, (e) => state(e).release !== null, 80, (e) => {
    if (state(e).phase === "centre" && facings.at(-1) !== boss(e).facing) facings.push(boss(e).facing);
  });
  // OBS (REC): first his front-left toward the south-west, then clockwise: west, north, east, south.
  assert.deepEqual(facings, [512, 1024, 1536, 0]);
  // Every crack missed: "Embrace... annihilation...", eight blows of 17 to 19.
  assert.equal(state(engine).release, "Embrace... annihilation...");
  const released = engine.worldState.tick;
  run(engine, 4);
  const blows = hits(engine, "Release", released);
  assert.equal(blows.length, 8);
  assert.ok(blows.every(({ effectiveDamage }) => effectiveDamage >= 17 && effectiveDamage <= 19));
  // He sets off again, to the quadrant he was heading for.
  until(engine, (e) => state(e).phase === "travel", 20);
  assert.equal(state(engine).centresDone, 1);
}

// --- his shield gone: he breaks, and 7 ticks later his second phase starts ------------------------------------------
const BLADE = "ocellus-blade";
const toBlade = (engine) => {
  until(engine, (e) => state(e).phase === "travel");
  engine.setBossHp(1);
  let heard = false;
  until(engine, (e) => state(e).phase === "broken", 60, (e) => {
    if (e.player().attackTarget !== BOSS && state(e).shield > 0) e.injectAction({ type: "attackTarget", targetId: BOSS });
    heard ||= said(e, "You... will disappear...");
  });
  return heard;
};
{
  const engine = fight();
  assert.ok(toBlade(engine));
  assert.equal(state(engine).shield, 0);
  assert.equal(boss(engine).untargetable, true);
  assert.deepEqual(boss(engine).position, [30, 40]); // OBS (REC): he breaks in the centre
  assert.equal(engine.getEncounterOutcome().phase, "active");
  const broke = engine.worldState.tick;
  until(engine, (e) => state(e).phase === "blade", 10);
  assert.equal(engine.worldState.tick - broke, 7); // OBS (REC, 6 of 6)
  assert.equal(boss(engine).npcTypeId, 16675);
  assert.deepEqual(boss(engine).vitals, { hp: 5250, maxHp: 5250 }); // WIKI: phases 2 to 4, team size 1
  assert.equal(boss(engine).untargetable, true); // CACHE: no "Attack"
  // OBS (REC, 6 of 6): "Your time... comes..." and the Blade, 7 ticks in.
  let heard = false;
  until(engine, (e) => Boolean(e.worldState.actors.get(BLADE)), 10, (e) => (heard ||= said(e, "Your time... comes...")));
  heard ||= said(engine, "Your time... comes...");
  assert.ok(heard);
  // Its hits are stored and it does not die; as the first orange portal opens, half reaches him.
  const blade = engine.worldState.actors.get(BLADE);
  assert.deepEqual(blade.vitals, { hp: 1000, maxHp: 1000 });
  const rules = engine.encounter.getEngineRules();
  assert.equal(rules.playerDamageOnNpc(1500, { target: blade, attack: {} }), 1500);
  assert.equal(state(engine).blade.stored, 1500);
  until(engine, (e) => state(e).blade.stored === 0, 60);
  assert.equal(boss(engine).vitals.hp, 5250 - 750);
}

// --- the portals' lanes ----------------------------------------------------------------------------------------------
{
  // OBS (REC: outside.wiki/vaerric/fight/4s6ZkBsFJJ86HEwjhtL6lw, its first set): in the south-west, the vertical border's
  // third portal (31,36) and the horizontal border's third (26,41) closed; the recorder stood on 25,35, in the gap.
  const lanes = setLanes("southWest", gapPatterns[0][0]);
  assert.equal(lanes.length, 10);
  for (const tile of [[25, 35], [26, 35], [25, 36], [26, 36]]) assert.equal(inLanes("southWest", lanes, tile), false, tile.join());
  for (const tile of [[25, 37], [27, 35], [22, 30], [31, 35], [28, 41]]) assert.equal(inLanes("southWest", lanes, tile), true, tile.join());
  assert.equal(inLanes("southWest", lanes, [25, 47]), false); // another quadrant
  // OBS (REC): three patterns of five sets.
  assert.equal(gapPatterns.length, 3);
  assert.ok(gapPatterns.every((pattern) => pattern.length === 5));
}
{
  // Standing still in a lane: hit, 20 to 25. In the gap: never.
  const stand = (pick) => {
    const engine = fight({ seed: 7 });
    toBlade(engine);
    until(engine, (e) => state(e).blade.nextLanes !== null, 40);
    const { quadrant, lanes } = state(engine).blade.nextLanes;
    const tile = pick(quadrant, lanes);
    const from = engine.worldState.tick;
    for (let i = 0; i < 12; i++) tick(engine, tile);
    return hits(engine, "Portal", from);
  };
  const inside = stand((quadrant, lanes) => {
    for (let x = 20; x < 43; x++) for (let y = 30; y < 52; y++) if (isFloor([x, y]) && inLanes(quadrant, lanes, [x, y]) && x !== 31 && y !== 41) return [x, y];
  });
  assert.ok(inside.length >= 1);
  assert.ok(inside.every(({ effectiveDamage }) => effectiveDamage >= 20 && effectiveDamage <= 25));
  const gap = stand((quadrant, lanes) => {
    for (let x = 20; x < 43; x++) for (let y = 30; y < 52; y++) if (isFloor([x, y]) && !inLanes(quadrant, lanes, [x, y]) && quadrantOf([x, y]) === quadrant) return [x, y];
  });
  assert.ok(gap.length <= inside.length);
}

// --- the orange portal, and the end --------------------------------------------------------------------------------
{
  const engine = fight();
  toBlade(engine);
  // Waiting in the middle of the south-east quadrant, where its orange portal opens near.
  until(engine, (e) => state(e).blade.orangePortal !== null, 80, (e) => tick(e, [37, 36]));
  const { orangePortal, quadrant } = state(engine).blade;
  until(engine, (e) => state(e).blade.orangePortal === null, 12, (e) => tick(e, orangePortal));
  // OBS (REC): to the next quadrant clockwise.
  const next = { southWest: "northWest", northWest: "northEast", northEast: "southEast", southEast: "southWest" };
  assert.equal(quadrantOf(engine.player().position), next[quadrant]);
  // OBS (REC, 6 of 6): "This... is enough...", and his third form 116 ticks in: the fight ends here.
  until(engine, (e) => state(e).phase === "thirdForm", 120);
  assert.equal(boss(engine).npcTypeId, 16677);
  assert.equal(engine.worldState.actors.get(BLADE), undefined);
  run(engine, 2);
  assert.equal(engine.getEncounterOutcome().phase, "victory");
}

console.log("ocellus rules: ok");
