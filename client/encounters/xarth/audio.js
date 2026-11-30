// Xarth's sounds that are in no animation (docs/ADDING-AN-ENCOUNTER.md, section 5,
// `audio`). The layers of all encounters hear every event: a rule answers `pass`
// to what is not its own.
//
// OBS (REC): the recording of encounter.js. His other sounds, and his corpses',
// come with their animations (their frames' sounds, which the scene plays from the
// cache). Here are those the game sends on a tile of their own: the bombs' and the
// charge's on his middle tile, each bomb's as it lands, and the blast's.
const onTile = (id, range, delayCycles = 0) => (position) => ({ id, delayCycles, range, position: [...position], channel: "area" });

// OBS (REC, 3 of 3 each): on his middle tile, range 15, the cycles after the animation's start.
const bombSounds = [onTile(9335, 15, 3), onTile(9221, 15, 33), onTile(9215, 15, 36)];
const chargeSounds = [onTile(9210, 15, 3), onTile(9224, 15, 30), onTile(9215, 15, 36), onTile(9259, 15, 39)];
const landSound = onTile(9240, 4); // OBS (REC, 14 of 14): on each bomb's tile, range 4, as it lands
const blastSound = onTile(10579, 15); // OBS (REC, 3 of 3): on his middle tile, range 15, as the blast goes off

const play = (sounds) => (sounds.length > 0 ? { kind: "play", sound: sounds } : { kind: "pass" });

export const xarthAudio = {
  layerName: "xarth",
  rules: {
    xarth_bombs: {
      preloadIds: [9335, 9221, 9215],
      resolve: (event) => play(bombSounds.map((sound) => sound(event.tile))),
    },
    xarth_charge: {
      preloadIds: [9210, 9224, 9215, 9259],
      resolve: (event) => play(chargeSounds.map((sound) => sound(event.tile))),
    },
    xarth_bomb_lands: {
      preloadIds: [9240],
      resolve: (event) => play([landSound(event.tile)]),
    },
    xarth_blast: {
      preloadIds: [10579],
      resolve: (event) => play([blastSound(event.tile)]),
    },
  },
};
