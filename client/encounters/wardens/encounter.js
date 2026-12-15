import { createSeededRandom } from "../../engine/random.js";
import { setArenaConfig } from "../../engine/arena.js";
import { getMonsterHitpoints } from "../../engine/monsterStats.js";
import { activeOutcome, healNpc } from "../shared/npcHelpers.js";
import { coreDamage, coreIsExposed, exposeCore, nextSiphonThreshold, shieldHitRange } from "./combatRules.js";
import {
  actor,
  initial,
  registry,
  ids,
  other,
  name,
  starts,
  playerStart,
  finalStart,
  finalTile,
  obeliskTile,
  cue,
  say,
} from "./actors.js";
import { charge, shield, slam, slams, phantoms, enrage, impacts, queue, shockwave } from "./attacks.js";
import { floor, finalFloor, layouts, trough } from "./floor.js";
import { loadouts } from "./loadouts.js";

const kind = "wardens";
const distanceSquared = ([x, y], [a, b]) => (x - a) ** 2 + (y - b) ** 2;
export const mapSquare = { x: 59, y: 80 }; // CACHE 15184
const defaults = {
  wardenStart: "obelisk",
  wardenRoute: "west",
  wardenSpeed: "standard",
  ancientHaste: false,
  acceleration: false,
  penetration: false,
  stayVigilant: false,
  aerialAssault: false,
};
const toggles = [
  {
    key: "wardenStart",
    label: "Start at",
    choices: [
      ["obelisk", "Full fight"],
      ["shield", "Phase 2"],
      ["final", "Phase 3"],
      ["enrage", "Enrage"],
    ],
  },
  {
    key: "wardenRoute",
    label: "Phase 2 on tie or practice",
    choices: [
      ["west", "Elidinis"],
      ["east", "Tumeken"],
    ],
  },
  {
    key: "wardenSpeed",
    label: "Floor slams",
    choices: [
      ["standard", "Standard"],
      ["overclocked", "Overclocked"],
      ["double", "Overclocked 2"],
      ["insanity", "Insanity"],
    ],
  },
  ...Object.entries({
    ancientHaste: "Ancient Haste",
    acceleration: "Acceleration",
    penetration: "Penetration",
    stayVigilant: "Stay Vigilant",
    aerialAssault: "Aerial Assault",
  }).map(([key, label]) => ({ key, label })),
].map(({ choices, ...item }) => ({
  ...item,
  setup: true,
  ...(choices ? { choices: choices.map(([value, label]) => ({ value, label })) } : {}),
}));

