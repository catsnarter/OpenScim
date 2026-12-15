import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack));
  page.on("console", (msg) => {
    if (/Empty container/.test(msg.text())) errors.push(msg.text());
  });
  await page.route("**/encounters/shared/buildScene.js*", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    const marker = "const scene = new Scene();";
    assert.ok(body.includes(marker));
    await route.fulfill({ response, body: body.replace(marker, marker + "window.scene = scene;") });
  });
  await page.goto(process.env.TEST_ORIGIN + "/sarachnis/", { timeout: 120000 });
  // CACHE boss and both spawn models
  await page
    .waitForFunction(
      () =>
        window.scene &&
        scene.isTerrainLoaded() &&
        scene.isLocsLoaded() &&
        scene.isPlayerLoaded() &&
        scene.isNpcLoaded() &&
        [8713, 8714, 8715].every((id) => scene.isNpcTypeLoaded(id)),
      null,
      { timeout: 120000 },
    )
    .catch((error) => {
      throw new Error(errors.join("\n") || error.message);
    });
  assert.equal(new URL(page.url()).pathname, "/sarachnis/");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
