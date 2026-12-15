import { buildScene } from "../shared/buildScene.js";
import { mapSquare } from "./encounter.js";
import { ids, name, other } from "./actors.js";
import { markers } from "./floor.js";
import { drawPlatform, loadPlatform } from "./platform.js";

// CACHE sequence and spot IDs. OBS 11762 east, west, both. Paired 11761 clips inferred.
const preload = (npcTypeId, idleSeqId, attackClips = {}, extra = {}) => ({
  npcTypeId,
  idleSeqId,
  attackClips,
  ...extra,
});
const renderConfig = {
  terrainMapSquare: mapSquare,
  locRender: { bounds: null, levels: [0], excludedLocIds: [45627, 45747] }, // CACHE static obelisk
  spotAnimIds: [
    2177, 2179, 2181, 2187, 2197, 2198, 2204, 2206, 2208, 2210, 2224, 2225, 2227, 2235, 2237, 2238, 2240, 2241,
  ],
  preloadNpcTypes: [
    preload(ids.obelisk, 9720, { charge: 9721 }),
    preload(ids.broken, 9723, { charge: 9724, beam: 9728 }),
    preload(ids.skull, 9736),
    ...[ids.west, ids.east].flatMap((side) => [
      preload(side.statue, 9665, { release: 9667 }),
      preload(side.core, 9704),
      preload(side.down, 9671, { kneel: 9670 }),
      ...side.shield.map((id) =>
        preload(id, 9653, { melee: 9659, range: 9660, magic: 9661, rise: 9672 }, { walkSeqId: 9649 }),
      ),
      preload(
        side.final,
        9657,
        {
          ...(side === ids.east ? { east: 9675, west: 9677, both: 9679 } : { east: 9674, west: 9676, both: 9678 }),
          siphon: 9682,
          enrage: 9684,
          roar: 9685,
        },
        { deathSeqId: 9663, bossDeathAnimationEnabled: true },
      ),
    ]),
    preload(11774, 9618, { spit: 9626 }),
    preload(11775, 9738, { throw: 9743 }),
    preload(11776, 9572),
    preload(11777, 9764),
  ],
};
function hint(s) {
  const phase = phaseHint(s);
  const shot = s.incoming;
  if (!shot) return phase;
  if (shot.source.endsWith(" charged shot"))
    return (
      phase + "\n" + shot.source + " · Max " + shot.baseDamage[1] + " · Impact in " + (shot.due - s.tick) + "t"
    );
  const respond = shot.bind
    ? "Move off the marked tile"
    : "Protect from " + { range: "Missiles", magic: "Magic", melee: "Melee" }[shot.attackType];
  return phase + "\n" + respond + "  ·  Impact in " + (shot.due - s.tick) + "t";
}
function phaseHint(s) {
  const remaining = Math.max(0, s.deadline - s.tick);
  if (s.waveEnd) return "Shockwave  ·  Run across the moving edge  ·  " + (s.waveEnd - s.tick) + " ticks";
  switch (s.phase) {
    case "obelisk":
      return "Block a trough to choose the other Warden";
    case "waking":
      return name(s.side) + " awakens";
    case "falling":
      return "Core incoming  ·  " + remaining + " ticks";
    case "rising":
      return name(s.side) + " rises  ·  Switch to " + (s.style === "range" ? "Ranged" : "Magic");
    case "shield":
      return (
        name(s.side) +
        "  ·  Use " +
        (s.style === "range" ? "Ranged" : "Magic") +
        "  ·  Core " +
        s.coreHp +
        (s.side === "east" && !s.incoming ? "\nProtect from Melee up close" : "")
      );
    case "core":
      return "Melee the core  ·  " + remaining + " ticks  ·  " + s.coreHp + " HP";
    case "defeated":
      return "Core destroyed";
    case "restoring":
      return name(other(s.side)) + " returns in " + remaining + " ticks";
    case "siphons":
      if (s.tick < s.spawnAt)
        return (
          "Skulls " + s.waves + "/4  ·  Spawn in " + (s.spawnAt - s.tick) + "t  ·  Step off the numbered tiles"
        );
      return (
        "Skulls " +
        s.waves +
        "/4  ·  " +
        s.activeSkulls.length +
        " left  ·  " +
        remaining +
        " ticks\nMelee or run inward across the wave"
      );
    case "enrage":
      if (s.config.wardenStart === "lastRow")
        return "Last row  ·  Lightning " + s.config.lastLightning + "  ·  Phantoms " + s.config.lastPhantoms;
      if (s.fall?.y === s.edge) return "Row breaking  ·  Move south";
      return s.collapseAt === null
        ? "Last row  ·  Dodge the lightning"
        : "Enrage  ·  " + (s.edge - 36) + " rows  ·  Collapse in " + (s.collapseAt - s.tick) + "t";
    default:
      return "Safe lane  ·  " + { east: "West", west: "East", both: "Centre" }[s.slam];
  }
}
// CACHE nine tiles on y37. Keep the timer readable behind hitsplats.
function updateRowTimers(panel, s, position) {
  panel.hidden = s.phase !== "enrage" || s.edge !== 37;
  if (panel.hidden) return;
  const timers = new Map();
  for (const h of [...s.warnings, ...s.strikes]) {
    for (const [x, y] of h.tiles) {
      if (y !== 37) continue;
      const left = h.due - s.tick;
      if (timers.has(x) && timers.get(x).left <= left) continue;
      timers.set(x, { left, source: h.source });
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = i + 28;
    const cell = panel.children[i];
    const onTile = x === position?.[0];
    const hit = timers.get(x);
    const text = hit ? String(hit.left || "×") : "·";
    if (cell.textContent !== text) cell.textContent = text;
    cell.style.background = !hit
      ? "#243139"
      : hit.left <= 1
        ? "#a52132"
        : hit.source === "Red lightning"
          ? "#67213b"
          : "#824317";
    cell.style.borderColor = onTile ? "#6ce9ff" : "#605449";
    cell.style.color = onTile ? "#96f3ff" : "#fff2ce";
  }
}
// Keep UI state in the scene. Rewinding reconstructs both the cue and the floor.
export const presentation = (BaseScene) => ({
  kind: "wardens",
  renderConfig,
  sceneBuilder(context) {
    class WardensScene extends BaseScene {
      async loadLocs(loader, entries) {
        await super.loadLocs(loader, entries);
        if (this._disposed) return;
        this.voidLoad ??= loadPlatform(this, loader);
        this.platform = await this.voidLoad;
        if (this._disposed) this.platform.dispose();
      }
      isLocsLoaded() {
        return !!this.platform && super.isLocsLoaded();
      }
      build(input, ...rest) {
        const s = input.simulationState?.encounter?.state;
        if (!s?.phase) return super.build(input, ...rest);
        const options = input.options ?? {};
        if (!this.hintElement) {
          const label = document.createElement("div");
          label.style.cssText =
            "position:fixed;top:76px;left:50%;transform:translateX(-50%);z-index:4;pointer-events:none;background:#14151bdb;border:1px solid #997548;border-radius:3px;padding:6px 12px;font:600 13px system-ui;color:#ffdf9e;max-width:65vw;text-align:center";
          label.style.whiteSpace = "pre-line";
          this.hintElement = label;
          this.hintText = document.createElement("div");
          this.rowTimers = document.createElement("div");
          this.rowTimers.style.marginTop = "5px";
          for (let i = 0; i < 9; i++) {
            const cell = document.createElement("span");
            cell.style.cssText =
              "display:inline-block;margin:0 1px;width:20px;line-height:19px;border:2px solid;border-radius:2px;font:700 14px/19px monospace";
            this.rowTimers.append(cell);
          }
          label.append(this.hintText, this.rowTimers);
          document.body.append(label);
        }
        const message = (s.config.wardenLevel === "0" ? "" : "RL " + s.config.wardenLevel + "  ·  ") + hint(s);
        if (this.hintText.textContent !== message) this.hintText.textContent = message;
        if (this.markerState !== s || this.markerMode !== options.renderMode) {
          updateRowTimers(this.rowTimers, s, input.simulationState.playerPosition);
          this.markerState = s;
          this.markerMode = options.renderMode;
          this.tiles = markers(s, options.renderMode === "2d");
        }
        const queue = super.build(
          {
            ...input,
            options: { ...options, showTileMarkers: true },
            tileMarkers: [...(options.showTileMarkers ? (input.tileMarkers ?? []) : []), ...this.tiles],
          },
          ...rest,
        );
        if (this.platform && options.renderMode !== "2d" && ["final", "siphons", "enrage"].includes(s.phase)) {
          drawPlatform(this, queue, s, input.interpolatedTick ?? s.tick);
        }
        return queue;
      }
      dispose(...rest) {
        this.platform?.dispose();
        this.hintElement?.remove();
        return super.dispose?.(...rest);
      }
    }
    return buildScene(WardensScene, renderConfig, context);
  },
  defaultCamera: { yaw: 0, pitch: -58, zoom: 285 }, // inferred
  presentation: {
    title: "The Wardens",
    tagline: "Tombs of Amascut • Solo",
    blurb: "Choose your opponent at the obelisk, expose its core and survive the final stand.",
    setupContext:
      "Block the orange east trough for Elidinis or the blue west trough for Tumeken. Switch styles at each shield and use melee on cores and siphons. Follow the green lane and step off marked hazards.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Tombs_of_Amascut/Strategies#The_Wardens",
  },
});