export class WardensEncounter {
  kind = kind;
  runStartMechanicsKeys = Object.keys(defaults);
  constructor() {
    this.definitions = registry(this);
    this.reset();
  }
  reset(seeds) {
    this.seed = seeds?.encounterSeed ?? (Math.floor(Math.random() * 4294967296) >>> 0 || 1);
    this.random = createSeededRandom(this.seed);
    this.outcome = activeOutcome;
    this.config = { ...defaults };
    this.configureRunStart({});
  }
  configureRunStart(mechanics, ctx) {
    const previous = this.config;
    this.config = Object.fromEntries(Object.keys(defaults).map((k) => [k, mechanics[k] ?? defaults[k]]));
    const changed =
      previous.wardenStart !== this.config.wardenStart || previous.wardenRoute !== this.config.wardenRoute;
    // WIKI slam periods in ticks.
    this.interval = { standard: 7, overclocked: 6, double: 4, insanity: 3 }[this.config.wardenSpeed];
    if (ctx && !changed && this.phase) return;
    this.tick = 0;
    this.side = this.config.wardenRoute;
    this.phase = this.config.wardenStart;
    this.pending = [];
    this.strikes = [];
    this.boundUntil = 0;
    this.feed = { east: { power: 0, blocks: 0, shot: false }, west: { power: 0, blocks: 0, shot: false } };
    this.downs = 0;
    this.waves = this.phase === "enrage" ? 4 : 0;
    this.slamIndex = 0;
    this.casts = this.beams = this.phantomShots = 0;
    this.core = { hp: getMonsterHitpoints(ids[this.side].down), maxHp: getMonsterHitpoints(ids[this.side].down) };
    this.window = null;
    this.edge = 45; // OBS north edge
    this.fellAt = null;
    this.recent = [];
    this.markers = [];
    this.skulls = [];
    this.skipped = 0;
    this.lastShieldHit = 0;
    this.deadline = 0;
    this.attackAt = this.phase === "shield" ? 5 : this.interval; // inferred, same delay as startShield
    this.beamAt = 12; // inferred
    this.spellAt = 5;
    this.bombAt = 7;
    this.lightningAt = 1;
    this.collapseAt = this.lightningAt + 1; // OBS first row begins one tick after the warning
    if (changed && ctx?.world.getNpcs().length) {
      setArenaConfig(this.getArenaConfig());
      for (const n of [...ctx.world.getNpcs()]) ctx.despawnNpc(n.id);
      ctx.placePlayer(this.getDefaultPlayerStart(this.config));
      for (const n of this.createNpcs()) ctx.spawnNpc(n);
    }
  }
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getNpcDefinitions() {
    return this.definitions;
  }
  getDefaultMechanicsConfig() {
    return { ...defaults };
  }
  getDefaultPlayerStart(m = {}) {
    return [...(["final", "enrage"].includes(m.wardenStart) ? finalStart : playerStart)];
  }
  getIntroConfig() {
    return null;
  }
  getArenaConfig() {
    // Inferred bounds on the dynamic temple floor. CACHE 45747 is the
    // placeholder for the live obelisk and is removed with it.
    const final = ["final", "enrage", "siphons"].includes(this.phase);
    const tiles = final
      ? finalFloor.filter((p) => p[1] <= this.edge)
      : floor.filter(([x, y]) => Math.abs(x - 32) > 1 || Math.abs(y - 34) > 1);
    return {
      bounds: { minX: 22, maxX: 42, minY: 23, maxY: 45 },
      collisionMap: null,
      walkableTiles: new Set(tiles.map((p) => p.join(","))),
    };
  }
  getOutcome() {
    return this.outcome;
  }
  getAutoMarkers() {
    return this.markers.slice();
  }
  mark(label) {
    this.markers.push({ id: "wardens-" + this.markers.length, label });
  }
  get fast() {
    return this.phase === "enrage" && this.interval === 3;
  } // WIKI Insanity
  get style() {
    return (this.side === "west") === (this.downs % 2 === 0) ? "magic" : "range";
  } // WIKI opening, inferred alternation
  getEngineRules() {
    return {
      multiCombat: true,
      isTombsOfAmascut: true,
      playerHitRange: shieldHitRange,
      targetTile: true,
      playerMovementLocked: ({ tick }) => tick < this.boundUntil,
      modifyPlayerCombatParams: (params, { player }) =>
        player.attackTarget?.startsWith("skull-") ? { ...params, attackSpeed: 1 } : params, // WIKI
      isPlayerAttackProtected: (style, target) => target.id === "shield" && style !== this.style,
      playerDamageOnNpc: (damage, { target, attack }) => {
        if (target.untargetable) return 0;
        if (target.id === "shield") {
          if (attack.protectedByNpcPrayer || attack.style !== this.style) return 0;
          this.lastShieldHit = this.tick;
          return damage;
        }
        if (target.id === "core") {
          // The engine already rolls each melee splat at its maximum (actors.js).
          return coreDamage(this.window, this.tick, target.vitals.hp, {
            attackKind: attack.attackKind ?? attack.style,
            maxHit: damage,
            damage,
          });
        }
        if (target.id.startsWith("skull-")) return attack.style === "melee" ? 1 : 0;
        if (target.id === "restored" && this.phase !== "enrage") {
          if (this.phase !== "final") return 0;
          // Preserve all siphons and the last stand through large multi-hits.
          return Math.min(damage, Math.max(0, target.vitals.hp - Math.floor(target.vitals.maxHp * 0.05))); // WIKI
        }
        return damage;
      },
    };
  }
  shieldNpc() {
    const n = actor("shield", ids[this.side].shield[this.downs % 2], starts[this.side], {
      role: "boss",
      range: this.side === "east" ? 1 : 9,
    }); // inferred ranges
    n.overheadPrayers = ["melee", this.style === "magic" ? "range" : "magic"];
    return n;
  }
  restored() {
    const n = actor("restored", ids[other(this.side)].final, finalTile, { role: "boss" });
    if (this.phase === "enrage") {
      n.vitals.hp = Math.floor(n.vitals.maxHp * 0.25); // WIKI 5% plus 20%
      n.formulaStats.levels.defence = 180; // WIKI
    }
    return n;
  }
  phantom(i) {
    const side = other(this.side);
    const id = side === "east" ? ["Zebak", "Ba-Ba"][i] : ["Akkha", "Kephri"][i];
    return actor(id, ids[side].phantoms[i], i ? [21, 33] : [39, 33], { decor: true }); // OBS Zebak and Ba-Ba, mirrored route inferred
  }
  createNpcs() {
    if (this.phase === "obelisk") return initial();
    if (this.phase === "shield") return [this.shieldNpc(), this.pillar()];
    return [this.restored(), ...(this.phase === "enrage" ? [this.phantom(0), this.phantom(1)] : [])];
  }
  pillar() {
    return actor("pillar", ids.broken, obeliskTile, { size: 3, decor: true });
  } // CACHE
  processNpcTick(npc, c) {
    return this.definitions.tick(npc, c);
  }
  getNpcDamageSourceLabel(id) {
    return id === "shield" ? name(this.side) + "'s Warden" : id;
  }
  resolveHazards(c) {
    this.tick = c.tick;
    if (this.outcome.phase !== "active") return [];
    if (this.phase === "core" && !coreIsExposed(this.window, c.tick)) this.closeCore(c);
    if (this.phase === "waking" && c.tick >= this.deadline) this.startShield(c);
    if (this.phase === "restoring" && c.tick >= this.deadline) {
      this.phase = "final";
      setArenaConfig(this.getArenaConfig());
      c.teleportPlayer(finalStart, 0);
      c.spawnNpc(this.restored());
      this.attackAt = c.tick + this.interval;
      this.mark("Phase 3");
    }
    if (this.phase === "obelisk") charge(this, c);
    if (this.phase === "shield") shield(this, c);
    if (this.phase === "final") slam(this, c);
    if (this.phase === "enrage") {
      const previous = this.edge;
      enrage(this, c);
      if (previous !== this.edge) {
        this.fellAt = c.tick;
        setArenaConfig(this.getArenaConfig());
      }
    }
    if (["final", "siphons", "enrage"].includes(this.phase)) phantoms(this, c);
    this.strikes = this.pending.filter((h) => h.due === c.tick && h.source === "Red lightning");
    const hits = impacts(this, c);
    // WIKI imprisonment stops new attacks without cancelling shots in flight.
    if (this.tick < this.boundUntil && c.getPlayerWeaponState().cooldown === 0) c.delayNextAttack("player", 1);
    return hits;
  }
  startShield(c) {
    this.phase = "shield";
    c.spawnNpc(this.shieldNpc());
    if (!c.world.getNpc("pillar")) c.spawnNpc(this.pillar());
    this.attackAt = c.tick + 5;
    this.beamAt = c.tick + 12; // inferred
    this.lastShieldHit = c.tick;
    say(c, "shield", "Use " + this.style);
    if (!this.downs) this.mark("Phase 2");
  }
  openCore(c, n) {
    this.phase = "core";
    this.downs++;
    this.window = exposeCore(this.core, c.tick);
    this.pending = this.pending.filter((h) => !h.source.startsWith("Obelisk"));
    c.despawnNpc("shield");
    c.spawnNpc(actor("kneeling", ids[this.side].down, n.position, { decor: true }));
    // Inferred core lands on the inner edge of the downed Warden.
    const x = n.position[0] + (this.side === "west" ? 5 : -1);
    const intended = [x, n.position[1] + 2];
    // A moving Warden may kneel next to a wall or the pillar. Eject onto
    // the nearest open tile outside its footprint, never through the wall.
    const walkable = this.getArenaConfig().walkableTiles;
    const tile = floor
      .filter(
        ([a, b]) =>
          walkable.has(a + "," + b) &&
          (a < n.position[0] || b < n.position[1] || a >= n.position[0] + n.size || b >= n.position[1] + n.size),
      )
      .sort((a, b) => distanceSquared(a, intended) - distanceSquared(b, intended))[0];
    c.spawnNpc(
      actor("core", ids[this.side].core, tile, {
        size: 1,
        role: "boss",
        hp: this.core.hp,
        maximum: this.core.maxHp,
      }),
    );
    say(c, "kneeling", "Core exposed!");
    this.mark("Core " + this.downs);
  }
  closeCore(c) {
    const core = c.world.getNpc("core");
    if (core) this.core.hp = core.vitals.hp;
    c.despawnNpc("core");
    c.despawnNpc("kneeling");
    this.window = null;
    if (this.core.hp > 0) {
      this.startShield(c);
      return;
    }
    this.phase = "restoring";
    this.pending = [];
    this.boundUntil = 0;
    c.despawnNpc("pillar");
    say(c, "player", name(other(this.side)) + " is restored!");
    this.deadline = c.tick + 15; // OBS restoration to first definition, all three indexed clears
  }
  beginWave(c, n) {
    this.phase = "siphons";
    n.untargetable = true;
    const positions = layouts[this.waves++];
    this.skulls = positions.map((p, i) => {
      const id = "skull-" + this.waves + "-" + i;
      c.spawnNpc(actor(id, ids.skull, p, { size: 1, hp: 1 })); // WIKI solo
      return id;
    });
    this.deadline = c.tick + positions.length + (this.interval === 3 ? 6 : 15); // inferred Insanity margin
    if (this.waves === 2) {
      c.spawnNpc(this.phantom(0));
      this.spellAt = c.tick + 5;
    }
    if (this.waves === 3) {
      c.spawnNpc(this.phantom(1));
      this.bombAt = c.tick + 6;
    }
    this.mark("Siphons " + this.waves);
    say(c, "restored", "Destroy the siphons!");
  }
  finishWave(c, n) {
    const remaining = this.skulls.filter((id) => c.world.getNpc(id)?.alive).length;
    if (remaining && c.tick < this.deadline) return;
    if (remaining) {
      this.skipped++;
      shockwave(this, c, remaining);
    } else n.vitals.hp = Math.max(1, n.vitals.hp - Math.round(n.vitals.maxHp * 0.053)); // WIKI
    for (const id of this.skulls) if (c.world.getNpc(id)) c.despawnNpc(id);
    this.skulls = [];
    n.untargetable = false;
    if (this.interval !== 3) this.slamIndex = 0; // WIKI Insanity resumes cycle
    this.phase = "final";
    this.attackAt = c.tick + this.interval;
  }
  processPostTick(c) {
    if (this.outcome.phase === "resolving" && c.tick >= this.outcome.completionTick)
      this.outcome = { ...this.outcome, phase: "victory" };
    if (this.outcome.phase !== "active") return [];
    const npc = (id) => c.world.getNpc(id);
    if (this.phase === "obelisk" && !npc("obelisk")?.alive) {
      const diff = this.feed.east.blocks - this.feed.west.blocks;
      if (diff) this.side = diff > 0 ? "west" : "east";
      this.pending = this.pending.filter((h) => h.source.includes("charged shot") && h.due - c.tick <= 5); // WIKI ~3s
      queue(this, c, 2, "Trough discharge", [12, 24], [...trough("east"), ...trough("west")]);
      for (const id of ["west", "east", "obelisk"]) c.despawnNpc(id);
      this.phase = "waking";
      this.deadline = c.tick + 5; // inferred
    } else if (this.phase === "shield" && npc("shield") && !npc("shield").alive) this.openCore(c, npc("shield"));
    else if (this.phase === "core") {
      this.core.hp = npc("core")?.vitals.hp ?? 0;
      if (!this.core.hp) this.closeCore(c);
    }
    const n = npc("restored");
    if (!n?.alive) return [];
    if (this.phase === "siphons") this.finishWave(c, n);
    if (this.phase === "final") {
      if (nextSiphonThreshold(n.vitals, this.waves) !== null) this.beginWave(c, n);
      else if (n.vitals.hp <= n.vitals.maxHp * 0.05) {
        // WIKI
        this.phase = "enrage";
        this.mark("Enrage");
        this.pending = this.pending.filter((h) => h.source !== "Floor slam");
        n.formulaStats.levels.defence = 180;
        healNpc(n, Math.floor(n.vitals.maxHp * 0.2), c.tickEvents);
        this.lightningAt = c.tick + 1; // inferred transition delay
        this.collapseAt = this.lightningAt + 1; // OBS
        cue(c, "restored", "enrage");
      }
    }
    return [];
  }
  onNpcDefeated(defeat, c, ownership) {
    if (defeat.npcId !== "restored" || ownership !== "encounter-owned") return;
    this.pending = [];
    this.outcome = {
      phase: "resolving",
      decisiveTick: defeat.tick,
      completionTick: defeat.tick + 5, // inferred
      primaryActorId: "restored",
      completionActorIds: ["restored"],
    };
  }
  getSnapshot() {
    return {
      kind,
      state: {
        tick: this.tick,
        phase: this.phase,
        side: this.side,
        style: this.style,
        coreHp: this.core.hp,
        downs: this.downs,
        waves: this.waves,
        deadline: this.phase === "core" ? this.window.closesAt : this.deadline,
        edge: this.edge,
        fellAt: this.fellAt,
        strikes: this.strikes,
        collapseAt: this.phase === "enrage" && this.edge > 37 ? this.collapseAt : null,
        warnings: this.pending.filter((h) => h.due <= this.tick + 3 && h.tiles.length),
        slam: this.pending.find((h) => h.source === "Floor slam")?.side ?? slams[this.slamIndex],
        incoming: this.pending.find((h) => h.attackType !== "typeless" || h.bind),
        skipped: this.skipped,
        full: this.config.wardenStart === "obelisk",
        config: this.config,
      },
      visuals: {},
    };
  }
}

