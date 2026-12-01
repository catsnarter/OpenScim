// Moia's sounds that are in no animation (docs/ADDING-AN-ENCOUNTER.md, section 5,
// `audio`). The layers of all encounters hear every event: a rule answers `pass` to
// what is not its own.
//
// OBS (REC): the recording of encounter.js. Her throws', smoke's, vanishing's and
// death's sounds and her binders' come with their animations (their frames' sounds,
// which the scene plays from the cache), as do her spot animations' (her going and
// coming). Here are those the game sends of its own: to the player as she throws at
// him, as the blade lands, as he coughs and as his hits reach her; on her middle as she
// casts the smoke; on the tile of a binder she raises.
//
// Six of her frames' sounds (12806 to 12811, of "Give me your strength" and
// "Again!", 14787) are Vorbis recordings in the cache, in her cache groups and decoded
// by client/audio/vorbis.js (test-sound-vorbis.mjs lists them).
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
    // OBS (REC, 6 of 6 blades that landed): 7944 to the player.
    moia_blade_lands: {
      preloadIds: [7944],
      resolve: () => play([toPlayer(7944)]),
    },
    // OBS (REC, 8 of 8 of the recorder's coughs): 5213 to him.
    moia_cough: {
      preloadIds: [5213],
      resolve: () => play([toPlayer(5213)]),
    },
    // OBS (REC, 2 of 2): 150 on her middle, range 15, as she casts it.
    moia_smoke: {
      preloadIds: [150],
      resolve: (event) => play([onTile(150, 15)(event.tile)]),
    },
    // OBS (REC, 32 times): 12479 to the player as a hit of his reaches her, a 0 too.
    hit_applied: {
      preloadIds: [12479],
      resolve: (event) => play(event.targetId === "moia" ? [toPlayer(12479)] : []),
    },
    // OBS (REC, 3 binders in 2 explosions): 12481 on the tile of each binder standing, range 5, as her explosion hits.
    moia_explosion: {
      preloadIds: [12481],
      resolve: (event) => play(event.tiles.map((tile) => onTile(12481, 5)(tile))),
    },
    // OBS (REC, 21 binders): 9140 on its tile, range 10, as it rises.
    moia_binder_rises: {
      preloadIds: [9140],
      resolve: (event) => play([onTile(9140, 10)(event.tile)]),
    },
  },
};
