// The Dagon'hai's sounds that are in no animation (docs/ADDING-AN-ENCOUNTER.md,
// section 5, `audio`). The layers of all encounters hear every event: a rule
// answers `pass` to what is not its own.
//
// OBS (REC): the recordings of encounter.js. The tomes' sounds (14624 to 14626 and
// 14632 to 14634), the deaths' and the cauldron's burst come with their animations
// (their frames' sounds, which the scene plays from the cache). Here are those the
// game sends of its own: a channel's, each tick it lasts; the fireballs' bursts on
// their tiles; an imp's coming out of its rift.
const onTile = (id, range, delayCycles = 0) => (position) => ({ id, delayCycles, range, position: [...position], channel: "area" });
const play = (sounds) => (sounds.length > 0 ? { kind: "play", sound: sounds } : { kind: "pass" });
// OBS (REC, 30 channels): the recorder's own sound each tick of one: earth 12317, water 12319, air 12320; none for fire
// (4 of 4).
const channelSounds = { earth: 12317, water: 12319, air: 12320 };

export const dagonhaiAudio = {
  layerName: "dagonhai",
  rules: {
    dagonhai_channel_tick: {
      preloadIds: Object.values(channelSounds),
      resolve: (event) => play(channelSounds[event.element] ? [{ id: channelSounds[event.element], delayCycles: 0, channel: "sfx" }] : []),
    },
    // OBS (REC, 39 bursts): 9206 (range 3) on each fireball's tile as it bursts.
    dagonhai_fireballs: {
      preloadIds: [9206],
      resolve: (event) => play(event.tiles.map((tile) => onTile(9206, 3)(tile))),
    },
    // OBS (REC, 17 imps): 314 (range 10) on the rift's tile as an imp comes out of it.
    dagonhai_imp: {
      preloadIds: [314],
      resolve: (event) => play([onTile(314, 10)(event.tile)]),
    },
  },
};
