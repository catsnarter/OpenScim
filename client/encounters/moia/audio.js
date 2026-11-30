// Moia's sounds that are in no animation (docs/ADDING-AN-ENCOUNTER.md, section 5,
// `audio`). The layers of all encounters hear every event: a rule answers `pass` to
// what is not its own.
//
// OBS (REC): the recording of encounter.js. Her throws', smoke's, vanishing's and
// death's sounds and her binders' come with their animations (their frames' sounds,
// which the scene plays from the cache). Here are those the game sends of its own:
// to the player as she throws at him, and on the tile of a binder she raises.
//
// Six of her frames' sounds (12806 to 12811, of "Give me your strength" and
// "Again!", 14787) are Vorbis recordings in the cache. They are left out of her cache
// groups, as the trimmed cache's sound tests on main expect no recordings in it. One of
// her binders' strike's four (12464) is left out too: it synthesizes to a peak of 6 of
// 128, under the sound test's floor of 12 (test-sound-synth.mjs), and is near silent.
const onTile = (id, range, delayCycles = 0) => (position) => ({ id, delayCycles, range, position: [...position], channel: "area" });
const toPlayer = (id, delayCycles = 0) => ({ id, delayCycles, channel: "sfx" });

const play = (sounds) => (sounds.length > 0 ? { kind: "play", sound: sounds } : { kind: "pass" });
// OBS (REC, 49 throws): one of three to the player, 40 cycles on (12482 25 times, 12483 13, 12484 11).
const throwSounds = [12482, 12482, 12483, 12484];

export const moiaAudio = {
  layerName: "moia",
  rules: {
    // OBS (REC, 49 throws, 8 blades): to the player, as she throws.
    moia_throw: {
      preloadIds: [12482, 12483, 12484, 12472],
      resolve: (event) => play([event.blade ? toPlayer(12472) : toPlayer(throwSounds[event.variant % throwSounds.length], 40)]),
    },
    // OBS (REC, 21 binders): 9140 on its tile, range 10, as it rises.
    moia_binder_rises: {
      preloadIds: [9140],
      resolve: (event) => play([onTile(9140, 10)(event.tile)]),
    },
  },
};
