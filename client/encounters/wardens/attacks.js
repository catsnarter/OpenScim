import { isNpcInAttackRange } from "../shared/npcAttack.js";
import {
  beams,
  circle,
  distance,
  drones,
  finalFloor,
  key,
  safe,
  slamDelay,
  supported,
  rowWidth,
} from "./floor.js";
import { cue, name, say, spit } from "./actors.js";
import { floorSlam, effect, graphic, pillarFlashes } from "./effects.js";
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
    if ((hit.tiles.length || hit.center) && !hit.tiles.some((tile) => key(playerPosition) === key(tile))) continue;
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
      ...(hit.prayerReduction ? { prayerReduction: hit.prayerReduction } : {}),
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
      // OBS nC5KYKvTjgglNMFMhjRfQQ and xxu3uGr2SMplZGVEySOUUw.
      // Hazards run before movement. Check the packet's previous tile
      // before advancing it. A new packet starts at the inner mouth.
      const from = packet.tile ?? [32 + 2 * sign, 34];
      if (key(from) === key(pos)) {
        line.blocks++;
        queue(f, c, 0, "Energy absorption", 3);
        return false;
      }
      packet.from = from;
      packet.tile = [32 + sign * Math.min(11, 3 + age), 34 + packet.lane * Math.min(2, age)];
      if (age < 10) return true;
      if (c.tick >= line.resume) line.power += 2;
      return false;
    });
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
    if (f.config.wardenHints) say(c, side, line.charged ? "Charged shot!" : "Drones!");
  }
}

function cast(f, c, source, style, divine = false, animate = true) {
  const projectile = divine
    ? { melee: 2204, range: 2206, magic: 2208 }[style]
    : { range: 2241, magic: source === "shield" ? 2224 : 2208 }[style]; // CACHE
  const delay = divine ? 4 : style === "melee" ? 0 : 3;
  const label = divine ? "Divine projectile" : source === "shield" ? "Warden" : source;
  if (f.config.wardenHints) say(c, source, (divine ? "Divine " : "") + style.toUpperCase());
  cue(c, source, animate && source === "shield" ? (divine ? "magic" : style) : null, projectile, delay);
  // WIKI 22 base maximum for the active Warden, other ranges inferred.
  queue(f, c, delay, label + " " + style, divine ? [26, 48] : source === "shield" ? [6, 22] : [6, 26], [], style);
}
// OBS 2199 -> 2200 -> 2198 across downs, with a variable opener.
function startPillar(f, c) {
  const cycle = ["converge", "windmill", "skull"];
  if (f.patternIndex === null) f.patternIndex = Math.floor(f.random() * cycle.length);
  const type = cycle[f.patternIndex];
  // Inferred practice mode repeats one pattern at its normal interval.
  f.patternIndex = f.pillarDrill >= 0 ? f.pillarDrill : (f.patternIndex + 1) % cycle.length;
  cue(c, "pillar", "beam");
  pillarFlashes(f, c, type);
  return type;
}

// OBS xxu3uGr2SMplZGVEySOUUw +429 break, +430 flashes, +432 skull
// animation, +433 cooldown. The primed attack consumes its slot without
// firing. Earlier windmill examples cWzt-Ete93nYAkePYl1PvA and
// D_NXF4SgHCWCqT0aI_-2DQ flash two ticks after a down.
export function fallingPillar(f, c) {
  if (c.tick === f.beamAt && c.tick <= f.deadline - 5) {
    const type = startPillar(f, c);
    f.pillarClips = [
      [c.tick + (type === "skull" ? 2 : 1), type],
      [c.tick + (type === "skull" ? 3 : 4), "cool"],
    ];
    // OBS 24 ticks from rise to next cast for both interrupted windmills.
    // Standard speed and the other patterns inferred.
    f.beamRemaining = f.config.acceleration ? 24 : 28;
  }
  for (const [tick, clip] of f.pillarClips) if (tick === c.tick) cue(c, "pillar", clip);
}

