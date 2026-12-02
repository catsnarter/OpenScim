// The setup screen's catalogue (application.js, buildCatalog) takes a consumable of the engine's only when the table
// CONSUMABLE_ITEM_NAMES names it; without a name it is shown as an unsupported item and is not offered in the picker.
// Every dose of the Chambers of Xeric's potions (engine/consumables.js) is named there, as the cache names it.
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { objTypeLoader } = await loadEnvironment();
const { getConsumableDefinition } = await import("../client/engine/consumables.js");

const app = fs.readFileSync(new URL("../client/assets/application.js", import.meta.url), "utf8");
const start = app.indexOf("var CONSUMABLE_ITEM_NAMES = {");
const block = app.slice(start, app.indexOf("\n};", start));
const names = new Map([...block.matchAll(/^\s*(\d+): "([^"]*)",?$/gm)].map(([, id, name]) => [Number(id), name]));

// CACHE: the revitalisation (+), the prayer enhance (+), Xeric's aid and the overload, each strength the engine has.
const raidPotionIds = [20957, 20958, 20959, 20960, ...Array.from({ length: 28 }, (_, index) => 20969 + index)];
for (const id of raidPotionIds) {
  assert.ok(getConsumableDefinition(id), `${id} is a consumable of the engine's`);
  assert.equal(names.get(id), objTypeLoader.load(id).name, `${id} named as the cache names it`);
}
console.log(`Raid potions: all ${raidPotionIds.length} doses named in the setup screen's catalogue`);
process.exit(0);
