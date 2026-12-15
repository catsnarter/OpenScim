import { getCanonicalEquipmentId } from "../../data/equipment.js";
import { isCorrectProtectionPrayer } from "../../engine/damage.js";
import { getMonsterFormulaStats, getMonsterHitpoints } from "../../engine/monsterStats.js";
import { createSeededRandom } from "../../engine/random.js";
import { emitInfernoNpcAttack } from "../inferno/events.js";
import { isNpcInAttackRange, rollNpcAttack } from "../shared/npcAttack.js";
import { defineNpc, NpcDefinitionRegistry } from "../shared/npcDefinitions.js";
import { activeOutcome, buildNpcProjectileVisual, healNpc, scheduleNextActionTick } from "../shared/npcHelpers.js";
import { canFootprintStepInArena, getNpcPursuitMoves } from "../shared/npcMovement.js";
import { loadouts } from "./loadouts.js";

const kind = "sarachnis";
export const mapSquare = { x: 28, y: 154 }; // CACHE region 7322, WIKI (1840,9902)
export const start = [46, 44]; // inferred SW corner centred on wiki pin
const playerStart = [45, 46]; // inferred adjacent practice start
// CACHE, TABLE: type, footprint and speed. Inferred room-wide reach for projectiles.
const types = {
  boss: [8713, 5, 4, 20],
  melee: [8714, 2, 3, 1],
  magic: [8715, 2, 4, 20],
};
// CACHE spot ids. Inferred projectile arcs and travel timing.
function shot(spotAnimId) {
  return {
    spotAnimId,
    timing: { delay: 20, lengthAdjustment: 5, stepMultiplier: 5, progress: 64 },
    slope: 10,
    startHeight: 40,
    endHeight: 30,
  };
}
const barb = shot(1686),
  bolt = shot(1682),
  web = shot(1687);

// WIKI Sarachnis/Strategies. The web does not count as a standard attack.
const spider = defineNpc({
  id: kind,
  move: ({ actor, context, config }) => {
    if (config.outcome.phase !== "active") return [];
    if (actor.id !== kind || !config.destination) return getNpcPursuitMoves(actor, context);
    // Inferred: finish walking before choosing the next style. This gives
    // an unbound player a movement turn to reach the final footprint.
    if (context.tick >= actor.combat.nextActionTick) return [];
    const next = actor.position.map((n, i) => n + Math.sign(config.destination[i] - n));
    if (!canFootprintStepInArena(actor.position, next, { width: actor.size, height: actor.size })) {
      config.destination = null;
      return [];
    }
    if (next.every((n, i) => n === config.destination[i])) config.destination = null;
    return [{ npcId: actor.id, path: [next] }];
  },
  tick: ({ actor, context, config }) => config.act(actor, context),
});

function createSpider(type, id, position, tick = 0) {
  const [npcTypeId, size, attackSpeed, attackRange] = types[type];
  const hp = getMonsterHitpoints(npcTypeId);
  return spider.createActor(
    {
      id,
      kind: "npc",
      role: type === "boss" ? "boss" : "minion",
      npcTypeId,
      archetypeId: id,
      size,
      alive: true,
      position: [...position],
      previousPosition: [...position],
      facing: 512, // CACHE west
      history: new Map(),
      passThruNpcs: true,
      vitals: { hp, maxHp: hp },
      formulaStats: getMonsterFormulaStats(npcTypeId),
      combat: {
        attackSpeed,
        attackRange,
        attackStyle: type === "magic" ? "magic" : "melee",
        nextActionTick: tick + 1, // inferred first turn
        targetId: "player",
        lastAttackTick: null,
        animations: { attack: null, defend: null, death: null, idle: null, walk: null },
      },
    },
    { type },
  );
}

