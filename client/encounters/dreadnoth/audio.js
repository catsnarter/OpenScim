// Dreadnoth's sounds that are in no animation (docs/ADDING-AN-ENCOUNTER.md,
// section 5, `audio`). The layers of all encounters hear every event: a rule
// answers `pass` to what is not its own.
//
// OBS (REC): the recordings of encounter.js. His melee's, slam's, jump's and
// death's sounds come with their animations (their frames' sounds, which the
// scene plays from the cache). Here are those the game sends of its own: a pool
// forming, his projectiles as he throws them, the Jellies rising.
const onTile = (id, range, delayCycles = 0) => (position) => ({ id, delayCycles, range, position: [...position], channel: "area" });

const play = (sounds) => (sounds.length > 0 ? { kind: "play", sound: sounds } : { kind: "pass" });

export const dreadnothAudio = {
  layerName: "dreadnoth",
  rules: {
    // OBS (REC, 109 pools in a raid): 12387 on its tile, range 10.
    dreadnoth_pool: {
      preloadIds: [12387],
      resolve: (event) => play([onTile(12387, 10)(event.tile)]),
    },
    // OBS (REC, 30 throws): 12361 on his middle, range 20, as his projectiles fly.
    dreadnoth_gel: {
      preloadIds: [12361],
      resolve: (event) => play([onTile(12361, 20)(event.tile)]),
    },
    // OBS (REC, 17 landings): 12362 on the tile his pool is thrown at, range 15.
    dreadnoth_pool_shot: {
      preloadIds: [12362],
      resolve: (event) => play([onTile(12362, 15)(event.tile)]),
    },
    // OBS (REC, 3 of 3 specials): 12386, 30 cycles on, as the Jellies rise.
    dreadnoth_jellies: {
      preloadIds: [12386],
      resolve: () => play([{ id: 12386, delayCycles: 30, channel: "sfx" }]),
    },
  },
};
