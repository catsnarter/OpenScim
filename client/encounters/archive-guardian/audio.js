// The Archive Guardian's sounds that are in no animation (docs/ADDING-AN-ENCOUNTER.md,
// section 5, `audio`). The layers of all encounters hear every event: a rule
// answers `pass` to what is not its own.
//
// OBS (REC): the recording of encounter.js. Its other sounds came with its
// animations and its vines' (their frames' sounds, which the scene plays from
// the cache), so only the mushrooms' burst is here: a map object's change, not
// an animation of an actor.
const everywhere = (id, delayCycles = 0) => ({ id, ...(delayCycles ? { delayCycles } : {}), channel: "sfx" });

const burstSound = everywhere(12175, 12); // OBS (REC, 7 of 7 bursts), 12 cycles after it bursts

const play = (sounds) => (sounds.length > 0 ? { kind: "play", sound: sounds } : { kind: "pass" });

export const archiveGuardianAudio = {
  layerName: "archive_guardian",
  rules: {
    archive_guardian_burst: {
      preloadIds: [burstSound.id],
      resolve: () => play([burstSound]),
    },
  },
};
