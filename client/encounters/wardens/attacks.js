import { isNpcInAttackRange } from "../shared/npcAttack.js";
import { beams, circle, distance, drones, finalFloor, key, safe } from "./floor.js";
import { cue, name, say } from "./actors.js";
import { scaleToaDamage } from "../../toa/zebak/rules.js";

// Scheduling and damage ranges below are inferred for solo unless marked.
// The projectile style is fixed at launch. The engine checks prayer at impact.
export function queue(f, ctx, delay, source, baseDamage, tiles = [], attackType = "typeless", extra = {}) {
  // WIKI fixed energy interception and solo shot caps. Other base ranges
  // are inferred. Reuse the Tombs damage curve, including its +150% cap.
  const scale = (value) => scaleToaDamage(value, f.raid);
  const damage =
    source === "Energy absorption" || source.endsWith(" charged shot")
      ? baseDamage
      : Array.isArray(baseDamage)
        ? baseDamage.map(scale)
        : scale(baseDamage);
  f.pending.push({ due: ctx.tick + delay, source, baseDamage: damage, tiles, attackType, ...extra });
}
export function impacts(f, ctx) {
  const hits = [];
  for (const hit of f.pending) {
    if (hit.due !== ctx.tick) continue;
    const playerPosition = ctx.world.getPlayer().position;
    if (hit.tiles.length && !hit.tiles.some((tile) => key(playerPosition) === key(tile))) continue;
    // Inferred one damage roll per detonation, even when running outwards.
    if (hit.source === "Siphon shockwave") {
      if (f.waveHit) continue;
      f.waveHit = true;
    }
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

// OBS Outside cWzt-Ete93nYAkePYl1PvA and Y3k7Kc7xmn5NN4hLyC94WQ.
// Energy starts three tiles from centre and runs a tile per tick. The
// paths branch at the fourth tile. Unobserved lane choices are seeded.
export function charge(f, c) {
  const pos = c.world.getPlayer().position;
  // OBS cd96OVMmCrNFZgFdwVULBQ and IkFDNM835zIRvN5Ctdqq1Q. Both
  // speeds emit every two ticks. The inferred meter fills at different rates.
  const period = 2;
  const threshold = f.config.ancientHaste ? 42 : 63;
  for (const side of ["west", "east"]) {
    const sign = side === "west" ? -1 : 1;
    const line = f.feed[side];
    if (c.tick === 2 && side === "west") cue(c, "obelisk", "charge"); // OBS 9721
    if (c.tick >= 2 && (c.tick - 2) % period === 0) {
      const lane = line.launched++ === 0 ? 0 : Math.floor(f.random() * 3) - 1;
      line.packets.push({ start: c.tick, lane });
    }
    // Inferred meter fit: one unit per tick and two per arriving packet.
    // Unblocked fast side fires at +28 then every 24 ticks. Blocking
    // the mouth through +31 delays it to +43 and +68 in the duo replay.
    if (c.tick >= 4 && c.tick >= line.resume) line.power++;
    line.packets = line.packets.filter((packet) => {
      const age = c.tick - packet.start;
      // OBS packets wait at x21 or x43 for their last tick.
      const tile = [32 + sign * Math.min(11, 3 + age), 34 + packet.lane * Math.min(2, age)];
      packet.tile = tile;
      // OBS moving off the mouth at +42 still blocks that pulse.
      const mouth = age === 0 && line.atMouth;
      if (mouth || key(tile) === key(pos)) {
        line.blocks++;
        queue(f, c, mouth ? 0 : 1, "Energy absorption", 3);
        return false;
      }
      if (age < 10) return true;
      if (c.tick >= line.resume) line.power += 2;
      return false;
    });
    line.atMouth = pos[0] === 32 + 2 * sign && pos[1] === 34;
    if (line.releaseAt === c.tick) {
      if (line.charged) {
        // OBS 2238 is the west shot, 2237 east. Both fly 420 cycles.
        cue(c, side, null, side === "west" ? 2238 : 2237, 14);
        // WIKI solo caps are 45 for Elidinis and 30 for Tumeken.
        // Inferred lower bounds retain the previous half-cap range.
        const cap = side === "west" ? 45 : 30;
        const max = Math.min(cap, scaleToaDamage(side === "west" ? 18 : 12, f.raid)); // inferred base at 0
        queue(f, c, 14, name(side) + " charged shot", [Math.floor(max / 2), max]);
      } else {
        // OBS objects appear three ticks after 9667 and animate four
        // ticks later. Damage frame inferred from the first animation.
        queue(f, c, 4, name(side) + " drones", [12, 25], drones(side));
      }
    }
    if (line.power < threshold || c.tick < line.next) continue;
    line.power = 0;
    line.resume = c.tick + 4;
    line.next = c.tick + (f.config.ancientHaste ? 24 : 34); // OBS west 38 to 72
    line.charged = line.shot;
    line.shot = !line.shot;
    line.releaseAt = c.tick + 3;
    cue(c, side, "release");
    say(c, side, line.charged ? "Charged shot!" : "Drones!");
  }
}

function cast(f, c, source, style, divine = false, animate = true) {
  const projectile = divine
    ? { melee: 2204, range: 2206, magic: 2208 }[style]
    : { range: 2241, magic: source === "shield" ? 2224 : 2208 }[style]; // CACHE
  const delay = divine ? 4 : style === "melee" ? 0 : 3;
  const label = divine ? "Divine projectile" : source === "shield" ? "Warden" : source;
  say(c, source, (divine ? "Divine " : "") + style.toUpperCase());
  cue(c, source, animate && source === "shield" ? (divine ? "magic" : style) : null, projectile, delay);
  // WIKI 22 base maximum for the active Warden, other ranges inferred.
  queue(f, c, delay, label + " " + style, divine ? [26, 48] : source === "shield" ? [6, 22] : [6, 26], [], style);
}
export function shield(f, c) {
  const npc = c.world.getNpc("shield");
  if (!npc?.alive) return;
  const player = c.world.getPlayer();
  // OBS 0BroP9WsrWeD8xn5aRj1Lg, +312..314. 2210 targets the tile
  // one tick before release, after the first tick of the wind-up.
  if (f.shot?.bind && f.shot.due === c.tick + 1) f.shot.tile = [...player.position];
  // OBS animation 9660/9661 precedes projectile creation by two ticks.
  // 2241 and 2224 travel three ticks, divine projectiles travel four.
  if (f.shot?.due === c.tick) {
    const { style, divine, tile } = f.shot;
    f.shot = null;
    if (tile) {
      say(c, "shield", "Imprisonment!");
      // OBS 2210 lasts 120 cycles at standard speed, 90 with Acceleration.
      const flight = f.config.acceleration ? 3 : 4;
      cue(c, "shield", null, 2210, flight, tile);
      queue(f, c, flight, "Imprisonment", [8, 18], [tile], "typeless", { bind: true });
    } else {
      if (divine) c.setProtectionPrayer(null);
      cast(f, c, "shield", style, divine, false);
    }
  }
  if (c.tick >= f.attackAt) {
    const close = isNpcInAttackRange(npc, player, 1);
    const special = ++f.casts >= f.specialAt;
    const divine = special && f.core.hp > 0.55 * f.core.maxHp; // WIKI
    const bind = special && !divine;
    if (special) f.specialAt += divine ? 8 : 4; // OBS four casts between binds, inferred divine repeat
    if (close && !special) cast(f, c, "shield", "melee");
    else {
      const style = divine
        ? ["magic", "range", "melee"][Math.floor(f.random() * 3)]
        : bind || f.random() < 0.5
          ? "magic"
          : "range";
      cue(c, "shield", special ? "magic" : style);
      f.shot = { due: c.tick + 2, style, divine, bind };
    }
    f.attackAt = c.tick + (f.config.acceleration ? 6 : 7); // OBS six ticks fast, seven standard
  }
  if (c.tick >= f.beamAt) {
    // OBS 2199 -> 2200 -> 2198 across downs, with a variable opener.
    const cycle = ["converge", "windmill", "skull"];
    if (f.patternIndex === null) f.patternIndex = Math.floor(f.random() * cycle.length);
    const type = cycle[f.patternIndex];
    f.patternIndex = (f.patternIndex + 1) % cycle.length;
    cue(c, "pillar", "beam");
    say(c, "pillar", type === "skull" ? "Lightning skull" : type === "converge" ? "Converging beam" : "Windmill");
    // OBS ten 2225 launches at two-tick intervals, each with four ticks of flight.
    if (type === "skull") f.skullAt = c.tick + 3;
    const count = type === "converge" ? 24 : type === "windmill" ? 12 : 0;
    for (let i = 0; i < count; i++) {
      const tiles = beams(type, i, player.position);
      // OBS 2235 axes start six ticks apart. 2236 precedes 2234 by three.
      const delay = type === "windmill" ? 7 + 3 * i : (i < 12 ? 9 : 15) + (i % 12);
      if (!tiles.length) continue;
      queue(f, c, delay, "Obelisk " + type, f.config.penetration ? [18, 34] : [8, 20], tiles, "typeless", {
        penetrate: f.config.penetration,
      });
    }
    // OBS accelerated gaps between uninterrupted 9728 animations.
    // Inferred extra eight ticks from the slower opening charge.
    const interval = { converge: 38, skull: 46, windmill: 62 }[type];
    f.beamAt = c.tick + interval + (f.config.acceleration ? 0 : 8);
  }
  if (c.tick === f.skullAt) {
    // Inferred solo target selection within the arena.
    const tile = [22 + Math.floor(f.random() * 21), 23 + Math.floor(f.random() * 23)];
    cue(c, "pillar", null, 2225, 4, tile);
    queue(
      f,
      c,
      4,
      "Obelisk skull",
      f.config.penetration ? [18, 34] : [8, 20],
      beams("skull", 0, tile),
      "typeless",
      { penetrate: f.config.penetration },
    );
    f.skullAt = ++f.skullCount === 10 ? null : c.tick + 2;
    if (!f.skullAt) f.skullCount = 0;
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
  f.waveHit = false;
  // Inferred square rings from the centre, one tile per tick. WIKI user
  // guide estimates about 75 damage per missed skull at high raid levels.
  const rings = Map.groupBy(finalFloor, (tile) => distance(tile, [32, 41]));
  for (const [radius, tiles] of rings) queue(f, c, 1 + radius, "Siphon shockwave", remaining * 30, tiles);
  f.waveEnd = c.tick + 1 + Math.max(...rings.keys());
}
