// Moia (https://oldschool.runescape.wiki/w/Moia), a boss of The Fractured
// Archive raid ("TFA"): one of the two choices for its third room, a
// necromancer with her Undead binders. Solo: the raid's 2-player minimum
// scale (WIKI: the same for team sizes 1 and 2), 1,900 hitpoints.
//
// She stands off the room's floor, on one of its sides, and on a beat of 5 ticks:
// - throws at the player, a ranged attack that lands the tick after (up to 32;
//   Protect from Missiles stops it), three or four times; then a special, in
//   turn: she vanishes and comes back on another side, throwing a dark blue blade
//   that drifts to the player and lands 6 ticks later (up to 44; Protect from
//   Magic stops it), her next throw landing just before it; again; then her smoke
//   spell: the player is infected and coughs four times, 8 ticks apart (2, 5, 13
//   and 20, and as much prayer; cured of its poison between two coughs, it starts
//   again from 2). A cough infects a binder beside him, and a binder's him.
// - Her binders walk a route of nine tiles, each to the next every 15 ticks, and
//   strike a player 1 or 2 tiles off (up to 22; Protect from Melee stops it). Every 30 ticks she raises more; with all
//   nine tiles taken she slams the room instead and heals.
// - Below 34% of her hitpoints: "Cease this futile resistance!". She is gone for
//   10 ticks, her binders healed and walked to a ring round the middle; she comes
//   back in the middle, healing what the binder under her had and 80 more, and
//   from then on can be hit with melee. A countdown (41 ticks to "Again!", 2 fewer
//   each time): 5 ticks before its "Again!" she explodes for 25 for each binder
//   left; with none left by "Again!", she raises six more. Her blades no longer
//   need her to vanish.
//
// Sources: WIKI Moia, Undead_binder and The_Fractured_Archive/Strategies (read
// 2026-11-29). OBS (REC): the first recording of the game with Moia,
// outside.wiki/sendtherapy/fight/ajJJnsqeCxpOj-7OS8o8zQ, a raid of four players on
// 2026-11-27 (her room from tick 531 to 815, read tick by tick: ids, tiles, the
// beat, her specials, the binders' route, raising, ring and death, the smoke's
// coughs). OBS (RECS): it and ten more of her room, read on 2026-12-01 for the
// timings, raises, ring sets and countdowns: outside.wiki/vaerric/fight/
// bp4f8KmYqjsRgGBgkwxa3Q, 4s6ZkBsFJJ86HEwjhtL6lw, 6V1pT3z-dWB-HjUrDE8knA and three
// more of 27 and 28 November (the last saved as fight.jsonl), _0zWUZEWxAsWhzxqBU9Obg,
// SwUF-qROjEIRdFDG-Hvsjg, WUMKrx8FIkr9F32bTFm04A, 0_pia19dWs-B_H2VtTAigQ and
// V-MGWgKUgkx1wl4eBFz4MQ of 1 December, and outside.wiki/sburb/fight/
// UV0R_qgP1joM_F9P72cpAw of 21 November: four duos, four trios, three of four
// players, ten kills and a wipe, none solo. Where they settle nothing the wiki's
// number is used, or the line says inferred. Where they differ the recordings win
// and the line says so. She and her binders are not in the monster table: their
// stats are the wiki's infoboxes.
//
// Left out:
// - The binders' shove of a player under one as it strikes another (WIKI): solo there is no other.
// - The binders' rule that every ranged and magic attack on them hits, rolling
//   from 3 or 4 below the max (WIKI, two pages giving two numbers, one marked
//   "confirmation needed"): the damage hook has no max hit to roll from (a seam).
// - Her 80% air weakness (the engine applies none for any monster: #199).
// - Venom turning to poison on her (WIKI).
import { createSeededRandom } from "../../engine/random.js";
import { defineNpc, NpcDefinitionRegistry } from "../shared/npcDefinitions.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget, faceActorToward, healNpc } from "../shared/npcHelpers.js";
import { emitInfernoNpcAttack, emitInfernoVisual } from "../inferno/events.js";
import {
  npcTypeIds, spotAnims, mapSquare, bossSize, sides, centre, playerStart, binderRoute, firstBinderRoute, centreSlot, ring, routeToRing,
  chebyshev, centreOf,
} from "./ids.js";
import { moiaLoadouts } from "./loadouts.js";

export const moiaKind = "moia";
export const moiaMapSquare = mapSquare;
export const bossActorId = "moia";
// A setup choice for practice: the fight starts with her just under 34%, so that she enrages at her first turn, her
// first binders walking to the ring.
export const startEnragedKey = "moiaStartEnraged";

