// Moia loads on her route and is drawn from the trimmed cache (her room's map
// square, her and her binders); she comes on the room's west side and her
// binders rise, each with its sound; her throws are heard; enraged, she is not
// drawn while she is away and is drawn again in the middle, and her call for her
// binders' strength is heard (Vorbis recordings); she dies, her death
// animation played, into the victory screen. The mechanics themselves are
// digested by the determinism harness (tools/determinism/scenarios/moia.mjs) and
// fought out in test/test-moia-rules.mjs.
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
  // The sounds it plays, by id (as test-archive-guardian.mjs hears them).
  await page.addInitScript(() => {
    window.soundIds = new WeakMap();
    window.playedSounds = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      playedSounds.push(soundIds.get(this.buffer));
      return start.apply(this, args);
    };
  });
  for (const [path, marker, probe] of [
    ["**/application.js*", "this.bufferCache.set(h2, h8);", "soundIds.set(h8,h2);"],
    ["**/engine/SimulationEngine.js*", "this.encounter = options.encounter;", "if (options.encounter.kind === 'moia') window.engine = this;"],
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

  await page.goto(origin + "/moia/");
  await page.waitForFunction(() => window.engine && window.scene, null, { timeout: 60000 });
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 60000 });
  assert.equal(new URL(page.url()).pathname, "/moia/");
  // A click lets the page's audio start, as a player's would.
  await page.mouse.click(640, 700);

  // The first setup (loadouts.js): the Twisted bow.
  assert.equal(await page.evaluate(() => engine.player().equipment.weapon), 20997);

  // She comes on the west side; her eight binders rise and are drawn, each heard rising (OBS: 9140), and her
  // throws (OBS: 12482 to 12484).
  await page.evaluate(() => engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true }));
  await page.waitForFunction(() => {
    const drawn = [...scene.npcInstanceManager.instanceRegistry.values()];
    return drawn.filter((instance) => instance.npcTypeId === 16670).length === 8 && drawn.some((instance) => instance.npcTypeId === 16667);
  }, null, { timeout: 30000 });
  await page.waitForFunction(() => playedSounds.includes(9140) && [12482, 12483, 12484].some((id) => playedSounds.includes(id)), null, { timeout: 30000 });

  // Enraged: away, she is not drawn; back in the middle, she is.
  await page.evaluate(() => engine.setBossHp(500));
  await page.waitForFunction(() => engine.getEncounterSnapshot().state.phase === "away", null, { timeout: 30000 });
  await page.waitForFunction(() => !scene.npcInstanceManager.instanceRegistry.has(scene.getNpcRenderInstanceId("moia")), null, { timeout: 10000 });
  await page.waitForFunction(() => engine.getEncounterSnapshot().state.phase === "enraged", null, { timeout: 30000 });
  await page.waitForFunction(() => {
    const drawn = scene.npcInstanceManager.instanceRegistry.get(scene.getNpcRenderInstanceId("moia"));
    return drawn?.npcTypeId === 16667;
  }, null, { timeout: 10000 });
  // "Useless corpses... Give me your strength!" (14787): its frames' sounds, Vorbis recordings of the cache (12806 to
  // 12811), decoded (client/audio/vorbis.js).
  await page.waitForFunction(() => [12806, 12807, 12808, 12809, 12810, 12811].some((id) => playedSounds.includes(id)), null, { timeout: 30000 });

  // Killed, she plays her death (14784), into the victory screen.
  await page.evaluate(() => engine.setBossHp(0));
  await page.waitForFunction(() => {
    const dying = scene.npcInstanceManager.dyingInstances?.get(scene.getNpcRenderInstanceId("moia"))?.instance;
    return dying?.animController?.primaryTrack?.clip?.seqId === 14784;
  }, null, { timeout: 30000, polling: 50 });
  await page.waitForFunction(() => engine.getEncounterOutcome().phase === "victory" && document.body.innerText.includes("MOIA DEFEATED"), null, { timeout: 120000 });
  assert.deepEqual(errors, []);
  console.log("moia: ok");
} finally {
  await browser.close();
}
