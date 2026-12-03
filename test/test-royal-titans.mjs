// The Royal Titans load on their route and are drawn from the trimmed cache (their cave's map square and the squares
// beside it, both titans); with one at 35% they leap onto the strip and charge the
// Elemental Blast, its safe tile on the strip; a titan killed kneels as its other type; both killed is the victory
// screen. The mechanics themselves are digested by the determinism harness
// (tools/determinism/scenarios/royal-titans.mjs) and checked in test-royal-titans-rules.mjs.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const origin = process.env.TEST_ORIGIN;
const browser = await chromium.launch(browserOptions);

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack));
  // A model, an animation or a map square missing from the trimmed cache is logged, not thrown.
  page.on("console", (message) => message.text().includes("Empty container") && errors.push(message.text()));
  for (const [path, marker, probe] of [
    ["**/engine/SimulationEngine.js*", "this.encounter = options.encounter;", "if (options.encounter.kind === 'royal_titans') window.engine = this;"],
    // The first scene built is the fight's (a second, which draws nothing, follows it).
    ["**/encounters/shared/buildScene.js*", "const scene = new Scene();", "window.scene ??= scene;"],
  ]) {
    await page.route(path, async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      assert.ok(body.includes(marker));
      await route.fulfill({ response, body: body.replace(marker, marker + probe) });
    });
  }

  await page.goto(origin + "/royal-titans/");
  await page.waitForFunction(() => window.engine && window.scene, null, { timeout: 60000 });
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 60000 });
  assert.equal(new URL(page.url()).pathname, "/royal-titans/");

  // The player starts in the first of the setups (loadouts.js, the wiki's strategies page), Melee (low level): the
  // dual macuahuitl worn, the Twinflame staff first in a full inventory.
  const setup = await page.evaluate(() => {
    const { equipment, inventory } = engine.player();
    return { weapon: equipment.weapon, first: inventory[0]?.id ?? inventory[0], items: inventory.filter(Boolean).length };
  });
  assert.deepEqual(setup, { weapon: 28997, first: 30634, items: 28 });
  await page.waitForFunction(() => scene.isNpcTypeLoaded(12596) && scene.isNpcTypeLoaded(14147), null, { timeout: 60000 });

  // Branda at 205 of 600, under the 35% that begins the second phase (encounter.js): both leap onto the strip's ends,
  // and the Elemental Blast is charged with its safe tile on the rows between them.
  const late = await page.evaluate(() => {
    engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
    engine.setBossHp(205);
    const state = () => engine.getEncounterSnapshot().state;
    for (let tick = 0; tick < 100 && !state().blast; tick++) engine.advanceTick(engine.player().position);
    const { phase, branda, eldric, blast } = state();
    return { phase, landed: [branda.landed, eldric.landed], safe: blast?.safe ?? null };
  });
  assert.equal(late.phase, "two");
  assert.deepEqual(late.landed, [true, true]);
  assert.ok(late.safe && late.safe[0] >= 29 && late.safe[0] <= 33 && late.safe[1] >= 28 && late.safe[1] <= 34, JSON.stringify(late.safe));

  // Branda killed: she kneels as her other type (14148), drawn in place of the one she fought as.
  await page.evaluate(() => engine.setBossHp(0));
  await page.waitForFunction(() => scene.npcInstanceManager.instanceRegistry.get(scene.getNpcRenderInstanceId("branda"))?.npcTypeId === 14148, null, { timeout: 60000, polling: 100 });
  // The health bar goes to Eldric, the one left.
  await page.waitForFunction(() => document.querySelector(".boss-hp__name")?.textContent.includes("Eldric"), null, { timeout: 30000, polling: 100 });

  // Eldric at 1, and the player's own attack kills him; the application's own loop ends the fight.
  await page.evaluate(() => {
    window.finish = setInterval(() => {
      const eldric = engine.worldState.getNpc("eldric");
      if (!eldric?.alive) return clearInterval(window.finish);
      eldric.vitals.hp = 1;
      if (engine.player().attackTarget !== "eldric") engine.queueAttackTarget("eldric");
    }, 200);
  });
  await page.waitForFunction(() => engine.getEncounterOutcome().phase === "victory" && document.body.innerText.includes("THE ROYAL TITANS DEFEATED"), null, { timeout: 180000 });
  assert.deepEqual(errors, []);
  console.log("The Royal Titans loaded on /royal-titans/, leapt onto the strip, charged the Elemental Blast, knelt, and were won");
} finally {
  await browser.close();
}
