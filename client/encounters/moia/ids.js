// Moia's ids and her room's tiles. The ids are the game cache's (CACHE: `node
// tools/cache-objects.mjs npc 16667 16670`, `spot 4213 ...`) and the recording's
// (OBS (REC): outside.wiki/sendtherapy/fight/ajJJnsqeCxpOj-7OS8o8zQ, a raid of The
// Fractured Archive by four players, game revision 243; her room from tick 531 to
// 815); OBS (RECS): it and the ten more listed in encounter.js. The room is an
// instance of map square 63,88 (region 16216), level 0, copied unrotated: a tile
// here is the recording's world tile minus (4032, 5632).
export const npcTypeIds = {
  moia: 16667, // CACHE "Moia", 3 x 3, stands 14783
  binder: 16670, // CACHE "Undead binder", 1 x 1; OBS (REC): stands 14789, walks 14790
};

export const seqIds = {
  idle: 14783, // CACHE
  death: 14784, // OBS (REC): with "Hmph!", 5 ticks before the challenge is complete
  attack: 14785, // OBS (REC, 49 ranged attacks and 8 blades): both throws
  smoke: 14786, // OBS (REC, 2 of 2): the smoke spell
  strength: 14787, // OBS (REC, 3 of 3): "Useless corpses... Give me your strength!" and "Again!"
  vanish: 14788, // OBS (REC, 4 of 4): she goes, to come back on another side the tick after
  // OBS (REC, 8 binders, every tick): their pose 14789 standing, 14790 walking (the cache lists them the other way
  // round); the walk's frames carry 12471, heard while they walk, every 0.8 ticks.
  binderIdle: 14789,
  binderWalk: 14790,
  binderAttack: 14791, // OBS (REC, 27 attacks)
  binderDeath: 14792, // OBS (REC, 52 of 52)
};

export const spotAnims = {
  rangedProjectile: 4214, // OBS (REC, 49 of 49)
  bladeProjectile: 4213, // OBS (REC, 8 of 8): the dark blue blade
  bladeImpact: 4216, // OBS (REC): on the player as the blade lands, 80 high
  smoke: 4217, // OBS (REC, 2 of 2): on her as she casts it
  smokeProjectile: 4218, // OBS (REC)
  infected: 1103, // OBS (REC): on the player as he is infected, 160 high
  vanish: 4219, // OBS (REC, 5 of 5): on her as she goes
  appear: 4220, // OBS (REC, 6 of 6): on her as she comes
  death: 4221, // OBS (REC)
  strength: 4224, // OBS (REC, 3 of 3): on every binder a tick after "Give me your strength" and "Again!"
  strengthDrawn: 4223, // OBS (REC): on them 3 ticks after that
  // OBS (RECS, 2 explosions with binders standing, recordings 4s6ZkBsFJJ86HEwjhtL6lw and 6V1pT3z-dWB-HjUrDE8knA): as
  // her countdown runs out, on each binder standing, and on each player 60 cycles on.
  explosionBinder: 4222,
  explosionPlayer: 4225,
  binderRises: 2421, // OBS (REC, 21 of 21): on the tile of each binder she raises
};

export const mapSquare = { x: 63, y: 88 }; // OBS (REC): the scene's template
export const bossSize = 3; // CACHE
// OBS (REC, 5 of 5 phase-one places): her south-west tile on the room's west side (where she comes first) and its
// north side; OBS (RECS, 11 recordings: encounter.js): she stood on no other. inferred: the east and south sides the
// same, turned.
export const sides = {
  west: [23, 30],
  north: [30, 37],
  east: [37, 30],
  south: [30, 23],
};
export const centre = [30, 30]; // OBS (REC): where she comes back, enraged
// inferred: the one tile of the binders' route none stands on as they rise (WIKI: "except the central-west tile"), 4
// tiles from each. The recording's team stood at 27,35 and 28,34, north of it, as they rose.
export const playerStart = [27, 31];

// OBS (REC, 52 binders' walks): the nine tiles her binders stand on, in the order they walk them (each to the next,
// the last back to the first). The eight she raises first stand on all of them but the seventh's (the middle of the
// west side, 27,31: WIKI "except the central-west tile").
export const binderRoute = [[27, 35], [31, 33], [35, 35], [35, 31], [35, 27], [31, 29], [27, 27], [27, 31], [31, 31]];
export const firstBinderRoute = [0, 1, 2, 3, 4, 5, 6, 8];
export const centreSlot = 8;
// OBS (REC): enraged, the ring round the middle her binders stand on, clockwise from the west; and where each binder
// of the route goes to it (the middle's stays, under her).
export const ring = [[27, 31], [29, 33], [31, 34], [33, 33], [35, 31], [33, 29], [31, 28], [29, 29]];
export const routeToRing = [1, 2, 3, 4, 5, 6, 7, 0, null]; // OBS (REC, 7 of 7): 27,35 to 29,33, 31,33 to 31,34, ...

export const chebyshev = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
export const centreOf = (position, size = bossSize) => [position[0] + (size >> 1), position[1] + (size >> 1)];
