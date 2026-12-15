// The Grotesque Guardians' rules, in two scripted fights (tools/determinism/scenarios/grotesque-guardians.mjs): the
// order of the phases and the ticks between them, as recorded (client/encounters/grotesque-guardians/encounter.js).
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/grotesque-guardians.mjs";

async function ticksOf(name) {
  const ticks = [];
  const result = await runScenario(scenarios.find((scenario) => scenario.name === "grotesque-guardians/" + name), {
    onTick(tick, engine) {
      const state = engine.getEncounterSnapshot().state;
      const dusk = engine.worldState.getNpc("dusk"), dawn = engine.worldState.getNpc("dawn");
      ticks[tick] = {
        stage: state.stage, incoming: state.incoming.map((entry) => ({ ...entry })), vortices: state.vortices.map((tile) => tile.join()), spheres: state.spheres.length,
        prison: state.prison && { ...state.prison, flames: state.prison.flames.map((tile) => tile.join()) },
        dusk: dusk && { hp: dusk.vitals.hp, type: dusk.npcTypeId, size: dusk.size, untargetable: !!dusk.untargetable }, dawn: dawn && { hp: dawn.vitals.hp, type: dawn.npcTypeId },
        player: engine.player().position.join(), outcome: engine.getEncounterSnapshot().outcome?.phase ?? engine.encounter.getOutcome().phase,
        anims: engine.getLastTickEvents().filter((event) => event.type === "player_special_animation").map((event) => event.sequenceId),
        pulled: engine.getLastTickEvents().some((event) => event.type === "player_special_animation" && event.sequenceId === 1157),
        hammer: engine.getLastTickEvents().some((event) => event.type === "player_special_animation" && event.sequenceId === 401),
        hits: engine.damageHistory.filter((hit) => hit.tick === tick).map((hit) => ({ source: hit.source, amount: hit.effectiveDamage ?? hit.damage })),
      };
    },
  });
  return { ticks, result };
}
const first = (ticks, test) => ticks.findIndex((tick) => tick && test(tick));

