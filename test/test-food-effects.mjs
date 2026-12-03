// Food: the cooked moonlight antelope's delayed heal "also cures poison or reduces venom to poison", and the locator orb's
// line on use (WIKI: Cooked moonlight antelope, Locator orb).
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, runScenario } from "../tools/determinism/harness.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
const quiet = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false };
const ANTELOPE = 29143, ORB = 22081, VENOM = 1000000;

async function eat(itemId, poisonVarp) {
  const poison = {}, messages = [];
  await runScenario({
    name: "food", kind: "yama_p3", seed: 3, ticks: 12, startHp: 50, mechanics: quiet, inventory: [itemId],
    script(tick, api) {
      if (tick === 1 && poisonVarp !== undefined) api.player().poisonState = { ...api.player().poisonState, poisonVarp };
      if (tick === 3) api.act({ type: "itemAction", inventoryIndex: 0, option: "default" });
    },
  }, {
    onTick(tick, engine) {
      poison[tick] = engine.player().poisonState.poisonVarp;
      for (const event of engine.getLastTickEvents()) if (event.type === "game_message") messages.push(event.segments.map((segment) => segment.text).join(""));
    },
  });
  return { poison, messages };
}

test("the antelope's delayed heal, 7 ticks after it is eaten, cures poison", { skip }, async () => {
  const { poison } = await eat(ANTELOPE, 6);
  assert.ok(poison[9] > 0, "still poisoned before the delayed heal");
  assert.equal(poison[10], 0);
});

test("and turns venom into poison", { skip }, async () => {
  const { poison } = await eat(ANTELOPE, VENOM + 2);
  assert.ok(poison[9] >= VENOM);
  assert.ok(poison[10] > 0 && poison[10] < VENOM, `poisonVarp ${poison[10]}`);
});

test("the locator orb says it hurts", { skip }, async () => {
  assert.deepEqual((await eat(ORB)).messages, ["The locator orb is unstable and hurts you as you use it."]);
});

// What the rest of the food does, as checked against the wiki (Food/Fast foods, Anglerfish, Cooked karambwan,
// Paddlefish, Corrupted paddlefish): kept here so it stays so.
const ANGLER = 13441, KARAMBWAN = 3144, BREW = 6685, PADDLEFISH = 23874, CORRUPTED = 25958;
async function hpAfter(inventory, slots, startHp) {
  let hp;
  await runScenario({ name: "food-combo", kind: "yama_p3", seed: 3, ticks: 4, startHp, mechanics: quiet, inventory,
    script(tick, api) { if (tick === 3) for (const slot of slots) api.act({ type: "itemAction", inventoryIndex: slot, option: "default" }); } },
    { onTick(tick, engine) { if (tick === 3) hp = engine.player().vitals.hp; } });
  return hp;
}
test("the anglerfish heals 22 at 99 Hitpoints and overheals to 121 at most", { skip }, async () => {
  assert.equal(await hpAfter([ANGLER], [0], 20), 42);
  assert.equal(await hpAfter([ANGLER], [0], 99), 121);
  assert.equal(await hpAfter([ANGLER], [0], 110), 121);
});
// WIKI (Monkfish): heals 16, never over the player's Hitpoints level; ordinary food, so a karambwan goes with it.
test("the monkfish heals 16, to 99 at most, and a karambwan after it on the tick", { skip }, async () => {
  const MONKFISH = 7946;
  assert.equal(await hpAfter([MONKFISH], [0], 20), 36);
  assert.equal(await hpAfter([MONKFISH], [0], 90), 99);
  assert.equal(await hpAfter([MONKFISH, KARAMBWAN], [0, 1], 20), 54);
  assert.equal(await hpAfter([MONKFISH, ANGLER], [0, 1], 20), 36);
});
test("food, a brew and a karambwan on one tick; a karambwan first blocks the food", { skip }, async () => {
  assert.equal(await hpAfter([ANGLER, BREW, KARAMBWAN], [0, 1, 2], 20), 20 + 22 + 16 + 18);
  assert.equal(await hpAfter([KARAMBWAN, ANGLER], [0, 1], 20), 38);
  assert.equal(await hpAfter([PADDLEFISH, CORRUPTED], [0, 1], 20), 56);
});
test("eating adds to a running attack timer: 3 for food, 2 for a karambwan, none for a potion or a ready weapon", { skip }, async () => {
  const nextAttack = async (slots, eatTick) => {
    let next;
    await runScenario({ name: "food-delay", kind: "yama_p3", seed: 3, ticks: eatTick + 1, startHp: 20, mechanics: quiet, equipment: { weapon: 4151 }, inventory: [ANGLER, KARAMBWAN, BREW],
      script(tick, api) {
        if (tick === 1) api.act({ type: "attackTarget", targetId: api.npcs().find((npc) => npc.role === "boss").id });
        if (tick === eatTick) for (const slot of slots) api.act({ type: "itemAction", inventoryIndex: slot, option: "default" });
      } },
      { onTick(tick, engine) { if (tick === eatTick) next = engine.combatSystem.getNextAttackTick(engine.player().id); } });
    return next;
  };
  // The whip attacks on tick 2, so its next attack is due on tick 6.
  assert.deepEqual([await nextAttack([0], 3), await nextAttack([1], 3), await nextAttack([0, 1], 3), await nextAttack([2], 3), await nextAttack([0], 6)], [9, 8, 11, 6, 6]);
});