const hitpoints = 1900; // WIKI: team sizes 1 and 2. OBS (REC): 3,462 dealt to her by four, healed a little (WIKI 3,550 for 4)
const binderHitpoints = 95; // WIKI: team sizes 1 and 2
const enrageBelow = 0.34; // WIKI: "below 34% health"; OBS (REC): her bar at 34 of 100 on the tick before
const startTick = 1; // inferred: the fight starts as its countdown ends ("Challenge started")
const appearTicks = 3; // OBS (RECS, 11 of 11): she comes 3 ticks after the start
const bindersTicks = 6; // OBS (RECS, 11 of 11): her eight binders rise 6 ticks after the start
const firstAttackTicks = 8; // OBS (RECS, 11 of 11): her first throw 8 ticks after the start
const attackSpeed = 5; // WIKI, OBS (REC, 57 of 57; RECS, 386 of the gaps between her attacks, the rest a turn or the enrage)
const runLength = [3, 4]; // WIKI: "after 3-4 ranged attacks"; OBS (RECS, before the enrage): 40 runs of 3, 35 of 4
// OBS (RECS, 11 of 11): her specials, in this turn: two blades, then the smoke (WIKI: "after two magic attacks").
const specials = ["blade", "blade", "smoke"];
const rangedMax = 32; // WIKI infobox
const rangedImpactTicks = 1; // OBS (REC, 49 of 49): the hit the tick after the throw (WIKI: "no projectile delay")
// OBS (REC, 140 projectiles to four players): cycles, heights, slope and the start's offset out from her.
const rangedFlight = { start: 10, end: 30, startHeight: 340, endHeight: 95, slope: 135, offset: 20 };
const bladeMax = 44; // WIKI infobox (Strategies: "up to 45")
const bladeImpactTicks = 6; // OBS (REC, 4 of 4): 6 ticks after she throws it from a side
const enragedBladeImpactTicks = 7; // OBS (REC, 3 of 3): 7 from the middle
const bladeFlight = { start: 15, end: 180, startHeight: 340, endHeight: 95, slope: 150, offset: 100 }; // OBS (REC, 16 of 16), cycles
const enragedBladeFlight = { ...bladeFlight, end: 210 }; // OBS (REC, 16 of 16)
const smokeFlight = { start: 20, end: 120, startHeight: 255, endHeight: 124, slope: 127, offset: 0 }; // OBS (REC, 2 of 2), cycles
const infectTicks = 4; // OBS (REC, 2 of 2): "You are infected!" 4 ticks after the cast, with his first cough
const coughEvery = 8; // WIKI, OBS (REC, 21 coughs)
const coughHitTicks = 1; // OBS (REC, 21 of 21): its splat the tick after
// WIKI: 2, 5, 13 and 20, and the same of prayer; OBS (REC): 2, 5, 13, 20 to an uncured player, 2 to each cough after a cure.
const coughDamage = [2, 5, 13, 20];
const coughs = 4; // WIKI, OBS (REC)
const clearedTicks = 3; // OBS (REC, 2 of 2): "You are no longer infected." 3 ticks after the last cough
// OBS (REC, varp 102, 13 coughs): each cough poisons him ("You have been poisoned!") at the level whose hit is its damage:
// 10, 25 and 62 for 2, 5 and 13 (a poison hits a fifth of its level, rounded up). inferred: 100 for the 20 (OBS (RECS):
// the one cough of 20 recorded, in 6V1pT3z-dWB-HjUrDE8knA, did not poison the player, who was neither poisoned nor
// immune; it was a cough caught from another player, so a poisoning 20 is kept until another is seen).
const coughPoison = [10, 25, 62, 100];
const binderCoughDamage = 20; // WIKI: "20 damage per cycle"
const binderMax = 22; // WIKI
const binderReach = 2; // WIKI: "2-tile attack range (same as halberds)"
const binderSpeed = 5; // WIKI
// OBS (REC): none of the binders just raised struck in its first 6 ticks, with players beside it (4 of 4); one struck
// 4 ticks after it came to its tile (31,33, the player 2 off from the tick after), one a tick after a player came 2
// off. OBS (RECS): 12 binders raised on the route, a player in reach throughout, struck 4 ticks after they came to their
// tile; one struck 7 after it rose, the first tick a player came in reach. inferred: ready 5 ticks after it rises.
const raisedReadyTicks = 5;
const arrivedReadyTicks = 4;
const binderMoveEvery = 15; // OBS (REC, 18 moves): every 15 ticks (WIKI: 10)
const firstBinderMoveTicks = 13; // OBS (REC): their first steps 13 ticks after the start, 7 after they rise
const raiseFirstTicks = 23; // OBS (REC): her first binder raised 23 ticks after the start
const raiseEvery = 30; // WIKI, OBS (RECS, 57 of 57)
// OBS (RECS, 68 of 68 raises, the enrage's among them): she raises up to six standing, one at the least, on the
// route's empty tiles in its order from the first (OBS (REC, 7 of 7)).
const raiseUpTo = 6;
const slamDamage = [30, 40]; // WIKI: with nine standing, she slams instead "for 30-40" and heals what it dealt
// The enrage. OBS (RECS, 11 of 11): her line on her beat; gone the tick after; back 10 ticks later; "Give me your
// strength" 2 after that; her first throw 7 after she came back.
const goneTicks = 1;
const backTicks = 11;
const strengthTicks = 13;
const enragedFirstAttackTicks = 18;
// OBS (RECS, 11 of 11): enraged, four throws before her first blade, whatever her run was as she went. WIKI: no count
// once enraged ("magic attacks as before"); her later runs there stay the wiki's 3-4.
const enragedFirstRun = 4;
// WIKI: the middle binder's hitpoints "plus 80 HP" for a small team. OBS (REC, 1 of 1): with no binder in the middle she
// came back healed nothing (her bar 1,193 as she went, 1,172 after a hit of 21 when back). OBS (RECS): the four teams with
// a binder in the middle killed it before she came back, so its heal is unrecorded.
const comebackHeal = 80;
// OBS (RECS): "Again!" 41, 39 and 37 ticks after each start (WIKI: the countdown 35 ticks, each 2
// shorter). The countdown itself runs out 5 ticks before "Again!" (OBS (REC): her explosion then, before 5 of the 14
// "Again!"s; before the other nine her throw of the tick before was still playing), the new set and her line 5 ticks
// later, and no throw of hers in between (14 of 14).
const countdownFirst = 41;
const countdownShortens = 2;
const countdownLeast = 11; // inferred: the wiki gives no floor
const explosionLead = 5;
// WIKI: "roughly 25 damage per binder present". OBS (REC): one standing, 25 to each of two players; two standing, 37,
// 46 and 50 to three. The hit lands the tick after her animation.
const explosionPerBinder = 25;
const explosionHitTicks = 1;
// OBS (RECS): six binders raised on the ring with 2, 3 and 4 players, on six of its eight tiles (12 of 14
// sets). The other two: a binder killed just before "Again!" still lay on a ring tile, and five were raised, none on its
// tile. inferred: six tiles drawn, a tile with a binder on it (living or dying) left empty.
const binderSet = 6;
// OBS (REC): the ring's binders step to the next tile of it every 11 or 12 ticks, the first time 2 ticks after a set is
// raised and 14 after "Give me your strength"; each set turns the other way, the first counter-clockwise.
const ringStepEvery = 11;
const ringFirstStepRaised = 2;
const ringFirstStepEnraged = 14;
const deathTicks = 5; // OBS (REC): the challenge complete 5 ticks after "Hmph!"
const bindersDieTicks = 2; // OBS (REC, 6 of 6): her binders die 2 ticks after her

