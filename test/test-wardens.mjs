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
    const models = [
      11751, 11753, 11756, 11761, 11762, 11763, 11764, 11770, 11771, 11772, 11773, 11774, 11775, 11776, 11777,
    ];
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
  assert.deepEqual(result, {
    missing: [],
    phase: "obelisk",
    actors: ["east", "obelisk", "west"],
    inventory: 28,
  });
  if (process.env.WARDENS_PROFILE === "1") {
    const { profileWardens } = await import("./wardens-profile.mjs");
    await profileWardens(page);
  }
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 120000 });
  const practice = page.getByRole("button", { name: "Practice", exact: true }).first();
  await practice.click();
  const group = (name) => page.getByRole("radiogroup", { name, exact: true });
  const presets = group("Invocation presets");
  await presets.getByRole("radio", { name: "500" }).click();
  const selected = (name) => group(name).locator('[aria-checked="true"]').innerText();
  assert.equal(await selected("Raid level"), "500");
  assert.equal(await selected("Floor slams"), "Insanity");
  await group("Raid level").getByRole("radio", { name: "350" }).click();
  assert.equal(await presets.locator('[aria-checked="true"]').count(), 0);
  assert.equal(await selected("Floor slams"), "Insanity");
  await presets.getByRole("radio", { name: "150" }).click();
  assert.equal(await selected("Floor slams"), "Overclocked");
  await practice.click();
  // Inspect the actual draw queue from the app loop, including a rewind
  // back to the tomb. Waiting on ticks alone can miss a broken scene.
  await page.evaluate(() => {
    const build = scene.build.bind(scene);
    scene.build = (...args) => {
      const queue = build(...args);
      const ids = queue.commands.map((c) => c.meshId);
      const sources = new Set(
        queue.commands.filter((c) => c.meshId?.startsWith("wardens-") && c.meshSource).map((c) => c.meshSource),
      );
      window.room = {
        distinctSources: new Set([...sources].map((s) => s.id)).size === sources.size,
        fragments: ids.filter((id) => id?.startsWith?.("wardens-tile-")).length,
        edge: args[0].simulationState.encounter.state.edge,
        coaching: scene.tiles.some((tile) => tile.label === "Skip" || /^\d+$/.test(tile.label)),
        phase: args[0].simulationState.encounter.state.phase,
        pit: ids.some((id) => id?.startsWith?.("wardens-pit-")),
        voidRoom: ids.includes("wardens-15696"),
        ruins: ids.includes("wardens-ruins"),
        // A cache row can produce both an opaque and a transparent mesh.
        rows: new Set(
          ids.flatMap((id) => {
            const match = /^wardens-row-(\d+)/.exec(id);
            return match ? [Number(match[1])] : [];
          }),
        ).size,
        tombPlanes: queue.commands.filter((c) => scene.cachedTerrainMeshes.includes(c)).length,
      };
      return queue;
    };
  });
  for (const start of ["wave4", "final", "enrage", "lastRow", "shield"]) {
    const skullCounts = await page.evaluate((wardenStart) => {
      const config = {
        wardenStart,
        wardenLevel: wardenStart === "wave4" ? "500" : "0",
        infiniteHealth: wardenStart === "wave4",
      };
      engine.reset(undefined, undefined, config);
      engine.setMechanicsConfig({ ...engine.mechanicsConfig, ...config });
      // Capture the warning and landing before the app loop can advance
      // while Playwright waits for the next rendered frame.
      if (wardenStart === "wave4") {
        const counts = [];
        for (let i = 0; i < 7; i++) {
          engine.advanceTick(engine.getState().playerPosition);
          counts.push(engine.getEncounterSnapshot().state.activeSkulls.length);
        }
        return counts;
      }
      if (wardenStart === "lastRow") engine.advanceTick(engine.getState().playerPosition);
    }, start);
    await page.waitForFunction(
      (phase) => window.room?.phase === phase,
      start === "wave4" ? "siphons" : start === "lastRow" ? "enrage" : start,
      {
        timeout: 120000,
      },
    );
    if (start === "lastRow") await page.waitForFunction(() => window.room?.rows === 1);
    const room = await page.evaluate(() => window.room);
    assert.equal(room.coaching, false);
    assert.ok(room.distinctSources, "Wardens meshes evict each other from the GPU cache");
    if (start === "lastRow") {
      assert.equal(room.pit, true);
      assert.equal(room.fragments, 0);
      assert.deepEqual(await page.evaluate(() => engine.getState().playerPosition), [32, 37]);
    }
    assert.equal(await page.evaluate(() => Boolean(scene.hintElement?.isConnected)), false);
    assert.equal(room.voidRoom, start !== "shield");
    assert.equal(room.ruins, start !== "shield");
    // CACHE 15184 needs both the lower floor and the upper gallery.
    // Neither should remain under the P3 platform.
    assert.equal(room.tombPlanes, start === "shield" ? 2 : 0);
    if (start === "final") {
      assert.equal(room.pit, false);
      assert.equal(room.rows, 9); // CACHE tapered rows on plane 1
      assert.deepEqual(
        await page.evaluate(() =>
          [
            1446, 1447, 1481, 2266, 2148, 2196, 2253, 2255, 2197, 2220, 2221, 2222, 2223, 2226, 2227, 2228, 2234,
            2235, 2236, 2250,
          ].filter((id) => !scene.spotAnimRenderer.isLoaded(id)),
        ),
        [],
      );
    }
    if (start === "shield") assert.equal(room.rows, 0);
    if (start === "enrage") {
      await page.evaluate(() => {
        for (let i = 0; i < 2; i++) engine.advanceTick(engine.getState().playerPosition);
      });
      await page.waitForFunction(() => window.room?.fragments > 0 || window.room?.edge < 45, null, {
        timeout: 120000,
      });
      assert.ok(await page.evaluate(() => window.room.rows < 9));
      assert.ok(await page.evaluate(() => window.room.ruins));
    }
    if (start === "wave4") {
      assert.equal(room.rows, 9);
      assert.deepEqual(skullCounts, [0, 0, 0, 0, 0, 0, 7]);
      assert.equal(
        await page.evaluate(
          () =>
            scene.npcInstanceManager.instanceRegistry.get(scene.getNpcRenderInstanceId("restored"))?.npcTypeId,
        ),
        11764,
      );
      assert.deepEqual(await page.evaluate(() => engine.worldState.getNpc("restored").vitals), {
        hp: 528,
        maxHp: 2640,
      });
      // Use the equipped setup's melee switch. The same boss actor
      // must return to its attackable model without resetting the scene.
      const outcome = await page.evaluate(() => {
        const player = engine.player();
        const slot = player.inventory.findIndex((item) => [22324, 12006].includes(item?.id)); // CACHE rapier or tentacle
        engine.queueEquipFromInventory(slot, player.inventory[slot].id, "weapon");
        for (let i = 0; i < 32; i++) {
          const state = engine.getEncounterSnapshot().state;
          if (state.phase === "final") return state.waveHistory.at(-1).result;
          const skull = engine.worldState.getNpcs().find((n) => n.alive && n.id.startsWith("skull-"));
          if (skull && player.attackTarget !== skull.id) engine.queueAttackTarget(skull.id);
          engine.advanceTick(player.position);
        }
      });
      assert.equal(outcome, "Cleared");
      await page.waitForFunction(
        () =>
          window.room.phase === "final" &&
          scene.npcInstanceManager.instanceRegistry.get(scene.getNpcRenderInstanceId("restored"))?.npcTypeId ===
            11762,
        null,
        { timeout: 120000 },
      );
    }
  }
  // Restart through the same reset path used for practice. A previous
  // pattern, a missing floor row or a core must not survive a new start.
  for (const [start, phase] of [
    ["windmill", "shield"],
    ["core2", "core"],
    ["block", "obelisk"],
    ["windmill", "shield"],
  ]) {
    const initial = await page.evaluate((wardenStart) => {
      const cfg = { wardenStart, wardenRoute: "east", infiniteHealth: true };
      engine.reset(undefined, undefined, cfg);
      engine.setMechanicsConfig({ ...engine.mechanicsConfig, ...cfg });
      const start = engine.getEncounterSnapshot().state;
      const before = [start.full, start.warnings.length, start.edge, engine.getState().playerPosition];
      for (let i = 0; i < (wardenStart === "core2" ? 9 : 1); i++)
        engine.advanceTick(engine.getState().playerPosition);
      return before;
    }, start);
    assert.deepEqual(initial, [
      false,
      0,
      45,
      start === "block" ? [32, 37] : start === "core2" ? [37, 34] : [32, 40],
    ]);
    await page.waitForFunction((phase) => window.room?.phase === phase && !window.room.pit, phase, {
      timeout: 120000,
    });
    assert.equal(await page.evaluate(() => window.room.tombPlanes), 2, start);
  }
  // Allow the app to process the lethal tick so its own outcome screen
  // opens. The drill must not include any times from the previous runs.
  await page.evaluate(() => {
    const cfg = { wardenStart: "lastRow", wardenLevel: "500", infiniteHealth: false };
    engine.reset(undefined, undefined, cfg);
    engine.setMechanicsConfig({ ...engine.mechanicsConfig, ...cfg });
    engine.advanceTick(engine.getState().playerPosition);
  });
  const report = page.locator('[aria-label="Death Screen"] .fight-report');
  await report.locator("summary").click({ timeout: 120000 });
  const text = await report.innerText();
  assert.match(text, /Practice times · Level 500/i);
  assert.match(text, /Enrage/);
  assert.doesNotMatch(text, /P1|P2|Core damage/i);
  assert.match(text, /Damage taken · missed prayers/i);
  assert.match(text, /Weapon ready but idle/i);
  assert.match(text, /Perfect Wardens · practice only/i);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
