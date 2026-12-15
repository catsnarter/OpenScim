import { isNpcInAttackRange } from "../shared/npcAttack.js";
import { beams, center, circle, distance, drones, finalFloor, floor, key, safe, trough } from "./floor.js";
import { cue, name, say } from "./actors.js";

// Scheduling and damage ranges below are inferred for solo unless marked.
// The projectile style is fixed at launch. The engine checks prayer at impact.
export function queue(f, ctx, delay, source, baseDamage, tiles = [], attackType = "typeless", extra = {}) {
  f.pending.push({ due: ctx.tick + delay, source, baseDamage, tiles, attackType, ...extra });
}
export function impacts(f, ctx) {
  const hits = [];
  for (const hit of f.pending) {
    if (hit.due !== ctx.tick) continue;
    const playerPosition = ctx.world.getPlayer().position;
    if (hit.tiles.length && !hit.tiles.some((tile) => key(playerPosition) === key(tile))) continue;
    if (hit.bind) f.boundUntil = ctx.tick + 6;
    hits.push({
      source: hit.source,
      baseDamage: hit.baseDamage,
      attackType: hit.attackType,
      playerPosition: [...playerPosition],
      ...(hit.penetrate ? { disablesProtectionPrayersForTicks: 3 } : {}),
    });
  }
  f.pending = f.pending.filter((h) => h.due > ctx.tick);
  return hits;
}

export function charge(f, c) {
  const pos = c.world.getPlayer().position;
  for (const side of ["west", "east"]) {
    const line = f.feed[side];
    if (c.tick % 3 === 1) {
      const blocked = trough(side).some((tile) => key(tile) === key(pos));
      cue(c, "obelisk", null, 2227, 2, blocked ? c.world.getPlayer() : c.world.getNpc(side)); // CACHE
      if (blocked) {
        line.blocks++;
        queue(f, c, 0, "Energy absorption", 3); // WIKI
      }
      line.power += blocked ? 1 : 4;
    }
    if (line.power < (f.config.ancientHaste ? 24 : 32)) continue;
    line.power = 0;
    if (line.shot) {
      say(c, side, "Charged shot!");
      cue(c, side, null, side === "east" ? 2238 : 2237, 6); // CACHE
      // WIKI solo caps of 30 and 45.
      queue(f, c, 6, name(side) + " charged shot", side === "east" ? [15, 30] : [22, 45]);
    } else {
      say(c, side, "Drones!");
      queue(f, c, 4, name(side) + " drones", [12, 25], drones(side));
    }
    line.shot = !line.shot;
  }
}

function cast(f, c, source, style, divine = false) {
  const projectile = divine
    ? { melee: 2204, range: 2206, magic: 2208 }[style]
    : { range: 2241, magic: 2208 }[style]; // CACHE
  const delay = divine ? 5 : style === "melee" ? 0 : 3;
  const label = divine ? "Divine projectile" : source === "shield" ? "Warden" : source;
  say(c, source, (divine ? "Divine " : "") + style.toUpperCase());
  cue(c, source, source === "shield" ? (divine ? "magic" : style) : null, projectile, delay);
  queue(f, c, delay, label + " " + style, divine ? [26, 48] : [6, 26], [], style);
}
export function shield(f, c) {
  const npc = c.world.getNpc("shield");
  if (!npc?.alive) return;
  const player = c.world.getPlayer();
  if (c.tick >= f.attackAt) {
    const close = isNpcInAttackRange(npc, player, 1);
    if (++f.casts % 5 === 0) {
      if (f.core.hp > 0.55 * f.core.maxHp) {
        // WIKI 55%
        c.setProtectionPrayer(null);
        cast(f, c, "shield", ["magic", "range", "melee"][Math.floor(f.random() * 3)], true);
      } else {
        say(c, "shield", "Imprisonment!");
        cue(c, "shield", "magic", 2210, 4, player.position); // CACHE, WIKI targets launch tile
        queue(f, c, 4, "Imprisonment", [8, 18], [[...player.position]], "typeless", { bind: true });
      }
    } else cast(f, c, "shield", close ? "melee" : f.random() < 0.5 ? "magic" : "range");
    f.attackAt = c.tick + (f.config.acceleration ? 5 : 7);
  }
  if (c.tick >= f.beamAt) {
    const type = ["converge", "windmill", "skull"][f.beams++ % 3];
    say(c, "pillar", type === "skull" ? "Lightning skull" : type === "converge" ? "Converging beam" : "Windmill");
    const count = type === "converge" ? 10 : type === "windmill" ? 8 : 1;
    for (let i = 0; i < count; i++) {
      const tiles = beams(type, i, player.position);
      queue(f, c, 4 + i, "Obelisk " + type, f.config.penetration ? [18, 34] : [8, 20], tiles, "typeless", {
        penetrate: f.config.penetration,
      });
    }
    f.beamAt = c.tick + (f.config.acceleration ? 17 : 24);
  }
  // WIKI idle shields regenerate. Inferred delay, period and amount.
  const idle = c.tick - f.lastShieldHit;
  if (idle >= 12 && idle % 4 === 0) npc.vitals.hp = Math.min(npc.vitals.hp + 2, npc.vitals.maxHp);
}