// WIKI (Moia infobox).
const bossStats = () => ({
  burnImmunity: null,
  freezeResistance: 100,
  poisonResistance: 0,
  attributes: [],
  levels: { attack: 1, strength: 1, defence: 195, ranged: 200, magic: 350 },
  offensive: { atk: 0, ranged: 350, magic: 300, str: 0, rangedStr: 35, magicStr: 15 },
  defensive: { stab: 20, slash: 110, crush: 15, rangedLight: 60, rangedStandard: 120, rangedHeavy: 140, magic: 30 },
});
const defenceFloor = 117; // WIKI: 60% of 195 (hotfix of 21 October 2026)
// WIKI (Undead binder infobox).
const binderStats = () => ({
  burnImmunity: null,
  freezeResistance: 100,
  poisonResistance: 100,
  attributes: [],
  levels: { attack: 1, strength: 170, defence: 225, ranged: 1, magic: 50 },
  offensive: { atk: 0, ranged: 0, magic: 0, str: 15, rangedStr: 0, magicStr: 0 },
  defensive: { stab: 12, slash: 15, crush: 10, rangedLight: 30, rangedStandard: 90, rangedHeavy: 20, magic: -20 },
});

const bossDefinition = defineNpc({ id: "moia", move: false, tick: ({ actor, context, config }) => config.bossTurn(actor, context) });
const binderDefinition = defineNpc({
  id: "moia-binder",
  move: ({ actor, config }) => config.binderStep(actor),
  tick: ({ actor, context, config }) => config.binderTurn(actor, context),
});

const animations = { idle: null, walk: null, run: null, attack: null, death: null };
const onActor = (spotAnimId, actor, delayCycles = 0, height = 0) => ({ spotAnimId, target: buildActorVisualTarget(actor), height, delayCycles });
const onTile = (spotAnimId, position, delayCycles = 0, height = 0) => ({ spotAnimId, target: { kind: "tile", position: [...position] }, height, delayCycles, onGround: true });
const sign = (value) => (value > 0 ? 1 : value < 0 ? -1 : 0);
// A walk a tile a tick, diagonally while both axes are left (OBS (REC, 52 walks): as the game's NPCs walk).
const walk = (from, to) => {
  const steps = [];
  let [x, y] = from;
  while (x !== to[0] || y !== to[1]) {
    x += sign(to[0] - x);
    y += sign(to[1] - y);
    steps.push([x, y]);
  }
  return steps;
};

class MoiaEncounter {
  kind = moiaKind;
  runStartMechanicsKeys = [startEnragedKey];
  constructor() {
    this.definitions = new NpcDefinitionRegistry([bossDefinition, binderDefinition].map((definition) => definition.register(this)));
    this.reset();
  }
  reset(seeds) {
    this.seed = seeds?.encounterSeed ?? Math.floor(Math.random() * 2 ** 32);
    this.random = createSeededRandom(this.seed);
    this.outcome = { phase: "active" };
    this.startRun();
  }
  startRun() {
    this.now = 0;
    this.tasks = [];
    this.pending = [];
    this.phase = "waiting"; // "waiting" | "fighting" | "away" | "enraged" | "dead"
    this.appeared = false;
    this.side = "west";
    this.nextAt = Infinity;
    this.runLeft = null; // throws left before her next special; drawn as she starts
    this.specialIndex = 0;
    this.binderCount = 0;
    this.binders = new Map(); // id -> { slot, ring, path, infection }
    this.nextRaiseAt = Infinity;
    this.nextBinderMoveAt = Infinity;
    this.infection = null; // { nextCoughAt, coughs, stage }
    this.countdown = null; // { startedAt, endsAt, length }
    this.ringTurn = -1;
    this.nextRingStepAt = Infinity;
    this.bladeLandsAt = null;
  }
  randomInt([low, high]) {
    return low + Math.floor(this.random() * (high - low + 1));
  }
  later(ticks, task) {
    this.tasks.push({ tick: this.now + ticks, task });
  }
  boss(world) {
    return world.getNpc(bossActorId);
  }
  livingBinders(world) {
    return [...this.binders.keys()].map((id) => world.getNpc(id)).filter((npc) => npc?.alive && npc.vitals.hp > 0);
  }

  // --- what the engine always calls ---------------------------------------------
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getDefaultMechanicsConfig() {
    return { [startEnragedKey]: false };
  }
  getDefaultPlayerStart() {
    return [...playerStart];
  }
  getIntroConfig() {
    return null;
  }
  getArenaConfig() {
    return { bounds: null, collisionMap: null, walkableTiles: null };
  }
  configureRunStart(mechanics) {
    this.startEnraged = mechanics?.[startEnragedKey] === true;
    this.random = createSeededRandom(this.seed);
    this.startRun();
  }
  createNpcs() {
    return [
      bossDefinition.createActor(
        {
          id: bossActorId, kind: "npc", role: "boss", npcTypeId: npcTypeIds.moia, archetypeId: "moia", size: bossSize, alive: true,
          untargetable: true, // until she comes
          position: [...sides.west], previousPosition: [...sides.west], facing: 1536, history: new Map(), // OBS (REC): facing east
          vitals: { hp: hitpoints, maxHp: hitpoints },
          formulaStats: bossStats(),
          combat: { attackSpeed, attackRange: 20, attackStyle: "range", nextActionTick: Infinity, targetId: "player", lastAttackTick: null, animations: { ...animations } },
        },
        {},
      ),
    ];
  }

