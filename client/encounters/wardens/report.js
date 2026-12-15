// Each combat tick belongs to one phase. Include waking in P1, all
// core cycles and restoration in P2, and the skull waves in P3.
export function combatPhase(phase) {
  if (phase === "obelisk" || phase === "waking") return "P1";
  if (phase === "final" || phase === "siphons") return "P3";
  if (phase === "enrage") return "Enrage";
  return "P2";
}

function duration(ticks) {
  const tenths = ticks * 6; // WIKI one game tick lasts 0.6 s
  return (
    Math.floor(tenths / 600) + ":" + String(Math.floor(tenths / 10) % 60).padStart(2, "0") + "." + (tenths % 10)
  );
}

// WIKI both solo room tasks require Normal mode or higher. The shared
// tracker checks victory, practice and assisted-run eligibility separately.
export const roomJudges = {
  "Down Do Specs": {
    check: ({ facts: f }) => f.full && Number(f.options.wardenLevel) >= 150 && f.downs > 0 && f.downs <= 2,
  },
  "Better get movin'": {
    check: ({ facts: f }) =>
      f.full &&
      Number(f.options.wardenLevel) >= 150 &&
      f.side === "east" &&
      f.options.wardenSpeed === "insanity" &&
      f.options.stayVigilant &&
      f.options.aerialAssault,
  },
};

// WIKI Perfect Wardens requires a team of two or more. Give solo feedback
// only. Inferred classification of avoidable damage from recorded sources.
function avoidable(hit) {
  if (hit.targetId !== "player" || !(hit.effectiveDamage > 0)) return false;
  const source = hit.source ?? "";
  if (source === "Energy absorption" || source.endsWith(" charged shot")) return false;
  if (/^(Akkha|Zebak|Warden|Divine projectile) (magic|range|melee)$/.test(source))
    return hit.prayedCorrectly === false;
  return / drones$|^Obelisk |^(Imprisonment|Trough discharge|Floor slam|Red lightning|Collapsing floor|Siphon shockwave|Kephri impact|Ba-Ba impact)$/.test(
    source,
  );
}

function practiceChecks({ config, full, downs, side, won }, damageHistory) {
  const facts = { options: config, full, downs, side };
  const missing = [
    !full && "Full fight",
    !(Number(config.wardenLevel) >= 150) && "Level 150+",
    !config.ancientHaste && "Ancient Haste",
    !config.acceleration && "Acceleration",
    !config.penetration && "Penetration",
    config.wardenSpeed !== "insanity" && "Insanity",
  ].filter(Boolean);
  const errors = damageHistory.filter(avoidable);
  const first = errors[0];
  return [
    {
      title: "Solo task criteria",
      rows: Object.entries(roomJudges).map(([name, judge]) => [
        name,
        !won ? "Incomplete" : judge.check({ facts }) ? "Met" : "Unmet",
      ]),
    },
    {
      title: "Perfect Wardens · practice only",
      rows: [
        ["Team required", "2+ players"],
        ["Setup", missing.length ? "Needs " + missing.join(", ") : "Ready"],
        ["Avoidable hits", String(errors.length)],
        ...(first
          ? [["First hit", first.source + (first.tick != null ? " · " + duration(first.tick) : "")]]
          : []),
      ],
    },
  ];
}

export function fightReport({ encounter, damageHistory }) {
  const { phaseTicks, coreWindows, config, full, waveHistory = [] } = encounter.state;
  if (!phaseTicks || !coreWindows) return null; // older recordings
  const incoming = new Map();
  let damageDealt = 0,
    missed = 0,
    checked = 0;
  const cores = coreWindows.map((window) => ({
    ...window,
    damage: 0,
    first: null,
  }));
  for (const hit of damageHistory) {
    if (hit.targetId === "player") {
      const source = hit.source || "Other";
      const row = incoming.get(source) ?? { damage: 0, misses: 0 };
      row.damage += hit.effectiveDamage;
      if (typeof hit.prayedCorrectly === "boolean" && hit.attackType !== "typeless") {
        checked++;
        if (!hit.prayedCorrectly) {
          row.misses++;
          missed++;
        }
      }
      incoming.set(source, row);
    } else if (hit.source === "PlayerAttack") {
      const loss = Math.max(0, hit.hpBefore - hit.hpAfter);
      damageDealt += loss;
      if (hit.targetId !== "core" || !loss) continue;
      const core = cores.find((w) => hit.tick >= w.opensAt && hit.tick < w.closesAt);
      if (core) {
        core.damage += loss;
        core.first ??= hit.tick;
      }
    }
  }
  const damage = [...incoming]
    .filter(([, row]) => row.damage || row.misses)
    .sort((a, b) => b[1].damage - a[1].damage)
    .map(([source, row]) => [source, row.damage + " HP" + (row.misses ? " · " + row.misses + " missed" : "")]);
  return {
    damageDealt,
    summary: "Fight breakdown · " + missed + " missed prayer" + (missed === 1 ? "" : "s"),
    sections: [
      {
        title: (full ? "Phase times" : "Practice times") + " · Level " + config.wardenLevel,
        rows: Object.entries(phaseTicks).map(([phase, ticks]) => [
          phase,
          duration(ticks) + " · " + ticks + "t",
        ]),
      },
      ...(cores.length
        ? [
            {
              title: "Core damage · first hit delay",
              rows: cores.map((w) => [
                "Down " + w.down,
                w.damage +
                  " HP (" +
                  Math.round((w.damage * 100) / w.maxHp) +
                  "%) · " +
                  (w.first === null ? "no hit" : "+" + (w.first - w.opensAt) + "t"),
              ]),
            },
          ]
        : []),
      {
        title: "Damage taken · missed prayers",
        rows: [["Prayer checks", missed + " of " + checked + " missed"], ...damage],
      },
      ...(waveHistory.length
        ? [
            {
              title: "Energy Siphon · skulls reversed",
              rows: waveHistory.map((wave) => [
                "Wave " + wave.wave + " · " + wave.reversed + "/" + wave.total,
                [
                  wave.result,
                  wave.clearTicks == null ? null : wave.clearTicks + "t",
                  wave.reflected == null ? null : wave.reflected + " HP reflected",
                ]
                  .filter(Boolean)
                  .join(" · "),
              ]),
            },
          ]
        : []),
      ...practiceChecks(encounter.state, damageHistory),
    ],
  };
}
