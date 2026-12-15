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
      // A cold cache builds both rooms and every detachable floor tile
      // before the first frame. Give it the same budget as navigation.
      { timeout: 300000 },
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
  // Inspect the actual draw queue from the app loop, including a rewind
  // back to the tomb. Waiting on ticks alone can miss a broken scene.
  await page.evaluate(() => {
    const build = scene.build.bind(scene);
    scene.build = (...args) => {
      const queue = build(...args);
      const ids = queue.commands.map((c) => c.meshId);
      window.room = {
        fragments: ids.filter((id) => id?.startsWith?.("wardens-tile-")).length,
        lightning: ids.includes("wardens-lightning"),
        waves: ids.includes("wardens-waves"),
        phase: args[0].simulationState.encounter.state.phase,
        voidRoom: ids.includes("wardens-15696"),
        ruins: ids.includes("wardens-ruins"),
        // A cache row can produce both an opaque and a transparent mesh.
        rows: new Set(
          ids.flatMap((id) => {
            const match = /^wardens-row-(\d+)/.exec(id);
            return match ? [Number(match[1])] : [];
          }),
        ).size,
        tomb: queue.commands.some((c) => scene.cachedTerrainMeshes.includes(c)),
      };
      return queue;
    };
  });
  for (const start of ["wave4", "final", "enrage", "lastRow", "shield"]) {
    await page.evaluate((wardenStart) => {
      const config = { wardenStart, wardenLevel: wardenStart === "wave4" ? "500" : "0" };
      engine.reset(undefined, undefined, config);
      engine.setMechanicsConfig({ ...engine.mechanicsConfig, ...config });
      if (wardenStart === "wave4") engine.advanceTick(engine.getState().playerPosition);
      if (wardenStart === "lastRow") engine.advanceTick(engine.getState().playerPosition);
    }, start);
    await page.waitForFunction(
      (phase) => window.room?.phase === phase,
      start === "wave4" ? "siphons" : start === "lastRow" ? "enrage" : start,
      {
        timeout: 120000,
      },
    );
    if (start === "lastRow") await page.waitForFunction(() => window.room?.rows === 1 && window.room.lightning);
    const room = await page.evaluate(() => window.room);
    if (start === "lastRow") {
      assert.equal(room.fragments, 0);
      const cells = await page.evaluate(() => Array.from(scene.rowTimers.children, (c) => c.textContent));
      assert.equal(cells.length, 9);
      assert.ok(cells.some((v) => v !== "·"));
      assert.deepEqual(await page.evaluate(() => engine.getState().playerPosition), [32, 37]);
    }
    assert.equal(room.voidRoom, start !== "shield");
    assert.equal(room.ruins, start !== "shield");
    assert.equal(room.tomb, start === "shield");
    if (start === "final") assert.equal(room.rows, 9); // CACHE tapered rows on plane 1
    if (start === "shield") assert.equal(room.rows, 0);
    if (start === "enrage") {
      await page.evaluate(() => {
        for (let i = 0; i < 4; i++) engine.advanceTick(engine.getState().playerPosition);
      });
      await page.waitForFunction(() => window.room?.lightning && window.room.fragments > 0, null, {
        timeout: 120000,
      });
      assert.equal(await page.evaluate(() => window.room.rows), 8);
      assert.ok(await page.evaluate(() => window.room.ruins));
    }
    if (start === "wave4") {
      assert.ok(room.waves);
      assert.equal(room.rows, 9);
      assert.equal(await page.evaluate(() => engine.getEncounterSnapshot().state.activeSkulls.length), 0);
      await page.evaluate(() => {
        for (let i = 0; i < 4; i++) engine.advanceTick(engine.getState().playerPosition);
      });
      assert.equal(await page.evaluate(() => engine.getEncounterSnapshot().state.activeSkulls.length), 6);
      assert.deepEqual(await page.evaluate(() => engine.worldState.getNpc("restored").vitals), {
        hp: 528,
        maxHp: 2640,
      });
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
