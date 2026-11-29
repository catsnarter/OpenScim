// Ocellus's sounds that are in no animation (docs/ADDING-AN-ENCOUNTER.md,
// section 5, `audio`). The layers of all encounters hear every event: a rule
// answers `pass` to what is not its own.
//
// OBS (REC): the recording of encounter.js. His other sounds come with his
// animations (their frames' sounds, which the scene plays from the cache: his
// gathering's 12499 and 12501, his slam's 12503, 12509 and 12510, his charge's,
// teleport's, release's and breaking's). Here are those the game sends of its
// own: his two attacks' (to the player), a crack's telegraph (to the player) and
// its strike (on the tile beside him where it ends).
//
// His breaking's second sound (12819) is a Vorbis recording in the cache; it is
// left out of his cache groups until client/audio/soundEffects.js decodes Vorbis
// (realkadera/OpenScim#227), and it is not heard.
const toPlayer = (id, delayCycles = 0) => ({ id, delayCycles, channel: "sfx" });
const onTile = (id, range, delayCycles = 0) => (position) => ({ id, delayCycles, range, position: [...position], channel: "area" });

const crackSound = onTile(12512, 20); // OBS (REC, 7 of 7 strikes): range 20, on the tile beside him

const play = (sounds) => (sounds.length > 0 ? { kind: "play", sound: sounds } : { kind: "pass" });

export const ocellusAudio = {
  layerName: "ocellus",
  rules: {
    // OBS (REC): the orange attack, 12519 and 12520 30 cycles later; the blue, 12516 and 12518 30 later.
    ocellus_magic: {
      preloadIds: [12519, 12520],
      resolve: () => play([toPlayer(12519), toPlayer(12520, 30)]),
    },
    ocellus_ranged: {
      preloadIds: [12516, 12518],
      resolve: () => play([toPlayer(12516), toPlayer(12518, 30)]),
    },
    // OBS (REC): as the telegraph shows (60 cycles on in a quadrant).
    ocellus_crack_telegraph: {
      preloadIds: [12514],
      resolve: (event) => play([toPlayer(12514, event.delayCycles)]),
    },
    ocellus_crack: {
      preloadIds: [12512],
      resolve: (event) => play([crackSound(event.tile)]),
    },
  },
};