{
  const { ticks } = await ticksOf("kill");
  // First phase: nothing harms Dusk, and Dawn leaves at 55% of her 450.
  const leaving = first(ticks, (tick) => tick.stage === "leaving");
  assert.ok(leaving > 0);
  for (let n = 0; n < leaving; n++) assert.equal(ticks[n].dusk.hp, 450, "Dusk unharmed on tick " + n);
  assert.ok(ticks[leaving].dawn.hp <= 247 && ticks[leaving - 1].dawn.hp > 0);
  assert.equal(ticks[leaving].dawn.type, 7853);
  // Second phase 5 ticks later: Dawn is gone, Dusk is 7882, and 11 ticks in ten or eleven rocks are on their way,
  // landing 6 to 9 ticks on.
  const second = first(ticks, (tick) => tick.stage === "second");
  assert.equal(second - leaving, 5);
  assert.ok(!ticks[second].dawn);
  assert.equal(ticks[second].dusk.type, 7882);
  const rocks = ticks[second + 11].incoming.filter((entry) => entry.kind === "rock");
  assert.ok(rocks.length === 10 || rocks.length === 11, "rocks: " + rocks.length);
  assert.ok(rocks.every((rock) => rock.landsAt - (second + 11) >= 6 && rock.landsAt - (second + 11) <= 9));
  assert.equal(ticks[second + 10].incoming.length, 0);
  // The lightning at 55% of Dusk's: he is 6 x 6 at 26,28 and cannot be attacked, Dawn is back, and 4 ticks in there
  // are sixteen vortices, one on the tile the player stood on the tick before.
  const lightning = first(ticks, (tick) => tick.stage === "lightning");
  assert.ok(ticks[lightning].dusk.hp <= 247);
  assert.deepEqual([ticks[lightning].dusk.type, ticks[lightning].dusk.size, ticks[lightning].dusk.untargetable], [7855, 6, true]);
  assert.equal(ticks[lightning].dawn.type, 7853);
  assert.equal(ticks[lightning + 3].vortices.length, 0);
  assert.equal(new Set(ticks[lightning + 4].vortices).size, 16);
  assert.ok(ticks[lightning + 4].vortices.includes(ticks[lightning + 3].player));
  // The third phase 15 ticks after: Dawn can be attacked again, Dusk is 4 x 4 and unharmed all through it, and three
  // spheres stand 9 ticks in.
  const third = first(ticks, (tick) => tick.stage === "third");
  assert.equal(third - lightning, 15);
  assert.deepEqual([ticks[third].dawn.type, ticks[third].dusk.type, ticks[third].dusk.size], [7884, 7883, 4]);
  assert.equal(ticks[third + 8].spheres, 0);
  assert.equal(ticks[third + 9].spheres, 3);
  const absorbing = first(ticks, (tick) => tick.stage === "absorbing");
  for (let n = third; n < absorbing; n++) assert.equal(ticks[n].dusk.hp, ticks[third].dusk.hp);
  // The player walks onto each sphere: Dawn is never healed.
  for (let n = third + 1; n < absorbing; n++) assert.ok(ticks[n].dawn.hp <= ticks[n - 1].dawn.hp, "Dawn healed on tick " + n);
  // Dawn's death: Dusk grows 9 ticks on, the flames stand 15 ticks on (15 of a 5 x 5 ring, the open tile not a
  // corner, the player in the middle), they burst 19 ticks on, and he can be attacked 24 ticks on.
  const death = first(ticks, (tick) => tick.dawn?.hp === 0);
  assert.deepEqual([ticks[death + 9].dusk.type, ticks[death + 9].dusk.size], [7887, 6]);
  const prison = ticks[death + 15].prison;
  assert.equal(prison.flames.length, 15);
  assert.equal(ticks[death + 14].prison.flames.length, 0);
  assert.equal(ticks[death + 13].player, prison.centre.join());
  // His animation as he is pulled, first on that tick.
  assert.equal(ticks.findIndex((tick) => tick?.pulled), death + 13);
  const offset = [Math.abs(prison.gap[0] - prison.centre[0]), Math.abs(prison.gap[1] - prison.centre[1])];
  assert.ok(Math.max(...offset) === 2 && Math.min(...offset) < 2, "the open tile: " + offset);
  assert.equal(prison.burstsAt, death + 19);
  assert.equal(ticks[death + 19].prison, null);
  const fourth = first(ticks, (tick) => tick.stage === "fourth");
  assert.equal(fourth - death, 24);
  assert.deepEqual([ticks[fourth].dusk.type, ticks[fourth].dusk.untargetable], [7888, false]);
  // He went out by the open tile: the prison did not hit him.
  assert.ok(!ticks.some((tick) => tick?.hits.some((hit) => hit.source === "Dusk's prison")));
  assert.ok(!ticks.some((tick) => tick?.hits.some((hit) => hit.source === "Lightning" || hit.source === "Dawn's rockfall")));
  assert.equal(ticks.at(-1).outcome, "victory");
  // The hammer's animation 2 ticks after each death.
  const duskDeath = first(ticks, (tick) => tick.stage === "dead");
  assert.deepEqual(ticks.flatMap((tick, n) => (tick?.hammer ? [n] : [])), [death + 2, duskDeath + 2]);
}
{
  const { ticks } = await ticksOf("stands");
  // A sphere left alone heals Dawn 90, 37 ticks after the cast (4 to stand, 30 standing, 3 in flight).
  const third = first(ticks, (tick) => tick.stage === "third");
  const cast = third + 5;
  const heal = ticks.findIndex((tick, n) => n > cast && tick.dawn && ticks[n - 1].dawn && tick.dawn.hp > ticks[n - 1].dawn.hp);
  assert.equal(heal - cast, 37);
  // The prison bursts on a player who stays: 35 to 65, and Dusk is healed by as much.
  const burst = ticks.findIndex((tick) => tick?.hits.some((hit) => hit.source === "Dusk's prison"));
  assert.ok(burst > 0);
  const hit = ticks[burst].hits.find((entry) => entry.source === "Dusk's prison");
  assert.ok(hit.amount >= 35 && hit.amount <= 65, String(hit.amount));
  assert.equal(ticks[burst].dusk.hp - ticks[burst - 1].dusk.hp, hit.amount);
  assert.ok(ticks.some((tick) => tick?.hits.some((entry) => entry.source === "Lightning" && entry.amount >= 5 && entry.amount <= 10)));
}
{
  // The practice's later starts: Dusk alone at full hitpoints; the lightning on the first tick; Dusk taking Dawn's
  // essence on the first tick, the prison 13 ticks on, and the kill.
  const second = (await ticksOf("start-second")).ticks;
  assert.deepEqual([second[1].stage, second[1].dusk.type, second[1].dusk.hp, Boolean(second[1].dawn)], ["second", 7882, 450, false]);
  const lightning = (await ticksOf("start-lightning")).ticks;
  assert.deepEqual([lightning[1].stage, lightning[1].dusk.type, lightning[1].dawn.type], ["lightning", 7855, 7853]);
  assert.equal(lightning[16].stage, "third");
  const fourth = (await ticksOf("start-fourth")).ticks;
  assert.equal(fourth[1].stage, "absorbing");
  assert.ok(fourth[14].prison && fourth[16].prison.flames.length === 15);
  assert.equal(fourth[25].stage, "fourth");
  assert.equal(fourth.at(-1).outcome, "victory");
}
{
  // With no prayer beside him, Dusk's slash lands for up to 15.
  const { ticks } = await ticksOf("no-prayer");
  const slashes = ticks.flatMap((tick) => tick?.hits ?? []).filter((hit) => hit.source === "Dusk");
  assert.ok(slashes.length > 0 && slashes.every((hit) => hit.amount <= 15) && slashes.some((hit) => hit.amount > 3), JSON.stringify(slashes));
  // The blinding attack, with the first rocks: beside him 3 ticks on, the player is blinded, thrown
  // straight away from him to the roof's edge a tick later, gets up 2 ticks after that, takes 21 to 35 five ticks
  // after the blinding, and walks again the tick after.
  {
    const rocks = first(ticks, (tick) => tick.incoming.some((entry) => entry.kind === "rock"));
    const blinded = ticks.findIndex((tick) => tick?.anims.includes(7208));
    assert.equal(blinded, rocks + 3);
    assert.ok(ticks[blinded + 1].anims.includes(368) && ticks[blinded + 3].anims.includes(785));
    const [bx, by] = ticks[blinded].player.split(",").map(Number), [tx, ty] = ticks[blinded + 1].player.split(",").map(Number);
    assert.ok((tx === bx && [23, 38].includes(ty)) || (ty === by && [25, 40].includes(tx)), ticks[blinded].player + " to " + ticks[blinded + 1].player);
    for (let n = blinded + 1; n <= blinded + 5; n++) assert.equal(ticks[n].player, ticks[blinded + 1].player, "held on tick " + n);
    const blinding = ticks.flatMap((tick, n) => (tick?.hits ?? []).filter((hit) => hit.source === "Dusk's blinding attack").map((hit) => ({ ...hit, n })));
    assert.equal(blinding.length, 1);
    assert.ok(blinding[0].n === blinded + 5 && blinding[0].amount >= 21 && blinding[0].amount <= 35, JSON.stringify(blinding));
  }
  // Under him for a second tick in a row: trampled for 25 to 40, whatever the prayer.
  const trampled = (await ticksOf("trampled")).ticks.flatMap((tick) => tick?.hits ?? []).filter((hit) => hit.source === "Dusk's trample");
  assert.ok(trampled.length > 0 && trampled.every((hit) => hit.amount >= 25 && hit.amount <= 40), JSON.stringify(trampled));
  // The kill's player steps 2 tiles off him as it comes, and is not blinded; the one who stands is, through his prayer.
  assert.ok(!(await ticksOf("kill")).ticks.some((tick) => tick?.anims.includes(7208) || tick?.hits.some((hit) => hit.source === "Dusk's blinding attack")));
  const stood = (await ticksOf("stands")).ticks.flatMap((tick) => tick?.hits ?? []).filter((hit) => hit.source === "Dusk's blinding attack");
  assert.ok(stood.length === 1 && stood[0].amount >= 21 && stood[0].amount <= 35, JSON.stringify(stood));
}
console.log("Grotesque Guardians: the four phases in order, the rockfall, the lightning, the spheres and the prison.");
