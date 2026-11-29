// Ocellus's third phase (encounter.js starts it with his third form, 116 ticks
// into the second). He wields the Blade. The arms between the quadrants fall
// away into the void, leaving four islands with three floating rocks ("Gap",
// Jump) across each arm; he appears in the player's quadrant and fights there:
// - Every 3 ticks a standard attack: his melee on a player beside him, or, if he
//   cannot reach him, a void shot (Protect from Magic stops it). After two, a
//   sweep: a band three tiles wide from his side or corner the way he faces, to
//   the edge of the quadrant. After two sweeps, a special.
// - At 75%, 50% and 25% of his hitpoints he charges ("Obliteration..."), and 11
//   ticks later destroys the quadrant: the player still on it dies. He appears in
//   the quadrant the player ran to, and the rocks to the old one fall. After the
//   third, "End..." (his fourth phase, not yet fought here: the fight ends).
//
// This is the first part of the phase: the specials (Void Spin, Untether,
// Insolence) keep their place and length in his cycle, with their animations and
// lines, but do nothing yet; the void bombs, the Void Vine and the pools are not
// here.
//
// Sources: OBS (REC): the six recordings of encounter.js (their phases 3: 405 to
// 645 ticks), read tick by tick for 4s6ZkB; WIKI (Ocellus infobox, phase 3;
// The Fractured Archive/Strategies, Ocellus: Phase 3). Numbers no source gives are
// marked inferred.
import { Prayer } from "../../engine/prayerTables.js";
import { setArenaConfig, getArenaDefaultWalkable } from "../../engine/arena.js";
import { computePlayerStepToTile } from "../../engine/playerMovement.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget } from "../shared/npcHelpers.js";
import { voidSpots, quadrants, isFloor, bossSize, playerJump } from "./ids.js";
import { islands, islandOf, counterClockwise, arms, landing, jumpReach, sweepTiles, sweepDirection, meleeReach, footprintIn, covers, orientation } from "./voidGeometry.js";

// OBS (REC, 6 of 6), ticks from his third form.
const script = { split: 1, armsSettle: 4, appear: 6, firstAttack: 10 };
const standardTicks = 3; // WIKI: attack speed 3; OBS (REC): the next 3 ticks after a standard attack
const afterSweepTicks = 4; // OBS (REC): 4 ticks after a sweep
// OBS (REC, every cycle of the six): two standard attacks, a sweep, two, a sweep, then a special.
const cycle = ["standard", "standard", "sweep", "standard", "standard", "sweep", "special"];
const meleeDamage = [0, 30]; // WIKI: max hit 30 (Melee); OBS (REC): 28 unprayed
const meleePrayer = { type: "reduce", value: 0.25 }; // OBS (REC, 80 hits through Protect from Melee): 0 to 7 (inferred: a quarter)
const voidShotDamage = [14, 29]; // WIKI: "20+ damage"; OBS (REC, 17 hits): 11 to 29, most from 14
const voidShotHitTicks = 2; // OBS (REC)
const voidShotFlight = { start: 45, end: 60, startHeight: 435, endHeight: 124, slope: 100 }; // OBS (REC), cycles
const sweepDamage = [22, 28]; // OBS (REC, 12 hits): 22 to 28, through Protect from Melee
const sweepHitTicks = 1; // OBS (REC): its graphics and its hit a tick after his swing
// OBS (REC, 6 raids: 18 Void Spins, 9 Untethers, 9 Insolences): each special's sequences, in ticks from its start, and
// the ticks to his next standard attack. The Spin's last swing comes later in each quadrant (OBS (REC): +5, +8, +11).
const specials = {
  spin: (quadrantsDone) => ({ seqs: [[0, "spin"], ...(quadrantsDone > 0 ? [[5, "spinPulse"]] : []), [5 + 3 * quadrantsDone, "spinEnd"]], next: 9 + 3 * quadrantsDone }),
  untether: () => ({ say: "Untether...", seqs: [[0, "untether"], [2, "untetherFloat"], [29, "untetherSlam"]], next: 37 }),
  insolence: () => ({ say: "Insolence...", seqs: [[2, "insolence"], [7, "insolence"], [12, "insolence"]], next: 20 }),
};
// WIKI: at 75%, 50% and 25%; OBS (REC, 18 of 18): his bar at 74 to 76, 49 to 52, 25 to 26.
const thresholds = [0.75, 0.5, 0.25];
const obliterationLines = ["Obliteration...", "Run... It matters not..."]; // OBS (REC: 10 and 8)
const destructionLines = ["You can't... escape... the end...", "This end... comes...", "Everything... ends..."]; // OBS (REC)
// OBS (REC, 18 of 18), ticks from his charge: his second sequence, the quadrant destroyed with his line, the next
// one (he is there 6 ticks on), the rocks to the old one falling and gone, and his first attack there.
const obliteration = { second: 2, destroy: 11, objects: 13, appear: 17, rocksFall: 18, rocksGone: 20, nextAttack: 21, end: 18 };
// OBS (REC: 2 to 4 ticks after his last swing, or at his next slot): he charges once his hitpoints pass a threshold,
// 2 ticks or more after an attack.
const chargeAfterTicks = 2;
const voidHit = (player) => [player.vitals.hp, player.vitals.hp]; // WIKI: "instantly killed"