export function shield(f, c) {
  const npc = c.world.getNpc("shield");
  if (!npc?.alive) return;
  const player = c.world.getPlayer();
  // OBS animation 9660/9661 precedes projectile creation by two ticks.
  // 2241 and 2224 travel three ticks, divine projectiles travel four.
  if (f.shot?.due === c.tick) {
    const { style, divine, bind } = f.shot;
    f.shot = null;
    if (bind) {
      // OBS 0BroP9WsrWeD8xn5aRj1Lg +313 and nC5KYKvTjgglNMFMhjRfQQ
      // +357. Before movement on release we see the last completed tick.
      const tile = [...player.position];
      if (f.config.wardenHints) say(c, "shield", "Imprisonment!");
      // OBS 2210 lasts 120 cycles at standard speed, 90 with Acceleration.
      const flight = f.config.acceleration ? 3 : 4;
      cue(c, "shield", null, 2210, flight, tile);
      effect(c, { graphics: [graphic(1447, tile)] });
      queue(f, c, flight, "Imprisonment", [8, 18], [tile], "typeless", { bind: true });
    } else {
      if (divine) c.setProtectionPrayer(null);
      cast(f, c, "shield", style, divine, false);
    }
  }
  if (f.pillarDrill < 0 && c.tick >= f.attackAt) {
    const close = isNpcInAttackRange(npc, player, 1);
    // OBS casts 4–8. nC5KYKvTjgglNMFMhjRfQQ first divine at +176
    // after the eighth wind-up at +174.
    // Equal weighting and the alternate route are inferred.
    f.specialAt ??= 4 + Math.floor(f.random() * 5);
    const special = ++f.casts >= f.specialAt;
    const divine = special && f.core.hp > 0.55 * f.core.maxHp; // WIKI
    const bind = special && !divine;
    if (special) f.specialAt += divine ? 8 : 4; // OBS binds every four. Eight between divines in both duos, other gaps observed.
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
  // OBS repeated fast cycles have build and peak at -16 and -8.
  // Standard -24 and -10 inferred from interrupted cycles.
  if (f.beamAt - c.tick === (f.config.acceleration ? 16 : 24)) cue(c, "pillar", "build");
  if (f.beamAt - c.tick === (f.config.acceleration ? 8 : 10)) cue(c, "pillar", "peak");
  for (const [tick, clip] of f.pillarClips) if (c.tick === tick) cue(c, "pillar", clip);
  if (c.tick >= f.beamAt) {
    const type = startPillar(f, c);
    if (f.pillarDrill >= 0) f.mark("Pillar · " + type);
    // OBS 9727/9732/9733, then 9729 and 9724. Skull duration varies.
    const coolAt = c.tick + { skull: 21, converge: 13, windmill: 37 }[type];
    f.pillarClips = [
      [c.tick + (type === "skull" ? 2 : 1), type],
      [coolAt, "cool"],
      [coolAt + 3, "charge"],
    ];
    if (f.config.wardenHints)
      say(
        c,
        "pillar",
        type === "skull" ? "Lightning skull" : type === "converge" ? "Converging beam" : "Windmill",
      );
    // OBS ten 2225 launches at two-tick intervals, each with four ticks of flight.
    if (type === "skull") f.skullAt = c.tick + 3;
    const count = type === "converge" ? 24 : type === "windmill" ? 12 : 0;
    for (let i = 0; i < count; i++) {
      const tiles = beams(type, i, player.position);
      // OBS 2235 axes start six ticks apart. 2236 precedes 2234 by three.
      const delay = type === "windmill" ? 7 + 3 * i : (i < 12 ? 9 : 15) + (i % 12);
      if (!tiles.length) continue;
      queue(f, c, delay, "Obelisk " + type, f.config.penetration ? [18, 34] : [8, 20], tiles, "typeless", {
        ...(type === "converge"
          ? { fanAt: c.tick + (i < 12 ? 9 : 15), axis: i < 12 ? "vertical" : "horizontal" }
          : {}),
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
    effect(c, { graphics: [graphic(1447, tile)] });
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
  floorSlam(c, side);
  if (f.config.wardenHints)
    say(c, "restored", side === "east" ? "Move west" : side === "west" ? "Move east" : "Centre");
  // Inferred hit check on the first whole tick at or after the recorded graphic.
  const groups = Map.groupBy(
    finalFloor.filter(([x]) => !safe(x, side)),
    (p) => Math.ceil(slamDelay(p)),
  );
  for (const [delay, tiles] of groups)
    queue(f, c, delay, "Floor slam", [18, 38], tiles, "typeless", { side, castAt: c.tick });
  f.slamIndex = (f.slamIndex + 1) % 3;
  f.attackAt = c.tick + f.interval;
}

export function phantoms(f, c) {
  if (f.lastRow && f.config.lastPhantoms === "off") return;
  // OBS paired casts every five ticks in enrage. Slow practice uses P3 cadence.
  const period = f.phase === "enrage" && !(f.lastRow && f.config.lastPhantoms === "slow") ? 5 : 8;
  // OBS a new phantom joins on the launch, after the channel begins.
  const launched = f.waves - Number(f.phase === "siphons" && c.tick < f.siphonAt);
  if (launched >= 2 && c.tick >= f.spellAt) {
    // WIKI first phantom at second wave
    const source = f.side === "west" ? "Zebak" : "Akkha";
    const style =
      source === "Zebak" || (f.config.stayVigilant && f.phantomShots > 0)
        ? f.random() < 0.5
          ? "range"
          : "magic"
        : Math.floor(f.phantomShots / 3) % 2
          ? "magic"
          : "range";
    if (source === "Zebak") {
      if (f.config.wardenHints) say(c, source, style.toUpperCase());
      spit(c, style);
      // OBS four ticks to split, three to arrival. Inferred damage check on arrival.
      queue(f, c, 7, source + " " + style, [6, 26], [], style);
    } else {
      // WIKI Akkha opens ranged, checks prayer on launch and chips
      // through a correct prayer. Inferred fraction and flight duration.
      if (f.config.wardenHints) say(c, source, style.toUpperCase());
      cue(c, source, style, style === "range" ? 2255 : 2253, 2);
      queue(f, c, 0, source + " " + style, [6, 26], [], style, {
        prayerReduction: { type: "reduce", value: 0.1 },
      });
    }
    f.phantomShots++;
    f.spellAt = c.tick + period;
  }
  if (launched >= 3 && c.tick >= f.bombAt) {
    // WIKI second phantom at third wave
    const source = f.side === "west" ? "Ba-Ba" : "Kephri";
    if (source === "Ba-Ba") {
      cue(c, source, "throw");
      // OBS 2250 begins twenty cycles after the throw.
      effect(c, { graphics: [graphic(2250, c.world.getPlayer().position, 20)] });
    }
    const center = [...c.world.getPlayer().position];
    if (source === "Kephri") {
      // WIKI magic, Aerial Assault increases damage and area. Ranges
      // inferred. OBS 2147 and 1447 in Kephri's room, 2148 four ticks later.
      const wide = f.config.aerialAssault;
      const tiles = circle(center, wide ? 1 : 0, finalFloor).filter((p) => supported(p, f));
      cue(c, source, null, 2147, 4, center);
      effect(c, { graphics: tiles.map((p) => graphic(1447, p)) });
      queue(f, c, 4, "Kephri impact", wide ? [12, 34] : [10, 28], tiles, "magic", { center });
    } else {
      // OBS Outside, 11 group clears. Damage clusters six ticks after
      // 2250, so two rocks can be in flight at once during enrage.
      queue(f, c, 6, "Ba-Ba impact", [10, 28], [center]);
    }
    f.bombAt = c.tick + period;
  }
}

function breakingRow(f, tick) {
  // OBS 2228 launches from the centre in batch one. Each side generally
  // contains runs of four different offsets. Inferred seeded permutations.
  const at = { 32: tick };
  for (const sign of [-1, 1]) {
    const offsets = [];
    for (let i = 1; i < rowWidth(f.edge) / 2; i++) {
      if (!offsets.length) offsets.push(0, 1, 2, 3);
      const choices = offsets.filter((d) => i === 1 || tick + d !== at[32 + sign * (i - 1)]);
      const d = choices[Math.floor(f.random() * choices.length)];
      offsets.splice(offsets.indexOf(d), 1);
      at[32 + sign * i] = tick + d;
    }
  }
  return { y: f.edge, start: tick, at };
}
export function enrage(f, c) {
  if (c.tick === f.lightningAt - 3) cue(c, "restored", "roar"); // OBS 9685
  if (c.tick === f.collapseAt && f.edge > 37) {
    f.fall = breakingRow(f, c.tick);
    f.collapseAt += 18; // OBS north to south every 18 ticks
  }
  const breaking = f.fall?.y === f.edge;
  if (breaking) {
    const player = c.world.getPlayer();
    const [x, y] = player.position;
    if (y === f.edge && f.fall.at[x] === c.tick) {
      const limit = Math.floor(rowWidth(y - 1) / 2);
      c.teleportPlayer([Math.min(32 + limit, Math.max(32 - limit, x)), y - 1], player.facing);
      queue(f, c, 0, "Collapsing floor", [10, 18]);
    }
    if (c.tick === f.fall.start + 3) f.edge--;
  }
  // OBS 1446 warnings in three consecutive ticks per six-tick cycle.
  // OBS 2197 follows three ticks later, even over newly lost tiles.
  const elapsed = c.tick - f.lightningAt;
  const step = elapsed % 6;
  if (elapsed >= 0 && step < 3) {
    if (!step) f.recent = [];
    // OBS upper medians by six-tick burst across eleven distinct Outside
    // clears. Inferred sampling without replacement and last-row scaling.
    const counts = [
      [9, 7, 6],
      [9, 8, 7],
      [9, 8, 6],
      [17, 15, 13],
      [18, 14, 11],
      [18, 13, 11],
      [21, 15, 12],
      [16, 12, 10],
      [15, 13, 9],
      [17, 13, 9],
      [16, 10, 9],
      [17, 11, 10],
      [16, 11, 8],
      [11, 8, 7],
      [11, 8, 6],
      [12, 8, 7],
      [11, 7, 5],
      [12, 7, 4],
    ];
    // OBS both new duos: warnings can coincide with tile removal,
    // never later. Sample before the current batch falls.
    const before = { edge: f.edge, fall: f.fall, tick: c.tick - 1 };
    const pool = finalFloor.filter((p) => supported(p, before) && !f.recent.includes(key(p)));
    // Inferred practice counts. Leave at least one tile clear per burst.
    const practice = f.lastRow
      ? { off: 0, light: 1, heavy: step === 2 ? 2 : 3 }[f.config.lastLightning]
      : undefined;
    const count =
      practice ??
      (f.lastRow ? undefined : counts[Math.floor(elapsed / 6)]?.[step]) ??
      Math.ceil(pool.length * 0.22);
    const tiles = [];
    while (pool.length && tiles.length < count)
      tiles.push(pool.splice(Math.floor(f.random() * pool.length), 1)[0]);
    if (tiles.length) queue(f, c, 3, "Red lightning", [12, 26], tiles);
    f.recent.push(...tiles.map(key));
  }
  return breaking;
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
