// Potions, as checked against the wiki (Forgotten brew, Saradomin brew, Armadyl brew, Super restore, Prayer potion,
// Super combat potion, Divine super combat potion): the Forgotten brew restores Prayer "up to 5% over the player's
// base Prayer level", a divine potion refused at 10 Hitpoints says so, and the rest is kept here so it stays so.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, runScenario } from "../tools/determinism/harness.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
const quiet = { autoPrepot: false, yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false };
const FORGOTTEN_BREW = 27629, SARA_BREW = 6685, ARMADYL_BREW = 31650, SUPER_RESTORE = 3024, PRAYER_POTION = 2434,
  SUPER_COMBAT = 12695, DIVINE_SUPER_COMBAT = 23685, HOLY_WRENCH = 6714;

// Drinks the potions in the given slots on tick 3, after setting prayer points and stats on tick 1; returns the
// player's state on tick 3.
async function drink(inventory, slots, { points, startHp = 99, drained } = {}) {
  let after;
  await runScenario({
    name: "potion", kind: "yama_p3", seed: 3, ticks: 4, startHp, mechanics: quiet, inventory,
    script(tick, api) {
      const player = api.player();
      if (tick === 1 && points !== undefined) {
        player.prayerState = { ...player.prayerState, points };
        player.stats = { ...player.stats, prayer: { ...player.stats.prayer, current: points } };
      }
      if (tick === 1 && drained !== undefined) {
        const stats = { ...player.stats };
        for (const name of ["attack", "strength", "defence", "ranged", "magic"]) stats[name] = { ...stats[name], current: drained };
        player.stats = stats;
      }
      if (tick === 3) for (const slot of slots) api.act({ type: "itemAction", inventoryIndex: slot, option: "default" });
    },
  }, {
    onTick(tick, engine) {
      if (tick !== 3) return;
      const player = engine.player();
      const level = (name) => player.stats[name].current;
      after = { hp: player.vitals.hp, points: player.prayerState.points, attack: level("attack"), strength: level("strength"),
        defence: level("defence"), ranged: level("ranged"), magic: level("magic"), slot0: player.inventory[0]?.id,
        messages: engine.getLastTickEvents().filter((event) => event.type === "game_message").map((event) => event.segments.map((segment) => segment.text).join("")) };
    },
  });
  return after;
}

test("the forgotten brew restores 11 Prayer at 99, up to 103", { skip }, async () => {
  assert.equal((await drink([FORGOTTEN_BREW], [0], { points: 50 })).points, 61);
  assert.equal((await drink([FORGOTTEN_BREW], [0], { points: 90 })).points, 101);
  assert.equal((await drink([FORGOTTEN_BREW], [0], { points: 99 })).points, 103);
  assert.equal((await drink([FORGOTTEN_BREW], [0], { points: 103 })).points, 103);
});

test("its Magic boost and its drains: +10 Magic, -11 Attack, Strength and Defence at 99", { skip }, async () => {
  const after = await drink([FORGOTTEN_BREW], [0]);
  assert.deepEqual([after.magic, after.attack, after.strength, after.defence], [109, 88, 88, 88]);
});

test("other prayer restores still stop at the base level", { skip }, async () => {
  assert.equal((await drink([PRAYER_POTION], [0], { points: 90 })).points, 99);
  assert.equal((await drink([SUPER_RESTORE], [0], { points: 90 })).points, 99);
  assert.equal((await drink([PRAYER_POTION], [0], { points: 50 })).points, 50 + 31);
  assert.equal((await drink([PRAYER_POTION, HOLY_WRENCH], [0], { points: 50 })).points, 50 + 33);
  assert.equal((await drink([SUPER_RESTORE], [0], { points: 50 })).points, 50 + 32);
});

test("the Saradomin brew heals 16 over the base, +21 Defence, -11 Attack, Strength, Ranged and Magic at 99", { skip }, async () => {
  const after = await drink([SARA_BREW], [0]);
  assert.deepEqual([after.hp, after.defence, after.attack, after.strength, after.ranged, after.magic], [115, 120, 88, 88, 88, 88]);
});

test("the Armadyl brew heals 11 over the base, +13 Ranged, -11 Attack, Strength, Defence and Magic at 99", { skip }, async () => {
  const after = await drink([ARMADYL_BREW], [0]);
  assert.deepEqual([after.hp, after.ranged, after.attack, after.strength, after.defence, after.magic], [110, 112, 88, 88, 88, 88]);
});

test("a super restore brings drained stats up by 32 at 99", { skip }, async () => {
  const after = await drink([SUPER_RESTORE], [0], { drained: 50 });
  assert.deepEqual([after.attack, after.magic], [82, 82]);
});

test("the super combat potion: +19 Attack, Strength and Defence at 99; the divine one also hits for 10", { skip }, async () => {
  const plain = await drink([SUPER_COMBAT], [0]);
  assert.deepEqual([plain.attack, plain.strength, plain.defence, plain.hp], [118, 118, 118, 99]);
  const divine = await drink([DIVINE_SUPER_COMBAT], [0]);
  assert.deepEqual([divine.attack, divine.hp], [118, 89]);
  const refused = await drink([DIVINE_SUPER_COMBAT], [0], { startHp: 10 });
  assert.deepEqual([refused.attack, refused.hp, refused.slot0], [99, 10, DIVINE_SUPER_COMBAT], "needs more than 10 Hitpoints");
  assert.deepEqual(refused.messages, ["You need more than 10 hitpoints to survive the power of a divine potion."]);
  assert.deepEqual((await drink([DIVINE_SUPER_COMBAT], [0], { startHp: 11 })).messages, []);
});