export class SarachnisEncounter {
  kind = kind;
  constructor() {
    this.definitions = new NpcDefinitionRegistry([spider.register(this)]);
    this.reset();
  }
  reset(seeds) {
    this.encounterSeed = seeds?.encounterSeed ?? (Math.floor(Math.random() * 4294967296) >>> 0 || 1);
    this.random = createSeededRandom(this.encounterSeed);
    this.outcome = activeOutcome;
    this.attacks = 0;
    this.waves = 0;
    this.boundUntil = 0;
    this.destination = null;
    this.heals = [];
  }
  getSeeds() {
    return { encounterSeed: this.encounterSeed };
  }
  getNpcDefinitions() {
    return this.definitions;
  }
  getDefaultMechanicsConfig() {
    return {};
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
  getEngineRules() {
    return { multiCombat: true, targetTile: true, playerMovementLocked: ({ tick }) => tick < this.boundUntil };
  }
  createNpcs() {
    return [createSpider("boss", kind, start)];
  }
  resolveHazards() {
    return [];
  }
  processNpcTick(npc, context) {
    return this.definitions.tick(npc, { ...context, random: this.random });
  }

  castWeb(actor, player, context) {
    this.attacks = 0;
    context.tickEvents.emit({
      type: "overhead_text",
      anchor: { kind: "actor", actorId: kind },
      overheadText: "Hsss!",
      overheadCycle: 3,
    }); // inferred duration
    emitInfernoNpcAttack(context, {
      actor,
      target: player,
      clipId: "ranged",
      kind: "sticky_web",
      impactDelayTicks: 1,
      projectiles: [buildNpcProjectileVisual(actor, player, web)],
    });
    // WIKI six movement turns, including the cast tick. CACHE aranea boots.
    if (getCanonicalEquipmentId(player.equipment.boots) !== 29806) this.boundUntil = context.tick + 6;
    // Inferred escape: walk towards a distant open corner between attacks.
    const corners = [
      [42, 39],
      [53, 39],
      [42, 49],
      [53, 49],
    ];
    const distance = ([x, y]) => Math.hypot(x + 2 - player.position[0], y + 2 - player.position[1]);
    corners.sort((a, b) => distance(b) - distance(a));
    this.destination = corners[Math.floor(this.random() * 2)];
  }

  act(actor, context) {
    const idle = { environmentalDamages: [] };
    const player = context.world.getPlayer();
    if (
      this.outcome.phase !== "active" ||
      !player.alive ||
      context.tick < actor.combat.nextActionTick ||
      !isNpcInAttackRange(actor, player, actor.combat.attackRange)
    )
      return idle;
    const boss = actor.id === kind;
    actor.combat.lastAttackTick = context.tick;
    scheduleNextActionTick(actor.combat, context.tick, actor.combat.attackSpeed);
    if (boss) {
      this.destination = null;
      if (this.attacks === 4) {
        // WIKI
        this.castWeb(actor, player, context);
        return idle;
      }
      this.attacks++;
    }
    // WIKI max hits, inferred crush and magic attack kinds.
    const projectile =
      actor.state.type === "magic" ? bolt : boss && !isNpcInAttackRange(actor, player, 1) ? barb : null;
    const plan =
      projectile === bolt
        ? { formulaStyle: "magic", damageType: "magic", attackKind: "magic_fire", maxHit: 11 }
        : projectile
          ? { formulaStyle: "ranged", damageType: "range", attackKind: "range_arrow", maxHit: 31 }
          : {
              formulaStyle: "melee_crush",
              damageType: "melee",
              attackKind: "melee_crush",
              maxHit: boss ? 31 : 13,
            };
    const attack = rollNpcAttack({
      attacker: actor,
      target: player,
      random: this.random,
      plan: {
        ...plan,
        projectile: projectile?.timing,
        impactDelayTicks: 0,
        sourceDeathPolicy: "cancel-before-impact",
      },
    });
    emitInfernoNpcAttack(context, {
      actor,
      target: player,
      clipId: projectile ? "ranged" : "melee",
      kind: actor.id + "_" + attack.style,
      impactDelayTicks: attack.impactDelayTicks,
      projectiles: projectile ? [buildNpcProjectileVisual(actor, player, projectile)] : [],
    });
    // WIKI successful unprotected hits heal even on a rolled zero. Inferred impact timing.
    if (boss && attack.accuracySucceeded && !isCorrectProtectionPrayer(attack.style, player.activePrayer)) {
      this.heals.push({ tick: context.tick + attack.impactDelayTicks, amount: projectile ? 10 : 5 });
    }
    return { ...idle, npcAttacks: [attack] };
  }

  processPostTick(context) {
    const boss = context.world.getNpc(kind);
    if (boss?.alive && this.outcome.phase === "active") {
      // WIKI 66% and 33%. Inferred clear spawn tiles from CACHE floor plan.
      while (this.waves < 2 && boss.vitals.hp <= boss.vitals.maxHp * [0.66, 0.33][this.waves]) {
        const y = this.waves === 0 ? 40 : 51;
        this.waves++;
        context.spawnNpc(createSpider("melee", "melee-" + this.waves, [44, y], context.tick));
        context.spawnNpc(createSpider("magic", "magic-" + this.waves, [54, y], context.tick));
      }
      for (const heal of this.heals)
        if (heal.tick === context.tick) healNpc(boss, heal.amount, context.tickEvents);
      this.heals = this.heals.filter((heal) => heal.tick > context.tick);
    }
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick)
      this.outcome = { ...this.outcome, phase: "victory" };
    return [];
  }
  onNpcDefeated(defeat, context, ownership) {
    if (defeat.npcId !== kind || ownership !== "encounter-owned") return;
    this.boundUntil = 0;
    this.outcome = {
      phase: "resolving",
      decisiveTick: defeat.tick,
      completionTick: defeat.tick + 4, // inferred death animation
      primaryActorId: kind,
      completionActorIds: [kind, "melee-1", "magic-1", "melee-2", "magic-2"],
    };
  }
  getOutcome() {
    return this.outcome;
  }
  getNpcDamageSourceLabel(id) {
    return id === kind ? "Sarachnis" : id.startsWith("magic") ? "Magic spawn" : "Melee spawn";
  }
  getAutoMarkers() {
    return Array.from({ length: this.waves }, (_, i) => ({ id: "spawn-" + i, label: "Spawns " + (i + 1) }));
  }
  getSnapshot() {
    return { kind, state: { waves: this.waves, attacks: this.attacks, boundUntil: this.boundUntil }, visuals: {} };
  }
}

