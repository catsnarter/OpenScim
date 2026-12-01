// Moia's rules (client/encounters/moia/), each fought out in the engine on the
// trimmed cache: she comes 3 ticks after the start and her eight binders 6, on
// the route's tiles but its seventh; she throws every 5 ticks, the hit the tick
// after, Protect from Missiles stopping it; after her run she vanishes to another
// side and throws the blade, which lands 6 ticks later (Protect from Magic, as it
// lands, stops it); her smoke infects the player, who coughs 2, 5, 13 and 20 and
// as much prayer, the count starting again when he is cured between coughs; her
// binders walk the route every 15 ticks and strike a player 1 or 2 off; every 30
// ticks she raises more; a binder beside him catches the cough and coughs with him, and with all nine tiles taken she slams instead and
// heals; below 34% she goes, her binders whole and on the ring, and comes back
// in the middle, healed 80 and the middle binder's hitpoints, melee reaching her
// now; her countdown runs out 5 ticks before "Again!" (41 ticks on) in her explosion, 25 a binder; with none
// standing by "Again!", six new on the ring (none on a tile a binder still lies on)
// dead, her binders die 2 ticks later and the fight is won 5 after her;
// her setups are the wiki's (loadouts.js); "Start enraged" enrages her at her first turn. Plain Node with the harness's module
// hooks and the trimmed cache.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { prepareArena, engineModule, objTypeLoader } = await loadEnvironment();
const { moiaDefinition } = await import("../client/encounters/moia/encounter.js");
const { binderRoute, ring, sides, centre } = await import("../client/encounters/moia/ids.js");

// --- the setups ----------------------------------------------------------------
const loadouts = moiaDefinition.descriptor.loadouts;
assert.deepEqual(Object.keys(loadouts), ["max", "recorded", "budget"]);
for (const [key, { inventory, supplies }] of Object.entries(loadouts)) {
  assert.ok(inventory.length <= 28, key);
  assert.ok(supplies.equippedAmmo || supplies.blowpipe, key);
  assert.ok(inventory.includes(10925), `${key}: Sanfew serums, against the cough`);
}
assert.equal(loadouts.max.equipment.weapon, 20997); // WIKI: the Twisted bow before the enrage
assert.equal(loadouts.max.inventory[0], 34715); // WIKI: the Obligator once she is enraged
assert.equal(loadouts.recorded.equipment.weapon, 27610); // OBS: the Venator bow
assert.equal(loadouts.budget.equipment.weapon, 12926); // WIKI: the Toxic blowpipe

// The tile-marker presets: the route's nine tiles numbered in their order, and the ring's eight.
const presets = moiaDefinition.descriptor.tileMarkerPresets;
assert.deepEqual(presets.map(({ id, markers }) => [id, markers.length]), [["moia_binder_route", 9], ["moia_binder_ring", 8]]);
assert.deepEqual(presets[0].markers.map((marker) => marker[3]), ["1", "2", "3", "4", "5", "6", "7", "8", "9"]);