const combatAchievements = {
  observe(state, facts) {
    Object.assign(facts, { full: state.full, downs: state.downs, side: state.side, options: state.config });
  },
  judges: {
    "Down Do Specs": { check: ({ facts: f }) => f.full && f.downs > 0 && f.downs <= 2 }, // WIKI
    "Better get movin'": {
      check: ({ facts: f }) =>
        f.full &&
        f.side === "east" &&
        f.options.wardenSpeed === "insanity" &&
        f.options.stayVigilant &&
        f.options.aerialAssault,
    },
  },
};
export const definition = {
  kind,
  factory: () => new WardensEncounter(),
  descriptor: {
    kind,
    displayName: "The Wardens",
    description: "Block the obelisk, break the shield and survive the restored Warden.",
    mapSquare,
    floorLevel: 0, // CACHE the platform and energy feeds are on the lower plane.
    playerStart,
    loadsMapLocs: true,
    collision: { mode: "custom" }, // CACHE
    loadouts,
    combatAchievements,
    isWorkInProgress: true,
    victory: { title: "VICTORY", narrative: "THE WARDENS DEFEATED", accent: "gold" },
  },
  controls: { defaultMechanicsConfig: defaults, mechanicsToggles: toggles, debugActions: [] },
};
export const order = 90;