export const slams = ["east", "west", "both"];
export function slam(f, c) {
  if (c.tick < f.attackAt) return;
  const side = slams[f.slamIndex];
  cue(c, "restored", side);
  say(c, "restored", side === "east" ? "Move west" : side === "west" ? "Move east" : "Centre");
  // WIKI propagation gives distant players a later dodge.
  for (let i = 0; i < 3; i++) {
    const tiles = finalFloor.filter(([x, y]) => !safe(x, side) && Math.min(2, Math.floor((y - 37) / 4)) === i);
    if (tiles.length) queue(f, c, 2 + i, "Floor slam", [18, 38], tiles, "typeless", { side });
  }
  f.slamIndex = (f.slamIndex + 1) % 3;
  f.attackAt = c.tick + f.interval;
}

export function phantoms(f, c) {
  if (f.waves >= 2 && c.tick >= f.spellAt) {
    // WIKI first phantom at second wave
    const source = f.side === "west" ? "Zebak" : "Akkha";
    const style =
      source === "Zebak" || f.config.stayVigilant
        ? f.random() < 0.5
          ? "range"
          : "magic"
        : Math.floor(f.phantomShots / 3) % 2
          ? "magic"
          : "range";
    cast(f, c, source, style);
    f.phantomShots++;
    f.spellAt = c.tick + (f.fast ? 4 : 6);
  }
  if (f.waves >= 3 && c.tick >= f.bombAt) {
    // WIKI second phantom at third wave
    const source = f.side === "west" ? "Ba-Ba" : "Kephri";
    const radius = source === "Kephri" && f.config.aerialAssault ? 1 : 0;
    queue(f, c, 4, source + " impact", [10, 28], circle(c.world.getPlayer().position, radius));
    f.bombAt = c.tick + (f.fast ? 5 : 8);
  }
}

export function enrage(f, c) {
  if (c.tick >= f.collapseAt && f.edge > 37) {
    f.edge--;
    f.collapseAt = c.tick + 18; // OBS north to south every 18 ticks
    const [x, y] = c.world.getPlayer().position;
    if (y > f.edge) {
      const limit = Math.min(10, f.edge - 33);
      c.teleportPlayer([Math.min(32 + limit, Math.max(32 - limit, x)), f.edge], c.world.getPlayer().facing);
      queue(f, c, 0, "Collapsing floor", [10, 18]);
    }
  }
  // OBS 1446 warnings in three consecutive ticks per six-tick cycle.
  // 2197 impacts always follow three ticks later in the eight captures.
  const elapsed = c.tick - f.lightningAt;
  const step = elapsed % 6;
  if (elapsed >= 0 && step < 3) {
    if (!step) f.recent = [];
    // Inferred density from the opening 18 ticks and subsequent rows.
    const density = elapsed < 18 ? 0.06 : 0.17;
    const tiles = finalFloor.filter(
      ([x, y]) => y <= f.edge && !f.recent.includes(key([x, y])) && f.random() < density,
    );
    if (tiles.length) queue(f, c, 3, "Red lightning", [12, 26], tiles);
    f.recent.push(...tiles.map(key));
  }
}
export function shockwave(f, c, remaining) {
  // WIKI moving wave can be skipped by crossing after its inner edge passes.
  for (let r = 0; r <= 11; r++) {
    const tiles = finalFloor.filter((tile) => distance(tile, [32, 41]) === r);
    if (tiles.length) queue(f, c, 1 + r, "Siphon shockwave", Math.min(99, remaining * 24), tiles);
  }
}