await prepareArena("moia");
const BOSS = "moia";
// The encounter draws its own seed from Math.random as it is made: a seeded one for that, as the harness does.
const seededRandom = (seed) => () => ((seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 2 ** 32);
const fight = ({ seed = 2, equipment = { weapon: 20997 }, ammo = 11212, inventory = [], infiniteHealth = true, startEnraged = false } = {}) => {
  const random = Math.random;
  Math.random = seededRandom(seed);
  try {
    return engineModule.createSimulationEngine({
      encounterConfig: { kind: "moia", mechanics: { infiniteHealth, moiaStartEnraged: startEnraged } },
      objTypeLoader,
      combatSeed: seed,
      inventory: inventory.map((id) => ({ id })),
      equipment,
      combatSupplies: { ...engineModule.createEmptyCombatSupplies(), equippedAmmo: ammo === null ? null : { id: ammo } },
    });
  } finally {
    Math.random = random;
  }
};
const state = (engine) => engine.getEncounterSnapshot().state;
const boss = (engine) => engine.worldState.actors.get(BOSS);
const binders = (engine) => [...engine.worldState.actors.values()].filter((actor) => actor.id.startsWith("moia-binder") && actor.alive && actor.vitals.hp > 0);
const tick = (engine, tile) => engine.advanceTick(tile ?? engine.getState().playerPosition);
const run = (engine, ticks, each = () => {}) => {
  for (let i = 0; i < ticks; i++) {
    each(engine);
    tick(engine);
  }
};
const now = (engine) => engine.worldState.tick;
// Ticks until `done`, at most `most` of them (a won fight stops its ticks).
const until = (engine, done, most = 100) => {
  for (let i = 0; i < most && !done(); i++) tick(engine);
  assert.ok(done(), "waited " + most + " ticks: " + JSON.stringify({ tick: now(engine), outcome: engine.getEncounterOutcome().phase, phase: state(engine).phase, ends: state(engine).countdownEndsAt, hp: boss(engine).vitals.hp }));
};
const hits = (engine, source) => engine.damageHistory.filter((entry) => entry.source === source);
const prayAgainst = (engine, prayer) => engine.player().activePrayer !== prayer && engine.injectAction({ type: "protectionPrayer", prayer });
const said = (engine, text) => engine.getLastTickEvents().some((event) => event.type === "overhead_text" && event.overheadText === text);
// The player stands in the north-east corner, out of the binders' reach as they rise.
const corner = [34, 34];

// --- she comes, her binders rise, her first throw ---------------------------------------------
{
  const engine = fight();
  assert.deepEqual(boss(engine).vitals, { hp: 1900, maxHp: 1900 }); // WIKI: team sizes 1 and 2
  run(engine, 3);
  assert.equal(state(engine).hidden, true);
  run(engine, 1);
  assert.equal(now(engine), 4);
  assert.equal(state(engine).hidden, false);
  assert.deepEqual(boss(engine).position, sides.west);
  run(engine, 3);
  const tiles = binders(engine).map((binder) => binder.position.join()).sort();
  assert.deepEqual(tiles, binderRoute.filter((_, slot) => slot !== 7).map((tile) => tile.join()).sort());
  run(engine, 2);
  assert.equal(now(engine), 9);
  assert.ok(engine.getLastTickEvents().some((event) => event.type === "moia_throw"));
}

// --- Protect from Missiles stops her throws; without it they hit -----------------------------
{
  const prayed = fight();
  run(prayed, 60, (e) => prayAgainst(e, "ProtectRange"));
  const throws = hits(prayed, "Moia").filter((hit) => hit.attackType === "range");
  assert.ok(throws.length >= 8, String(throws.length));
  assert.ok(throws.every((hit) => hit.effectiveDamage === 0));
  const unprayed = fight();
  run(unprayed, 60);
  const landed = hits(unprayed, "Moia").filter((hit) => hit.attackType === "range");
  assert.ok(landed.some((hit) => hit.effectiveDamage > 0) && landed.every((hit) => hit.effectiveDamage <= 32));
}

// --- the blade: she vanishes to another side, it lands 6 ticks after, Protect from Magic as it lands -----
{
  const engine = fight();
  let vanishedAt = null;
  let side = null;
  run(engine, 80, (e) => {
    prayAgainst(e, state(e).bladeLandsAt === now(e) + 1 ? "ProtectMagic" : "ProtectRange");
    if (vanishedAt === null && e.getLastTickEvents().some((event) => event.type === "inferno_visual" && event.animations.some((clip) => clip.clipId === "vanish"))) {
      vanishedAt = now(e);
      side = state(e).side;
    }
  });
  assert.ok(vanishedAt !== null);
  assert.notEqual(side, "west");
  const blades = hits(engine, "Moia").filter((hit) => hit.attackType === "magic");
  assert.ok(blades.length >= 1);
  assert.equal(blades[0].tick, vanishedAt + 1 + 6);
  assert.ok(blades.every((hit) => hit.effectiveDamage === 0));
  assert.deepEqual(boss(engine).position, sides[state(engine).side]);
}

// --- the smoke's cough: 2, 5, 13 and 20, as much prayer; cured between, 2 each time ------------
{
  const coughsOf = (engine) => hits(engine, "Cough").map((hit) => hit.effectiveDamage);
  const engine = fight();
  // Each cough poisons him at the level whose hit is its damage (OBS: varp 102 at 10, 25, 62).
  const levels = [];
  run(engine, 200, (e) => {
    const coughs = hits(e, "Cough").length;
    if (coughs > levels.length) levels.push(e.player().poisonState.poisonVarp);
  });
  assert.deepEqual(levels.slice(0, 3), [10, 25, 62]);
  const ramp = coughsOf(engine).slice(0, 4);
  assert.deepEqual(ramp, [2, 5, 13, 20]); // WIKI, OBS
  assert.ok(engine.player().prayerState.points <= 99 - 40);

  // A binder beside him at a cough catches it, coughs on that tick with him (OBS: 1 binder), and takes 20 (WIKI) a tick later.
  {
    const spread = fight();
    until(spread, () => hits(spread, "Cough").length === 1, 200);
    const binder = binders(spread).find((npc) => !npc.id.endsWith("-8")) ?? binders(spread)[0];
    const beside = [spread.player().position[0] + 1, spread.player().position[1]];
    binder.position = [...beside];
    binder.previousPosition = [...beside];
    const hp = binder.vitals.hp;
    const coughsBefore = state(spread).coughs;
    until(spread, () => state(spread).coughs > coughsBefore, 10);
    assert.ok(spread.getLastTickEvents().some((event) => event.type === "overhead_text" && event.anchor.actorId === binder.id && event.overheadText === "*Cough*"));
    tick(spread);
    assert.equal(binder.vitals.hp, hp - 20);
  }
  const sanfew = 10925;
  const cured = fight({ inventory: [sanfew, sanfew, sanfew, sanfew] });
  let drunk = 0;
  run(cured, 200, (e) => {
    const done = hits(e, "Cough").length;
    if (done > drunk && drunk < 4) e.injectAction({ type: "itemAction", inventoryIndex: drunk++, option: "default" });
  });
  assert.deepEqual(coughsOf(cured).slice(0, 4), [2, 2, 2, 2]);
}

// --- her binders walk the route every 15 ticks; a binder 1 or 2 off strikes; Protect from Melee stops it ----
{
  const engine = fight();
  for (let i = 0; i < 13; i++) tick(engine, corner);
  const before = new Map(binders(engine).map((binder) => [binder.id, binder.position.join()]));
  run(engine, 5);
  for (const binder of binders(engine)) {
    const from = binderRoute.findIndex((tile) => tile.join() === before.get(binder.id));
    assert.deepEqual(binder.position, binderRoute[(from + 1) % binderRoute.length], binder.id);
  }
  // Among them: 33,31 is 2 off three of them.
  const among = [33, 31];
  const prayed = fight();
  for (let i = 0; i < 60; i++) {
    prayAgainst(prayed, "ProtectMelee");
    tick(prayed, among);
  }
  const strikes = hits(prayed, "Undead binder");
  assert.ok(strikes.length > 0);
  assert.ok(strikes.every((hit) => hit.effectiveDamage === 0));
  const unprayed = fight();
  for (let i = 0; i < 60; i++) tick(unprayed, among);
  assert.ok(hits(unprayed, "Undead binder").some((hit) => hit.effectiveDamage > 0 && hit.effectiveDamage <= 22));
}

// --- every 30 ticks she raises; nine standing, she slams and heals instead -----------------------------
{
  const engine = fight();
  run(engine, 23);
  assert.equal(binders(engine).length, 8);
  run(engine, 1);
  assert.equal(binders(engine).length, 9);
  boss(engine).vitals = { ...boss(engine).vitals, hp: 1500 };
  run(engine, 30);
  const slam = hits(engine, "Moia's slam");
  assert.equal(slam.length, 1);
  assert.ok(slam[0].baseDamage >= 30 && slam[0].baseDamage <= 40); // WIKI
  assert.ok(boss(engine).vitals.hp >= 1500 + 30 - 60, String(boss(engine).vitals.hp)); // healed what it dealt, less what she took
  assert.equal(binders(engine).length, 9);
}

// --- a binder killed on the tick before her raise still counts as standing (OBS, 68 of 68 raises) -------------------
{
  // Four of her eight killed (as the engine kills: no longer alive, its body lying until taken out), on the tick
  // before her raise or two ticks before it.
  const raisedAfterKilling = (ticksBefore) => {
    const engine = fight();
    run(engine, 24 - ticksBefore);
    for (const binder of binders(engine).slice(0, 4)) {
      engine.encounter.killBinder(binder, { tick: now(engine), tickEvents: { emit: () => {} } });
      binder.alive = false;
    }
    run(engine, ticksBefore);
    assert.equal(now(engine), 24);
    return binders(engine).length - 4;
  };
  assert.equal(raisedAfterKilling(2), 2); // up to six standing
  assert.equal(raisedAfterKilling(1), 1); // the four just killed count: one at the least
}

// --- the enrage: she goes, her binders whole on the ring, back in the middle healed; melee reaches her now -----
{
  const engine = fight({ equipment: { weapon: 22325 }, ammo: null });
  run(engine, 9, (e) => e.injectAction({ type: "attackTarget", targetId: BOSS }));
  // Melee cannot reach her on her side.
  assert.equal(engine.getEncounterRules().validateAttack("melee_slash", BOSS, {}), false);
  engine.injectAction({ type: "attackTarget", targetId: null });
  engine.setBossHp(600);
  let enragedAt = null;
  for (let i = 0; i < 20 && enragedAt === null; i++) {
    tick(engine);
    if (said(engine, "Cease this futile resistance!")) enragedAt = now(engine);
  }
  assert.ok(enragedAt !== null);
  for (const binder of binders(engine)) binder.vitals = { ...binder.vitals, hp: 50 };
  tick(engine);
  assert.equal(state(engine).hidden, true);
  assert.equal(boss(engine).untargetable, true);
  assert.ok(binders(engine).every((binder) => binder.vitals.hp === 95)); // OBS: whole again
  run(engine, 6);
  const ringTiles = new Set(ring.map((tile) => tile.join()));
  const onRing = binders(engine).filter((binder) => ringTiles.has(binder.position.join())).length;
  const middle = binders(engine).find((binder) => binder.position.join() === "31,31");
  assert.equal(onRing + (middle ? 1 : 0), binders(engine).length);
  const hpBefore = boss(engine).vitals.hp;
  const middleHp = middle?.vitals.hp ?? 0;
  until(engine, () => now(engine) >= enragedAt + 11, 20);
  assert.equal(state(engine).phase, "enraged");
  assert.deepEqual(boss(engine).position, centre);
  // WIKI: the middle binder's hitpoints and 80; OBS: nothing with none there.
  assert.equal(boss(engine).vitals.hp, middle ? Math.min(1900, hpBefore + 80 + middleHp) : hpBefore);
  assert.equal(engine.getEncounterRules().validateAttack("melee_slash", BOSS, {}), null);
  // "Give me your strength" 2 ticks later: the countdown, 41 ticks to "Again!", her explosion 5 before (OBS).
  run(engine, 2);
  assert.ok(said(engine, "Useless corpses... Give me your strength!"));
  assert.equal(state(engine).againAt, now(engine) + 41);
  assert.equal(state(engine).countdownEndsAt, now(engine) + 36);
  // It ends with binders standing: her throw's animation and no throw, a graphic on each binder and on the player, the
  // hit the tick after, 25 each.
  {
    const end = state(engine).countdownEndsAt;
    until(engine, () => now(engine) >= end - 1, 60);
  }
  const standing = binders(engine).length;
  assert.ok(standing > 0);
  tick(engine);
  const graphics = engine.getLastTickEvents().flatMap((event) => event.graphics ?? []).map((graphic) => graphic.spotAnimId);
  assert.equal(graphics.filter((id) => id === 4222).length, standing);
  assert.equal(graphics.filter((id) => id === 4225).length, 1);
  assert.ok(!engine.getLastTickEvents().some((event) => event.type === "moia_throw"));
  assert.equal(hits(engine, "Moia's explosion").length, 0);
  tick(engine);
  const explosion = hits(engine, "Moia's explosion");
  assert.equal(explosion.length, 1);
  assert.equal(explosion[0].baseDamage, 25 * standing);
  assert.ok(engine.getLastTickEvents().some((event) => event.type === "moia_explosion" && event.tiles.length === standing));
  // No throw of hers until 5 ticks after "Again!"; with binders still standing at "Again!", none raised; the next
  // countdown 2 shorter.
  const binderCount = binders(engine).length;
  {
    const again = state(engine).againAt;
    for (let i = 0; i < 10 && now(engine) < again + 4; i++) {
      tick(engine);
      assert.ok(!engine.getLastTickEvents().some((event) => event.type === "moia_throw"), "a throw at " + now(engine));
    }
  }
  assert.equal(binders(engine).length, binderCount);
  assert.equal(state(engine).againAt, now(engine) - 4 + 39);
  assert.equal(state(engine).countdownEndsAt, now(engine) - 4 + 34);
  tick(engine);
  assert.ok(engine.getLastTickEvents().some((event) => event.type === "moia_throw"));
  // None standing: six new on the ring at "Again!", and her explosion hits nothing.
  for (const binder of binders(engine)) binder.vitals = { ...binder.vitals, hp: 0 };
  run(engine, 12);
  {
    const again = state(engine).againAt;
    until(engine, () => now(engine) >= again, 60);
  }
  assert.ok(said(engine, "Again!"));
  assert.equal(hits(engine, "Moia's explosion").length, 1);
  assert.equal(binders(engine).length, 6);
  assert.ok(binders(engine).every((binder) => ringTiles.has(binder.position.join())));
  // A binder killed 2 ticks before "Again!" still lies on its ring tile: none raised on it (OBS, 2 of 2).
  {
    const again = state(engine).againAt;
    until(engine, () => now(engine) >= again - 3, 60);
    const last = binders(engine);
    for (const binder of last) engine.encounter.killBinder(binder, { tick: now(engine), tickEvents: { emit: () => {} } });
    const lying = last.map((actor) => actor.position.join());
    tick(engine);
    assert.equal(binders(engine).length, 0);
    assert.ok(lying.some((tile) => ringTiles.has(tile)));
    until(engine, () => now(engine) >= again, 10);
    assert.ok(said(engine, "Again!"));
    const raised = binders(engine);
    assert.ok(raised.length >= 6 - lying.length && raised.length <= 6, String(raised.length));
    assert.ok(raised.every((binder) => !lying.includes(binder.position.join())));
  }

  // --- her death: "Hmph!", her binders die 2 ticks later, the fight won 5 after her ----------------------
  engine.setBossHp(1);
  let diedAt = null;
  for (let i = 0; i < 30 && diedAt === null; i++) {
    if (engine.player().attackTarget !== BOSS) engine.injectAction({ type: "attackTarget", targetId: BOSS });
    tick(engine, [33, 31]);
    if (said(engine, "Hmph!")) diedAt = now(engine);
  }
  assert.ok(diedAt !== null);
  run(engine, 2);
  assert.equal(binders(engine).length, 0);
  run(engine, 3);
  assert.equal(engine.getEncounterOutcome().phase, "victory");
}

// --- practice: "Start enraged" -- her first turn is the enrage, the binders she raised going to the ring ---------
{
  const engine = fight({ startEnraged: true });
  assert.deepEqual(moiaDefinition.controls.mechanicsToggles.map(({ key }) => key), ["moiaStartEnraged"]);
  let enragedAt = null;
  for (let i = 0; i < 12 && enragedAt === null; i++) {
    tick(engine);
    if (said(engine, "Cease this futile resistance!")) enragedAt = now(engine);
  }
  assert.equal(enragedAt, 9); // her first turn, 8 ticks after the start
  assert.equal(boss(engine).vitals.hp, 645);
  until(engine, () => state(engine).phase === "enraged", 15);
  assert.deepEqual(boss(engine).position, centre);
  // Enraged, four throws before her first blade (OBS, 11 of 11).
  const kinds = [];
  for (let i = 0; i < 40 && !kinds.includes("blade"); i++) {
    tick(engine);
    for (const event of engine.getLastTickEvents()) if (event.type === "moia_throw") kinds.push(event.blade ? "blade" : "throw");
  }
  assert.deepEqual(kinds, ["throw", "throw", "throw", "throw", "blade"]);
}

console.log("moia rules: ok");
process.exit(0);