// WIKI combat achievements. Infer the killing style from the last attack on the boss.
const combatAchievements = {
  observe(state, facts, { events }) {
    for (const event of events) {
      if (event.type !== "attack_started") continue;
      if (event.sourceId === kind) {
        if (facts.ranged && event.style === "range") facts.repeated = true;
        facts.ranged = event.style === "range";
      }
      if (event.sourceId === "player" && event.targetId === kind) facts.crush = event.attackKind === "melee_crush";
    }
  },
  judges: {
    "Newspaper Enthusiast": { check: (run) => !!run.facts.crush },
    "Ready to Pounce": { check: (run) => !run.facts.repeated },
    "Inspect Repellent": { check: (run) => !run.hits.Sarachnis?.damage },
  },
};
export const definition = {
  kind,
  factory: () => new SarachnisEncounter(),
  descriptor: {
    kind,
    displayName: "Sarachnis",
    description: "Practise web escapes, protection prayers and spider spawns in the Forthos Dungeon.",
    mapSquare,
    playerStart,
    loadsMapLocs: true,
    collision: { mode: "auto", seed: playerStart },
    loadouts,
    combatAchievements,
    victory: { title: "VICTORY", narrative: "SARACHNIS DEFEATED", accent: "gold" },
    isWorkInProgress: true,
  },
  controls: { defaultMechanicsConfig: {}, mechanicsToggles: [], debugActions: [] },
};
export const order = 89;
