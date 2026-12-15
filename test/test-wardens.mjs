import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (/Empty container|Failed to load terrain/.test(msg.text())) errors.push(msg.text());
  });
  for (const [path, marker, probe] of [
    [
      "**/engine/SimulationEngine.js*",
      "this.encounter = options.encounter;",
      'if(options.encounter.kind==="wardens")window.engine=this;',
    ],
    ["**/encounters/shared/buildScene.js*", "const scene = new Scene();", "window.scene=scene;"],
  ]) {
    await page.route(path, async (route) => {
      const response = await route.fetch(),
        body = await response.text();
      assert.ok(body.includes(marker));
      await route.fulfill({ response, body: body.replace(marker, marker + probe) });
    });
  }
  await page.goto(process.env.TEST_ORIGIN + "/wardens/", { timeout: 300000, waitUntil: "domcontentloaded" });
  await page
    .waitForFunction(
      () =>
        window.engine &&
        window.scene &&
        scene.isTerrainLoaded() &&
        scene.isPlayerLoaded() &&
        scene.isNpcLoaded() &&
        scene.isLocsLoaded(),
      null,
      { timeout: 120000 },
    )
    .catch((e) => {
      throw new Error(errors.join("\n") || e.message);
    });
  const result = await page.evaluate(() => {
    // CACHE obelisk, both Wardens, cores, siphon and phantoms.
    const models = [11751, 11753, 11756, 11761, 11762, 11770, 11771, 11772, 11774, 11775, 11776, 11777];
    return {
      missing: models.filter((id) => !scene.isNpcTypeLoaded(id)),
      phase: engine.getEncounterSnapshot().state.phase,
      actors: engine.worldState
        .getNpcs()
        .map((n) => n.id)
        .sort(),
      inventory: engine.player().inventory.filter(Boolean).length,
    };
  });
  assert.deepEqual(result, { missing: [], phase: "obelisk", actors: ["east", "obelisk", "west"], inventory: 28 });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
