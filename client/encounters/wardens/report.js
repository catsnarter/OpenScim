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
    Math.floor(tenths / 600) +
    ":" +
    String(Math.floor(tenths / 10) % 60).padStart(2, "0") +
    "." +
    (tenths % 10)
  );
}

export function fightReport({ encounter, damageHistory }) {
  const { phaseTicks, coreWindows, config, full } = encounter.state;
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
      if (
        typeof hit.prayedCorrectly === "boolean" &&
        hit.attackType !== "typeless"
      ) {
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
      const core = cores.find(
        (w) => hit.tick >= w.opensAt && hit.tick < w.closesAt,
      );
      if (core) {
        core.damage += loss;
        core.first ??= hit.tick;
      }
    }
  }
  const damage = [...incoming]
    .filter(([, row]) => row.damage || row.misses)
    .sort((a, b) => b[1].damage - a[1].damage)
    .map(([source, row]) => [
      source,
      row.damage + " HP" + (row.misses ? " · " + row.misses + " missed" : ""),
    ]);
  return {
    damageDealt,
    summary:
      "Fight breakdown · " +
      missed +
      " missed prayer" +
      (missed === 1 ? "" : "s"),
    sections: [
      {
        title:
          (full ? "Phase times" : "Practice times") +
          " · Level " +
          config.wardenLevel,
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
                  (w.first === null
                    ? "no hit"
                    : "+" + (w.first - w.opensAt) + "t"),
              ]),
            },
          ]
        : []),
      {
        title: "Damage taken · missed prayers",
        rows: [
          ["Prayer checks", missed + " of " + checked + " missed"],
          ...damage,
        ],
      },
    ],
  };
}