  // --- every tick ------------------------------------------------------------------
  resolveHazards(context) {
    this.now = context.tick;
    this.context = context;
    this.world = context.world;
    for (let due = this.takeDueTask(); due; due = this.takeDueTask()) due.task(context);
    const boss = this.boss(context.world);
    if (boss?.alive && this.phase !== "dead") {
      if (this.phase === "waiting" && context.tick === startTick) this.begin(context);
      if (context.tick >= this.nextRaiseAt && this.phase === "fighting") this.raise(context);
      if (context.tick >= this.nextBinderMoveAt && this.phase === "fighting") this.moveBinders(context);
      if (context.tick >= this.nextRingStepAt && this.phase === "enraged") this.stepRing(context);
      if (this.countdown && !this.countdown.exploded && context.tick >= this.countdown.endsAt && this.phase === "enraged") this.explode(boss, context);
      if (this.countdown && context.tick >= this.countdown.againAt && this.phase === "enraged") this.again(context);
      this.tickInfections(context);
      this.holdDefenceFloor(boss);
    }
    const damages = this.pending;
    this.pending = [];
    return damages;
  }
  processPostTick(context) {
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick) this.outcome = { ...this.outcome, phase: "victory" };
    this.removeDeadBinders(context);
    return [];
  }
  takeDueTask() {
    const index = this.tasks.findIndex((entry) => entry.tick <= this.now);
    return index < 0 ? null : this.tasks.splice(index, 1)[0];
  }
  hurt(source, baseDamage, extra = {}) {
    const player = this.context.world.getPlayer();
    if (!player.alive) return;
    this.pending.push({ source, baseDamage, attackType: "typeless", playerPosition: [...player.position], ...extra });
  }
  visual(context, { animations: clips = [], graphics = [], projectiles = [] }) {
    emitInfernoVisual(context.tickEvents, { animations: clips.map(([actorId, clipId]) => ({ actorId, clipId, delayCycles: 0 })), projectiles, graphics });
  }
  message(context, text) {
    context.tickEvents.emit({ type: "game_message", kind: "game", segments: [{ text }] });
  }
  say(context, actorId, text, ticks = 3) {
    context.tickEvents.emit({ type: "overhead_text", anchor: { kind: "actor", actorId }, overheadText: text, overheadCycle: ticks });
  }
  // WIKI: her Defence drained no lower than 117.
  holdDefenceFloor(boss) {
    const defence = boss.formulaStats?.levels?.defence;
    if (defence !== undefined && defence < defenceFloor) boss.formulaStats = { ...boss.formulaStats, levels: { ...boss.formulaStats.levels, defence: defenceFloor } };
  }

  // --- the start ----------------------------------------------------------------------
  begin(context) {
    this.phase = "fighting";
    const moia = this.boss(context.world);
    if (this.startEnraged && moia) moia.vitals = { ...moia.vitals, hp: Math.ceil(moia.vitals.maxHp * enrageBelow) - 1 };
    this.later(appearTicks, (ctx) => {
      const moia = this.boss(ctx.world);
      if (!moia?.alive) return;
      moia.untargetable = false;
      this.appeared = true;
      this.visual(ctx, { graphics: [onActor(spotAnims.appear, moia)] });
    });
    this.later(bindersTicks, (ctx) => {
      for (const slot of firstBinderRoute) this.raiseBinder(ctx, binderRoute[slot], { slot });
    });
    this.nextAt = context.tick + firstAttackTicks;
    this.nextBinderMoveAt = context.tick + firstBinderMoveTicks;
    this.nextRaiseAt = context.tick + raiseFirstTicks;
  }

  // --- her turn ----------------------------------------------------------------------
  bossTurn(boss, context) {
    this.now = context.tick;
    const none = { environmentalDamages: [] };
    const player = context.world.getPlayer();
    if (!boss.alive || !player.alive || context.tick < this.nextAt) return none;
    if (this.phase !== "fighting" && this.phase !== "enraged") return none;
    this.nextAt = context.tick + attackSpeed;
    if (this.phase === "fighting" && boss.vitals.hp < boss.vitals.maxHp * enrageBelow) {
      this.enrage(boss, context);
      return none;
    }
    if (this.runLeft === null) this.runLeft = this.randomInt(runLength);
    if (this.runLeft > 0) {
      this.runLeft--;
      return { environmentalDamages: [], npcAttacks: [this.throwAt(boss, player, context)] };
    }
    this.runLeft = this.randomInt(runLength);
    if (this.phase === "enraged") {
      // OBS (REC, 4 of 4): enraged, her special is the blade alone, thrown from where she stands.
      return { environmentalDamages: [], npcAttacks: [this.blade(boss, player, context, enragedBladeImpactTicks, enragedBladeFlight)] };
    }
    const special = specials[this.specialIndex];
    this.specialIndex = (this.specialIndex + 1) % specials.length;
    if (special === "smoke") this.smoke(boss, player, context);
    else this.vanishTo(boss, player, context);
    return none;
  }
  throwAt(boss, player, context) {
    const attack = rollNpcAttack({
      attacker: boss, target: player,
      plan: { formulaStyle: "ranged", damageType: "range", attackKind: "range_arrow", maxHit: rangedMax, impactDelayTicks: rangedImpactTicks, sourceDeathPolicy: "persist" },
      random: this.random,
    });
    if (!attack) throw new TypeError("Missing formula stats for Moia");
    emitInfernoNpcAttack(context, { actor: boss, target: player, clipId: "attack", kind: "moia_ranged", impactDelayTicks: rangedImpactTicks, projectiles: [this.projectile(boss, player, spotAnims.rangedProjectile, rangedFlight)] });
    context.tickEvents.emit({ type: "moia_throw", blade: false, variant: context.tick % 4 }); // its sound (audio.js)
    return attack;
  }
  projectile(boss, player, spotAnimId, flight) {
    const [cx, cy] = centreOf(boss.position);
    return {
      spotAnimId, sourcePosition: [cx + 0.5, cy + 0.5], target: buildActorVisualTarget(player),
      startDelayCycles: flight.start, endDelayCycles: flight.end, slope: flight.slope, startOffset: flight.offset, startHeight: flight.startHeight, endHeight: flight.endHeight,
    };
  }
  blade(boss, player, context, impactDelayTicks, flight) {
    const attack = rollNpcAttack({
      attacker: boss, target: player,
      // WIKI: switch to Protect from Magic on her throw's animation, after the blade is out: the prayer counts as it lands.
      // Her throw's counts as she throws it (the same switch leaves it stopped).
      plan: { formulaStyle: "magic", damageType: "magic", attackKind: "magic_shadow", maxHit: bladeMax, impactDelayTicks, sourceDeathPolicy: "persist", prayerCheckAt: "impact" },
      random: this.random,
    });
    if (!attack) throw new TypeError("Missing formula stats for Moia");
    emitInfernoNpcAttack(context, { actor: boss, target: player, clipId: "attack", kind: "moia_blade", impactDelayTicks, projectiles: [this.projectile(boss, player, spotAnims.bladeProjectile, flight)] });
    context.tickEvents.emit({ type: "moia_throw", blade: true, variant: 0 });
    this.bladeLandsAt = context.tick + impactDelayTicks;
    // OBS (REC): on the player as it lands, with its sound (audio.js).
    this.later(impactDelayTicks, (ctx) => {
      const you = ctx.world.getPlayer();
      if (!you.alive) return;
      this.visual(ctx, { graphics: [onActor(spotAnims.bladeImpact, you, 0, 80)] });
      ctx.tickEvents.emit({ type: "moia_blade_lands" });
    });
    return attack;
  }
  // OBS (REC, 4 of 4): she goes (14788, 4219) on her beat, and the tick after she is on another side (4220), throwing
  // the blade at once; her next throw is on her beat, 5 ticks after she went. inferred: the side is the other one
  // nearest the player (OBS: west and north in turn, 4 of 4, the players in the north-west corner throughout; OBS (RECS):
  // all 213 blades from the west or north, or enraged from the middle, with every team in the north-west).
  vanishTo(boss, player, context) {
    faceActorToward(boss, player);
    this.visual(context, { animations: [[bossActorId, "vanish"]], graphics: [onActor(spotAnims.vanish, boss)] });
    const choices = Object.keys(sides).filter((side) => side !== this.side);
    const distances = choices.map((side) => chebyshev(centreOf(sides[side]), player.position));
    const nearest = Math.min(...distances);
    const near = choices.filter((_, index) => distances[index] === nearest);
    const side = near[Math.floor(this.random() * near.length)];
    this.side = side;
    this.later(1, (ctx) => {
      const moia = this.boss(ctx.world);
      const you = ctx.world.getPlayer();
      if (!moia?.alive || this.phase !== "fighting") return;
      moia.position = [...sides[side]];
      moia.previousPosition = [...sides[side]];
      faceActorToward(moia, you);
      this.visual(ctx, { graphics: [onActor(spotAnims.appear, moia)] });
      if (!you.alive) return;
      // Thrown outside her turn: the engine launches it as her turn's would be.
      const attack = this.blade(moia, you, ctx, bladeImpactTicks, bladeFlight);
      this.launch(ctx, attack);
    });
  }
  // An attack of hers outside her turn (the blade as she comes back).
  launch(context, attack) {
    this.queuedAttacks ??= [];
    this.queuedAttacks.push(attack);
  }
  // OBS (REC, 2 of 2): no splat as it lands, only the infection.
  smoke(boss, player, context) {
    emitInfernoNpcAttack(context, { actor: boss, target: player, clipId: "smoke", kind: "moia_smoke", impactDelayTicks: infectTicks, projectiles: [this.projectile(boss, player, spotAnims.smokeProjectile, smokeFlight)] });
    this.visual(context, { graphics: [onActor(spotAnims.smoke, boss)] });
    context.tickEvents.emit({ type: "moia_smoke", tile: centreOf(boss.position) }); // its sound (audio.js)
    // OBS (REC): in red, the tick she casts it.
    this.message(context, "Moia casts a smoke spell, targeting you!");
    this.later(infectTicks, (ctx) => this.infectPlayer(ctx));
  }

  // --- the smoke's cough ----------------------------------------------------------------
  infectPlayer(context) {
    const you = context.world.getPlayer();
    if (!you.alive || this.infection || this.phase === "dead") return;
    this.message(context, "You are infected!");
    this.visual(context, { graphics: [onActor(spotAnims.infected, you, 0, 160)] });
    this.infection = { nextCoughAt: context.tick, coughs: 0, stage: 0 };
    this.coughPlayer(context);
  }
  // OBS (REC, 21 coughs): his "*Cough*" every 8 ticks, its splat (as poison's) the tick after. A cough brings poison
  // ("You have been poisoned!"): if it was cured since the cough before, this one is the first's again (WIKI, OBS).
  coughPlayer(context) {
    const you = context.world.getPlayer();
    const infection = this.infection;
    const poisoned = (you.poisonState?.poisonVarp ?? 0) > 0;
    infection.stage = infection.coughs === 0 || !poisoned ? 0 : Math.min(infection.stage + 1, coughDamage.length - 1);
    infection.coughs++;
    this.say(context, you.id, "*Cough*");
    context.tickEvents.emit({ type: "moia_cough" }); // its sound (audio.js)
    const stage = infection.stage;
    const damage = coughDamage[stage];
    this.later(coughHitTicks, (ctx) => {
      if (!ctx.world.getPlayer().alive) return;
      this.hurt("Cough", damage, { hitsplatType: "poison", noBlockAnimation: true, applyPoison: coughPoison[stage] });
    });
    this.spreadFrom(you.position, context, { toBinders: true });
    if (infection.coughs >= coughs) {
      this.infection = { ...infection, nextCoughAt: Infinity, clearsAt: context.tick + clearedTicks };
      return;
    }
    infection.nextCoughAt = context.tick + coughEvery;
  }
  // WIKI: a cough spreads to anyone a tile or less off; a binder catches it, and gives it back.
  spreadFrom(tile, context, { toBinders }) {
    if (toBinders) {
      for (const binder of this.livingBinders(context.world)) {
        const record = this.binders.get(binder.id);
        // OBS (REC, 1 binder): it coughs on the tick it caught it, with the player, and with him after (749, 757, 765).
        if (!record.infection && chebyshev(binder.position, tile) <= 1) record.infection = { nextCoughAt: context.tick, coughs: 0 };
      }
      return;
    }
    const you = context.world.getPlayer();
    if (!this.infection && you.alive && chebyshev(you.position, tile) <= 1) this.infectPlayer(context);
  }
  tickInfections(context) {
    if (this.infection?.clearsAt !== undefined && context.tick >= this.infection.clearsAt) {
      this.infection = null;
      this.message(context, "You are no longer infected.");
    } else if (this.infection && context.tick >= this.infection.nextCoughAt) {
      this.coughPlayer(context);
    }
    for (const binder of this.livingBinders(context.world)) {
      const record = this.binders.get(binder.id);
      const infection = record.infection;
      if (!infection || infection.coughs >= coughs || context.tick < infection.nextCoughAt) continue;
      infection.coughs++;
      infection.nextCoughAt = context.tick + coughEvery;
      this.say(context, binder.id, "*Cough*"); // OBS (REC): a binder's cough, as the player's
      this.later(coughHitTicks, () => {
        if (!binder.alive || binder.vitals.hp <= 0) return;
        const amount = Math.min(binderCoughDamage, binder.vitals.hp);
        binder.vitals = { ...binder.vitals, hp: binder.vitals.hp - amount };
        context.tickEvents.emit({ type: "hitsplat_spawned", targetId: binder.id, amount, hitsplatType: "poison" });
        if (binder.vitals.hp <= 0) this.killBinder(binder, this.context);
      });
      this.spreadFrom(binder.position, context, { toBinders: false });
    }
  }

  // --- her binders ----------------------------------------------------------------------
  raiseBinder(context, tile, { slot = null, ringIndex = null } = {}) {
    const id = `moia-binder-${++this.binderCount}`;
    context.spawnNpc(binderDefinition.createActor(
      {
        id, kind: "npc", role: "minion", npcTypeId: npcTypeIds.binder, archetypeId: "moia-binder", size: 1, alive: true,
        position: [...tile], previousPosition: [...tile], facing: 0, history: new Map(),
        vitals: { hp: binderHitpoints, maxHp: binderHitpoints },
        formulaStats: binderStats(),
        combat: { attackSpeed: binderSpeed, attackRange: binderReach, attackStyle: "melee", nextActionTick: context.tick + raisedReadyTicks, targetId: "player", lastAttackTick: null, animations: { ...animations } },
      },
      {},
    ));
    this.binders.set(id, { slot, ring: ringIndex, path: [], infection: null });
    // OBS (REC, 21 of 21): a graphic on its tile as it rises (its sound: audio.js).
    this.visual(context, { graphics: [onTile(spotAnims.binderRises, tile)] });
    context.tickEvents.emit({ type: "moia_binder_rises", tile: [...tile] });
    return id;
  }
  // OBS (REC): every 30 ticks she raises binders on the route's empty tiles, the first first. WIKI: with nine standing
  // she slams the room instead, for 30 to 40, heals what it dealt, and heals her binders.
  raise(context, { slam = true } = {}) {
    this.nextRaiseAt = context.tick + raiseEvery;
    const standing = this.livingBinders(context.world);
    if (standing.length >= binderRoute.length) {
      if (!slam) return;
      const moia = this.boss(context.world);
      const damage = this.randomInt(slamDamage);
      this.visual(context, { animations: [[bossActorId, "strength"]] }); // inferred: no recording has it
      this.hurt("Moia's slam", damage);
      healNpc(moia, damage, context.tickEvents);
      for (const binder of standing) healNpc(binder, binder.vitals.maxHp, context.tickEvents);
      return;
    }
    const taken = new Set([...this.binders.entries()].filter(([id]) => context.world.getNpc(id)?.alive).map(([, record]) => record.slot));
    // OBS (RECS, 68 of 68): a binder killed on the tick before still counts as standing.
    const justKilled = [...this.binders.entries()].filter(([id, record]) => record.diedAt !== undefined && record.diedAt >= context.tick - 1 && context.world.getNpc(id)).length;
    let count = Math.max(1, raiseUpTo - standing.length - justKilled);
    for (let slot = 0; slot < binderRoute.length && count > 0; slot++) {
      if (taken.has(slot)) continue;
      this.raiseBinder(context, binderRoute[slot], { slot });
      count--;
    }
  }
  // OBS (REC): each to the next tile of the route, a tile a tick.
  moveBinders(context) {
    this.nextBinderMoveAt = context.tick + binderMoveEvery;
    for (const binder of this.livingBinders(context.world)) {
      const record = this.binders.get(binder.id);
      if (record.slot === null) continue;
      record.slot = (record.slot + 1) % binderRoute.length;
      record.path = walk(binder.position, binderRoute[record.slot]);
    }
  }
  // The engine asks for each binder's step at the start of the tick's movement.
  binderStep(actor) {
    const record = this.binders.get(actor.id);
    if (!actor.alive || !record?.path.length) return [];
    const step = record.path.shift();
    if (!record.path.length) record.arrived = true;
    return [{ npcId: actor.id, path: [step] }];
  }
  binderTurn(binder, context) {
    const none = { environmentalDamages: [] };
    const record = this.binders.get(binder.id);
    const player = context.world.getPlayer();
    if (!record || !binder.alive || binder.vitals.hp <= 0 || !player.alive || this.phase === "dead") return none;
    if (record.arrived) {
      record.arrived = false;
      binder.combat.nextActionTick = Math.max(binder.combat.nextActionTick, context.tick + arrivedReadyTicks);
    }
    if (record.path.length > 0 || context.tick < binder.combat.nextActionTick) return none;
    // OBS (REC): none struck a player under it (6 ticks of it, 25 of binders just raised under the team).
    const distance = chebyshev(binder.position, player.position);
    if (distance < 1 || distance > binderReach) return none;
    binder.combat.nextActionTick = context.tick + binderSpeed;
    binder.combat.lastAttackTick = context.tick;
    const attack = rollNpcAttack({
      attacker: binder, target: player,
      // OBS (REC, 13 of 13 recorded strikes hit, 6 to 19): every one lands, though the wiki gives the binder an Attack of 1.
      plan: { formulaStyle: "melee_crush", damageType: "melee", attackKind: "melee_crush", maxHit: binderMax, impactDelayTicks: 0, sourceDeathPolicy: "persist", alwaysHits: true },
      random: this.random,
    });
    if (!attack) throw new TypeError("Missing formula stats for an Undead binder");
    emitInfernoNpcAttack(context, { actor: binder, target: player, clipId: "attack", kind: "moia_binder", impactDelayTicks: 0 });
    return { environmentalDamages: [], npcAttacks: [attack] };
  }
  killBinder(binder, context) {
    binder.vitals = { ...binder.vitals, hp: 0 };
    binder.untargetable = true;
    this.visual(context, { animations: [[binder.id, "death"]] });
    this.binders.get(binder.id).diedAt ??= context.tick;
  }
  // The engine takes a killed binder out ten ticks on; those killed here go 5 ticks after their death (OBS (REC): gone 5
  // to 7 ticks after it began).
  removeDeadBinders(context) {
    for (const [id, record] of this.binders) {
      const npc = context.world.getNpc(id);
      if (!npc) {
        this.binders.delete(id);
        continue;
      }
      if (record.diedAt !== undefined && context.tick >= record.diedAt + 5) {
        context.despawnNpc?.(id);
        this.binders.delete(id);
      }
    }
  }

  // --- the enrage -------------------------------------------------------------------------
  // OBS (REC): "Cease this futile resistance!" on her beat; the tick after she is gone, her binders whole again and
  // walking to the ring, and she raises (as every 30 ticks); 10 ticks later she is back in the middle.
  enrage(boss, context) {
    this.phase = "away";
    this.nextRaiseAt = Infinity;
    this.nextBinderMoveAt = Infinity;
    this.say(context, bossActorId, "Cease this futile resistance!");
    this.later(goneTicks, (ctx) => {
      const moia = this.boss(ctx.world);
      if (!moia?.alive) return;
      this.visual(ctx, { graphics: [onTile(spotAnims.vanish, centreOf(moia.position))] });
      moia.untargetable = true;
      if (ctx.world.getPlayer().attackTarget === bossActorId) ctx.world.getPlayer().attackTarget = null;
      for (const binder of this.livingBinders(ctx.world)) healNpc(binder, binder.vitals.maxHp, ctx.tickEvents);
      this.raise(ctx, { slam: false }); // OBS (REC): one raised as she went, with six standing
      this.nextRaiseAt = Infinity;
      for (const binder of this.livingBinders(ctx.world)) {
        const record = this.binders.get(binder.id);
        const ringIndex = record.slot === null ? null : routeToRing[record.slot];
        record.slot = null;
        record.ring = ringIndex;
        record.path = ringIndex === null ? walk(binder.position, binderRoute[centreSlot]) : walk(binder.position, ring[ringIndex]);
        if (ringIndex === null) record.middle = true;
      }
    });
    this.later(backTicks, (ctx) => this.comeBack(ctx));
    this.runLeft = enragedFirstRun;
    this.later(strengthTicks, (ctx) => {
      if (this.phase !== "enraged") return;
      this.startCountdown(ctx, countdownFirst, { say: "Useless corpses... Give me your strength!" });
      this.ringTurn = -1; // OBS (REC): the first set counter-clockwise
      this.nextRingStepAt = ctx.tick + ringFirstStepEnraged;
    });
    this.nextAt = context.tick + enragedFirstAttackTicks;
  }
  comeBack(context) {
    const moia = this.boss(context.world);
    if (!moia?.alive || this.phase !== "away") return;
    this.phase = "enraged";
    moia.position = [...centre];
    moia.previousPosition = [...centre];
    moia.untargetable = false;
    faceActorToward(moia, context.world.getPlayer());
    this.visual(context, { graphics: [onActor(spotAnims.appear, moia)] });
    // WIKI: she heals the middle binder's hitpoints and 80; it is gone. With none there, nothing (OBS).
    const middle = this.livingBinders(context.world).find((binder) => this.binders.get(binder.id).middle);
    const heal = middle ? comebackHeal + middle.vitals.hp : 0;
    if (middle) {
      this.binders.delete(middle.id);
      context.despawnNpc?.(middle.id);
    }
    healNpc(moia, heal, context.tickEvents);
  }
  startCountdown(context, length, { say }) {
    const moia = this.boss(context.world);
    this.countdown = { startedAt: context.tick, endsAt: context.tick + length - explosionLead, againAt: context.tick + length, length, exploded: false };
    this.say(context, bossActorId, say);
    this.visual(context, { animations: [[bossActorId, "strength"]] });
    // The countdown under her health bar (WIKI): drawn as the renderer's charge bar, from now to its end.
    if (moia) moia.chargeBar = { fromTick: context.tick, toTick: this.countdown.endsAt };
    this.later(1, (ctx) => this.visual(ctx, { graphics: this.livingBinders(ctx.world).map((binder) => onActor(spotAnims.strength, binder)) }));
    this.later(4, (ctx) => this.visual(ctx, { graphics: this.livingBinders(ctx.world).map((binder) => onActor(spotAnims.strengthDrawn, binder)) }));
  }
  // At its end (OBS (REC, 5 of 5 seen)): her throw's animation without a throw, with none standing too; with binders
  // standing a graphic on each and on the player, and the tick after 25 for each (WIKI). Her next throw is 5 ticks after
  // "Again!" (OBS (REC), every time).
  explode(boss, context) {
    this.countdown.exploded = true;
    delete boss.chargeBar;
    this.nextAt = this.countdown.againAt + attackSpeed;
    const standing = this.livingBinders(context.world);
    const player = context.world.getPlayer();
    this.visual(context, {
      animations: [[bossActorId, "attack"]],
      graphics: standing.length > 0 ? [...standing.map((binder) => onActor(spotAnims.explosionBinder, binder)), onActor(spotAnims.explosionPlayer, player, 60)] : [],
    });
    if (standing.length === 0) return;
    const damage = explosionPerBinder * standing.length;
    const tiles = standing.map((binder) => [...binder.position]);
    this.later(explosionHitTicks, (ctx) => {
      if (this.phase !== "enraged") return;
      this.hurt("Moia's explosion", damage);
      ctx.tickEvents.emit({ type: "moia_explosion", tiles });
    });
  }
  // "Again!" (OBS (REC, 14 of 14, none standing)): binders on the ring at once (binderSet), and the next countdown 2
  // shorter. WIKI: a new set only once none stand (inferred: with some still standing, none raised; never recorded).
  again(context) {
    const length = Math.max(countdownLeast, this.countdown.length - countdownShortens);
    if (this.livingBinders(context.world).length === 0) {
      // A binder killed lies on its tile until it is taken out (removeDeadBinders).
      const lying = new Set([...this.binders].filter(([, record]) => record.diedAt !== undefined).map(([id]) => context.world.getNpc(id)?.position?.join()).filter(Boolean));
      const tiles = ring.map((tile, index) => ({ tile, index }));
      for (let i = tiles.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
      }
      for (const { tile, index } of tiles.slice(0, binderSet)) if (!lying.has(tile.join())) this.raiseBinder(context, tile, { ringIndex: index });
      this.ringTurn = -this.ringTurn;
      this.nextRingStepAt = context.tick + ringFirstStepRaised;
    }
    this.startCountdown(context, length, { say: "Again!" });
  }
  stepRing(context) {
    this.nextRingStepAt = context.tick + ringStepEvery;
    for (const binder of this.livingBinders(context.world)) {
      const record = this.binders.get(binder.id);
      if (record.ring === null || record.path.length) continue;
      record.ring = (record.ring + this.ringTurn + ring.length) % ring.length;
      record.path = walk(binder.position, ring[record.ring]);
    }
  }

  // --- the player's hits -------------------------------------------------------------------
  getEngineRules() {
    return {
      // WIKI: a cough drains as much prayer as it hits.
      onPlayerDamageTaken: (hit) => (hit.source === "Cough" && hit.effectiveDamage > 0 ? { prayerPointsDelta: -hit.effectiveDamage } : undefined),
      validateAttack: (attackKind, targetId) => {
        // WIKI: melee reaches her only once she is in the middle, enraged.
        if (targetId === bossActorId && attackKind.startsWith("melee") && this.phase !== "enraged") return false;
        return null;
      },
    };
  }
  onNpcDefeated(defeat, context, completionOwnership) {
    if (defeat.npcId !== bossActorId) {
      const record = this.binders.get(defeat.npcId);
      if (record) record.diedAt ??= defeat.tick;
      return;
    }
    this.phase = "dead";
    this.tasks = [];
    this.pending = [];
    this.infection = null;
    this.countdown = null;
    const moia = this.boss(context.world);
    if (moia) {
      delete moia.chargeBar;
      this.say(context, bossActorId, "Hmph!");
      this.visual(context, { graphics: [onActor(spotAnims.death, moia)] });
    }
    this.later(bindersDieTicks, (ctx) => {
      for (const binder of this.livingBinders(ctx.world)) this.killBinder(binder, ctx);
    });
    if (completionOwnership !== "encounter-owned") return;
    this.outcome = { phase: "resolving", decisiveTick: defeat.tick, completionTick: defeat.tick + deathTicks, primaryActorId: bossActorId, completionActorIds: [bossActorId] };
  }
  getOutcome() {
    return this.outcome;
  }
  // The replay's auto markers (client/replay/markers.js).
  getAutoMarkers() {
    return this.phase === "away" || this.phase === "enraged" ? [{ id: "enrage", label: "enrage" }] : [];
  }
  // The scene hides her while she is away (presentation.js); a script reads what is coming
  // (tools/determinism/scenarios/moia.mjs).
  getSnapshot() {
    return {
      kind: this.kind,
      state: {
        phase: this.phase,
        hidden: this.phase === "away" || (this.phase !== "dead" && !this.appeared),
        side: this.side,
        nextAttackAt: this.nextAt,
        nextSpecial: this.phase === "enraged" ? "blade" : specials[this.specialIndex],
        throwsBeforeSpecial: this.runLeft,
        binders: [...this.binders.entries()].map(([id, { slot, ring: ringIndex, path, infection }]) => ({ id, slot, ring: ringIndex, walking: path.length > 0, infected: Boolean(infection && infection.coughs < coughs) })),
        infected: Boolean(this.infection && this.infection.nextCoughAt !== Infinity),
        coughs: this.infection?.coughs ?? 0,
        countdownEndsAt: this.countdown?.endsAt ?? null, // her explosion
        againAt: this.countdown?.againAt ?? null,
        bladeLandsAt: this.bladeLandsAt !== null && this.bladeLandsAt >= this.now ? this.bladeLandsAt : null,
      },
      visuals: {},
    };
  }
  getNpcDamageSourceLabel(npcId) {
    return npcId === bossActorId ? "Moia" : "Undead binder";
  }
  getNpcDefinitions() {
    return this.definitions;
  }
  processNpcTick(npc, context) {
    const result = this.definitions.tick(npc, { ...context, random: this.random });
    if (npc.id !== bossActorId || !this.queuedAttacks?.length) return result;
    const queued = this.queuedAttacks;
    this.queuedAttacks = [];
    return { ...result, npcAttacks: [...(result.npcAttacks ?? []), ...queued] };
  }
}