export class VoidPhase {
  constructor(encounter) {
    this.e = encounter;
    this.reset();
  }
  reset() {
    this.started = null;
    this.split = false;
    this.splitAt = null;
    this.armsSettled = false;
    this.destroyedAt = {};
    this.quadrant = null; // his
    this.destroyed = [];
    this.fallingArms = []; // { arm, at }
    this.fallenArms = [];
    this.thresholdsPassed = 0;
    this.obliterating = null; // { startedAt, quadrant }
    this.step = 0;
    this.nextAt = Infinity;
    this.lastActionAt = -Infinity;
    this.busyUntil = -Infinity;
    this.nextIsSpin = true;
    this.nextOther = "untether"; // OBS (REC, 6 of 6): his first quadrant's first other special Untether, every later one's Insolence
    this.special = null;
    this.sweep = null; // the sweep about to hit: { tiles, at }
    this.jump = null; // { tick }
  }
  get active() {
    return this.started !== null;
  }
  // OBS (REC, 6 of 6): his third form, the arms fall a tick later, and he appears in the team's quadrant 6 ticks on.
  start(context) {
    const e = this.e;
    this.started = context.tick;
    const boss = e.boss(context.world);
    boss.lockedFacing = undefined;
    boss.formulaStats = voidStats();
    e.later(script.split, (ctx) => this.splitArena(ctx));
    e.later(script.armsSettle, () => (this.armsSettled = true));
    e.later(script.appear, (ctx) => this.appear(ctx, this.islandForHim(ctx)));
    e.later(script.firstAttack, (ctx) => this.startCycle(ctx));
  }
  // OBS (REC): the arms' graphics run out from the middle, 15 cycles every 3 tiles.
  splitArena(context) {
    this.split = true;
    this.splitAt = context.tick;
    this.updateArena();
    const middle = [31, 41];
    const graphics = [this.e.onTile(voidSpots.splitMiddle, middle)];
    voidSpots.split.forEach((id, i) => {
      const r = 3 * (i + 1);
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const tile = [middle[0] + dx * r, middle[1] + dy * r];
        if (isFloor(tile)) graphics.push(this.e.onTile(id, tile, 15 * i));
      }
    });
    this.e.visual(context, { graphics });
    context.tickEvents.emit({ type: "ocellus_arena_split" });
    // inferred: a player on an arm as it falls is put on the nearest island (the recordings have none there).
    const player = context.world.getPlayer();
    if (player.alive && !this.standable(player.position)) context.teleportPlayer(this.nearestIslandTile(player.position));
  }
  islandForHim(context) {
    const own = islandOf(context.world.getPlayer().position);
    if (own && !this.destroyed.includes(own)) return own;
    const from = this.obliterating?.quadrant ?? "northEast";
    const i = counterClockwise.indexOf(from);
    return [1, 3, 2, 0].map((k) => counterClockwise[(i + k) % 4]).find((name) => !this.destroyed.includes(name));
  }
  appear(context, island) {
    const boss = this.e.boss(context.world);
    if (!boss?.alive) return;
    this.quadrant = island;
    boss.untargetable = false;
    const position = quadrants[island].position;
    context.world.occupancy?.step(boss, boss.position, position);
    boss.position = [...position];
    boss.previousPosition = [...position];
    // OBS (REC: 4s6ZkB): he first moves 2 ticks after he appears.
    this.busyUntil = context.tick + 1;
  }
  startCycle(context) {
    this.step = 0;
    this.nextAt = context.tick;
  }

  // --- the arena ---------------------------------------------------------------------
  intactRock(tile) {
    for (const [name, arm] of Object.entries(arms)) {
      if (this.fallenArms.includes(name)) continue;
      const index = arm.rocks.findIndex((rock) => rock[0] === tile[0] && rock[1] === tile[1]);
      if (index >= 0) return { name, arm, index };
    }
    return null;
  }
  standable(tile) {
    const island = islandOf(tile);
    return (island !== null && !this.destroyed.includes(island)) || this.intactRock(tile) !== null;
  }
  nearestIslandTile(tile) {
    let best = null;
    for (const name of Object.keys(islands)) {
      if (this.destroyed.includes(name)) continue;
      const r = islands[name];
      const near = [Math.max(r.minX, Math.min(r.maxX, tile[0])), Math.max(r.minY, Math.min(r.maxY, tile[1]))];
      if (!isFloor(near)) continue;
      const d = Math.max(Math.abs(near[0] - tile[0]), Math.abs(near[1] - tile[1]));
      if (!best || d < best.d) best = { tile: near, d };
    }
    return best?.tile ?? [...tile];
  }
  // The walkable tiles: the islands still standing, and the rocks still up (as Yama's stones: a click on one is kept,
  // and with the void round it, it is jumped to, never walked to).
  updateArena() {
    const base = this.e.getArenaConfig();
    const walkableTiles = new Set([...base.walkableTiles].filter((key) => {
      const island = islandOf(key.split(",").map(Number));
      return island !== null && !this.destroyed.includes(island);
    }));
    for (const [name, arm] of Object.entries(arms)) if (!this.fallenArms.includes(name)) for (const rock of arm.rocks) walkableTiles.add(rock.join());
    setArenaConfig({ ...base, walkableTiles }, getArenaDefaultWalkable());
  }

  // --- every tick --------------------------------------------------------------------
  tick(context) {
    const player = context.world.getPlayer();
    // The void takes a player standing where nothing is (a destroyed quadrant, a fallen rock).
    if (this.split && player.alive && !this.standable(player.position)) this.e.hurt("The void", voidHit(player));
    const boss = this.e.boss(context.world);
    if (!boss?.alive || this.obliterating || this.thresholdsPassed >= thresholds.length) return;
    if (boss.vitals.hp > Math.floor(boss.vitals.maxHp * thresholds[this.thresholdsPassed])) return;
    if (context.tick < this.lastActionAt + chargeAfterTicks || context.tick <= this.busyUntil || this.quadrant === null) return;
    this.obliterate(context, boss);
  }

  // --- his turn -----------------------------------------------------------------------
  bossTurn(boss, context) {
    const none = { environmentalDamages: [] };
    if (this.quadrant === null || this.obliterating) return none;
    const player = context.world.getPlayer();
    if (context.tick < this.nextAt) {
      if (context.tick > this.busyUntil && player.alive) this.chase(boss, player, context);
      return none;
    }
    const action = cycle[this.step];
    this.step = (this.step + 1) % cycle.length;
    if (action === "special") return this.startSpecial(boss, context), none;
    this.lastActionAt = context.tick;
    if (action === "sweep") {
      this.nextAt = context.tick + afterSweepTicks;
      this.swing(boss, player, context);
      return none;
    }
    this.nextAt = context.tick + standardTicks;
    if (!player.alive) return none;
    if (meleeReach(boss.position, player.position)) return { environmentalDamages: [this.melee(boss, player, context)] };
    this.voidShot(boss, player, context);
    return none;
  }
  // He goes after the player, a tile a tick, on his island (OBS (REC): he follows the tank; inferred: straight, as
  // NPCs walk, and not over the player).
  chase(boss, player, context) {
    if (meleeReach(boss.position, player.position)) return;
    const [bx, by] = boss.position;
    const want = (p, b) => (p < b ? -1 : p > b + bossSize - 1 ? 1 : 0);
    const dx = want(player.position[0], bx);
    const dy = want(player.position[1], by);
    const tries = dx && dy ? [[dx, dy], [dx, 0], [0, dy]] : [[dx, dy]];
    for (const [sx, sy] of tries) {
      if (!sx && !sy) continue;
      const next = [bx + sx, by + sy];
      if (!footprintIn(next, this.quadrant) || covers(next, player.position)) continue;
      context.world.occupancy?.step(boss, boss.position, next);
      boss.previousPosition = [...boss.position];
      boss.position = next;
      return;
    }
  }
  // WIKI: his melee hits every player beside him; OBS (REC): on his swing's tick.
  melee(boss, player, context) {
    this.e.visual(context, { animations: [["ocellus", "voidMelee"]] });
    const roll = rollNpcAttack({
      attacker: boss, target: player,
      plan: { formulaStyle: "melee_slash", damageType: "melee", attackKind: "melee", maxHit: meleeDamage[1], impactDelayTicks: 0, sourceDeathPolicy: "persist" },
      random: this.e.random,
    });
    const damage = roll?.accuracySucceeded ? roll.rolledDamage : 0;
    return { source: "Ocellus", attackType: "melee", baseDamage: damage, prayerReduction: meleePrayer, playerPosition: [...player.position] };
  }
  // WIKI: out of his reach, a void shot at the whole team; OBS (REC): its hit 2 ticks on, none through Protect from Magic
  // (1 of 1).
  voidShot(boss, player, context) {
    const from = [boss.position[0] + 1.5, boss.position[1] + 1.5];
    this.e.visual(context, {
      animations: [["ocellus", "voidShot"]],
      graphics: [this.e.onActor(voidSpots.voidShotCast, boss, 30)],
      projectiles: [{ spotAnimId: voidSpots.voidShot, sourcePosition: from, target: buildActorVisualTarget(player), startDelayCycles: voidShotFlight.start, endDelayCycles: voidShotFlight.end, slope: voidShotFlight.slope, startOffset: 0, startHeight: voidShotFlight.startHeight, endHeight: voidShotFlight.endHeight }],
    });
    context.tickEvents.emit({ type: "ocellus_void_shot" });
    this.e.later(voidShotHitTicks, (ctx) => {
      if (!this.active || this.obliterating) return;
      const target = ctx.world.getPlayer();
      if (target.activePrayer === Prayer.ProtectMagic) this.e.hurt("Void shot", 0, { attackType: "magic" });
      else this.e.hurt("Void shot", voidShotDamage);
    });
  }
  // OBS (REC): his swing, and a tick later the band's graphics, ring by ring, and its hit on a player in it.
  swing(boss, player, context) {
    const direction = sweepDirection(boss.position, player.position);
    boss.facing = orientation(direction);
    const rings = sweepTiles(boss.position, direction, this.quadrant);
    this.sweep = { tiles: rings.flat(), at: context.tick + sweepHitTicks };
    this.e.visual(context, { animations: [["ocellus", "sweep"]] });
    this.e.later(sweepHitTicks, (ctx) => {
      const sweep = this.sweep;
      this.sweep = null;
      if (!sweep || this.obliterating) return;
      this.e.visual(ctx, { graphics: rings.flatMap((ring, s) => ring.map((tile) => this.e.onTile(voidSpots.sweep, tile, 2 * (s + 1)))) });
      ctx.tickEvents.emit({ type: "ocellus_sweep" });
      const target = ctx.world.getPlayer();
      if (target.alive && sweep.tiles.some((tile) => tile[0] === target.position[0] && tile[1] === target.position[1])) this.e.hurt("Sweep", sweepDamage);
    });
  }
  // OBS (REC, 6 of 6): Void Spin every other special; between, Untether and Insolence in turn.
  startSpecial(boss, context) {
    const name = this.nextIsSpin ? "spin" : this.nextOther;
    if (!this.nextIsSpin) this.nextOther = this.nextOther === "untether" ? "insolence" : "untether";
    this.nextIsSpin = !this.nextIsSpin;
    const special = specials[name](this.destroyed.length);
    this.special = { name, startedAt: context.tick };
    if (special.say) this.e.say(context, boss, special.say);
    const last = Math.max(...special.seqs.map(([at]) => at));
    for (const [at, clip] of special.seqs) {
      const play = (ctx) => {
        if (this.obliterating) return;
        this.e.visual(ctx, { animations: [["ocellus", clip]] });
        if (at === last) this.lastActionAt = ctx.tick;
      };
      if (at === 0) play(context);
      else this.e.later(at, play);
    }
    this.busyUntil = context.tick + last;
    this.nextAt = context.tick + special.next;
  }

  // --- a quadrant destroyed ----------------------------------------------------------------
  obliterate(context, boss) {
    const e = this.e;
    this.thresholdsPassed++;
    const quadrant = this.quadrant;
    this.obliterating = { startedAt: context.tick, quadrant };
    this.special = null;
    this.sweep = null;
    this.nextAt = Infinity;
    e.say(context, boss, e.pick(obliterationLines));
    e.visual(context, { animations: [["ocellus", "obliterate"]], graphics: [e.onActor(voidSpots.charge, boss)] });
    e.later(obliteration.second, (ctx) => e.visual(ctx, { animations: [["ocellus", "obliterateHold"]], graphics: [e.onActor(voidSpots.chargeHold, e.boss(ctx.world))] }));
    e.later(obliteration.destroy, (ctx) => {
      const ocellus = e.boss(ctx.world);
      e.say(ctx, ocellus, e.pick(destructionLines));
      e.visual(ctx, { animations: [["ocellus", "destroy"]], graphics: voidSpots.destroy.map((id) => e.onActor(id, ocellus)) });
      this.destroyed.push(quadrant);
      this.destroyedAt[quadrant] = ctx.tick + obliteration.objects - obliteration.destroy;
      this.updateArena();
      ctx.tickEvents.emit({ type: "ocellus_quadrant_destroyed", quadrant });
      const player = ctx.world.getPlayer();
      if (player.alive && islandOf(player.position) === quadrant) e.hurt("The void", voidHit(player));
    });
    if (this.thresholdsPassed === thresholds.length) {
      e.later(obliteration.appear, (ctx) => this.appear(ctx, this.islandForHim(ctx)));
      e.later(obliteration.end, (ctx) => e.endPhaseThree(ctx));
      return;
    }
    e.later(obliteration.appear, (ctx) => {
      this.appear(ctx, this.islandForHim(ctx));
      this.obliterating = null;
      this.lastActionAt = ctx.tick;
      this.nextOther = "insolence";
    });
    e.later(obliteration.rocksFall, () => {
      for (const [name, arm] of Object.entries(arms)) if ((arm.inner === quadrant || arm.outer === quadrant) && !this.fallenArms.includes(name)) this.fallingArms.push({ name, at: this.e.now });
    });
    e.later(obliteration.rocksGone, () => {
      for (const { name } of this.fallingArms) this.fallenArms.push(name);
      this.fallingArms = [];
      this.updateArena();
    });
    e.later(obliteration.nextAttack, (ctx) => this.startCycle(ctx));
  }

  // --- his hitpoints --------------------------------------------------------------------------
  // WIKI: from each threshold until he is in the next quadrant, the damage on him is halved. He does not die in this
  // phase (inferred: the last quarter is his fourth phase's).
  playerDamage(damage, target) {
    if (this.quadrant === null) return 0;
    const hp = target.vitals.hp;
    const next = thresholds[this.thresholdsPassed];
    const halved = this.obliterating || (next !== undefined && hp <= Math.floor(target.vitals.maxHp * next));
    let dealt = halved ? Math.floor(damage / 2) : damage;
    if (dealt >= hp) {
      target.vitals = { ...target.vitals, hp: dealt + 1 };
    }
    return dealt;
  }

  // --- the player's feet: from rock to rock --------------------------------------------------------
  // WIKI: "jumping the rocks"; OBS (REC): one rock a tick (12196). A rock clicked (or a tile on another island) from
  // within reach of this island's end of that arm: he jumps onto it; from a rock, one rock on toward the click, and off
  // the last onto its island. Out of reach he walks toward the end of the arm.
  moveDisplacedPlayer(player, targetTile, place, playerStep) {
    if (!this.split || !targetTile || player.attackTarget) return undefined;
    const here = player.position;
    const onRock = this.intactRock(here);
    if (onRock) {
      const { arm, index } = onRock;
      const clicked = this.intactRock(targetTile);
      let towards = null;
      if (clicked?.name === onRock.name) towards = clicked.index;
      else if (islandOf(targetTile) === arm.inner) towards = -1;
      else if (islandOf(targetTile) === arm.outer) towards = arm.rocks.length;
      if (towards === null || towards === index) return this.hold(player);
      const next = index + Math.sign(towards - index);
      const to = next < 0 ? landing(arm.rocks[0], arm.inner) : next >= arm.rocks.length ? landing(arm.rocks[arm.rocks.length - 1], arm.outer) : arm.rocks[next];
      if (!this.standable(to)) return this.hold(player);
      return this.leap(player, to, place);
    }
    const island = islandOf(here);
    if (!island) return undefined;
    const target = this.intactRock(targetTile);
    const armName = target ? target.name : this.armBetween(island, islandOf(targetTile));
    if (!armName) return undefined;
    const arm = arms[armName];
    const end = arm.inner === island ? 0 : arm.outer === island ? arm.rocks.length - 1 : null;
    if (end === null) return target ? this.hold(player) : undefined;
    const rock = arm.rocks[end];
    if (Math.max(Math.abs(rock[0] - here[0]), Math.abs(rock[1] - here[1])) <= jumpReach) return this.leap(player, rock, place);
    // Walk toward the tile beside the rock (the engine takes the step: playerStep is its own).
    const run = (player.ctrlClickOverride ? !player.isRunEnabled : player.isRunEnabled) && player.runEnergy.energy > 0;
    if (playerStep) Object.assign(playerStep, computePlayerStepToTile(here, landing(rock, island), run));
    return undefined;
  }
  armBetween(a, b) {
    if (!a || !b || a === b || this.destroyed.includes(b)) return null;
    return Object.keys(arms).find((name) => !this.fallenArms.includes(name) && ((arms[name].inner === a && arms[name].outer === b) || (arms[name].inner === b && arms[name].outer === a))) ?? null;
  }
  leap(player, to, place) {
    const [dx, dy] = [to[0] - player.position[0], to[1] - player.position[1]];
    place([...to], orientation([dx, dy]));
    this.jump = { tick: this.e.now };
    return true;
  }
  hold(player) {
    player.previousPosition = [...player.position];
    player.movementPath = [];
    player.isMoving = false;
    player.isRunning = false;
    return false;
  }

  snapshot() {
    const now = this.e.now;
    const jumping = this.jump?.tick === now;
    return {
      active: this.active,
      split: this.split,
      armsSettled: this.armsSettled,
      quadrant: this.quadrant,
      splitAt: this.splitAt,
      destroyed: [...this.destroyed],
      ruins: this.destroyed.filter((name) => now >= this.destroyedAt[name]), // drawn 2 ticks after (OBS (REC))
      destroyedAt: { ...this.destroyedAt },
      rocks: Object.entries(arms).flatMap(([name, arm]) => (this.fallenArms.includes(name) ? [] : arm.rocks.map((tile, i) => ({ tile: [...tile], arm: name, index: i, locId: arm.locIds[i], fallingAt: this.fallingArms.find((f) => f.name === name)?.at ?? null })))),
      // For a script: the next action and when, the sweep about to hit, his charge.
      next: this.obliterating ? null : { action: cycle[this.step], inTicks: this.nextAt - now },
      sweep: this.sweep ? { tiles: this.sweep.tiles.map((tile) => [...tile]), inTicks: this.sweep.at - now } : null,
      obliterating: this.obliterating ? { quadrant: this.obliterating.quadrant, destroyInTicks: this.obliterating.startedAt + obliteration.destroy - now } : null,
      special: this.special?.name ?? null,
      thresholdsPassed: this.thresholdsPassed,
      playerAnimation: jumping ? { seqId: playerJump.seqId, tick: now } : null,
      forcedMoveCycles: jumping ? playerJump.cycles : null,
    };
  }
}

// WIKI (Ocellus infobox, phase 3).
function voidStats() {
  return {
    burnImmunity: null,
    freezeResistance: 0,
    poisonResistance: 100,
    attributes: ["demon"],
    levels: { attack: 325, strength: 250, defence: 250, ranged: 300, magic: 300 },
    offensive: { atk: 150, ranged: 0, magic: 350, str: 10, rangedStr: 0, magicStr: 10 },
    defensive: { stab: 150, slash: 100, crush: 30, rangedLight: 250, rangedStandard: 250, rangedHeavy: 250, magic: 200 },
  };
}
export const voidDefenceFloor = 150; // WIKI: 60% of 250