export const moiaDefinition = {
  kind: moiaKind,
  factory: () => new MoiaEncounter(),
  descriptor: {
    kind: moiaKind,
    displayName: "Moia",
    description: "A third-room boss of The Fractured Archive. Pray against her throws and blades, keep clear of her Undead binders, spread no cough, and beat her countdown once she is enraged.",
    mapSquare: moiaMapSquare,
    playerStart,
    loadsMapLocs: true,
    collision: { mode: "auto", seed: playerStart },
    victory: { title: "VICTORY", narrative: "MOIA DEFEATED", accent: "gold" },
    isWorkInProgress: true,
    loadouts: moiaLoadouts,
    // OBS (REC): the binders' tiles: the route they walk, numbered in its order (each to the next every 15 ticks, the
    // ninth back to the first), and, enraged, the ring round her.
    tileMarkerPresets: [
      {
        id: "moia_binder_route", name: "Binder route", description: "The nine tiles her binders walk, in their order; all but 8 have a binder as the fight starts",
        link: "https://oldschool.runescape.wiki/w/The_Fractured_Archive/Strategies#Moia",
        markers: binderRoute.map(([x, y], index) => [x, y, "#CCFF60C0", String(index + 1)]),
      },
      {
        id: "moia_binder_ring", name: "Enraged ring", description: "The ring her binders stand on once she is enraged, round the middle she comes back to",
        link: "https://oldschool.runescape.wiki/w/The_Fractured_Archive/Strategies#Moia",
        markers: ring.map(([x, y]) => [x, y, "#CC9060FF"]),
      },
    ],
  },
  controls: {
    defaultMechanicsConfig: { [startEnragedKey]: false },
    mechanicsToggles: [{ key: startEnragedKey, label: "Start enraged", setup: true }],
    debugActions: [],
  },
};
export { moiaDefinition as definition };
export const order = 88;
