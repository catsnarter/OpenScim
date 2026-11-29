// Ocellus's ids and his chamber's tiles. The ids are the game cache's (CACHE:
// `node tools/cache-objects.mjs npc 16671 ... 16677`) and the recordings'
// (OBS (REC): outside.wiki/vaerric/fight/4s6ZkBsFJJ86HEwjhtL6lw, a raid of four
// of The Fractured Archive, game revision 243, his room from tick 1413 to 2374,
// read tick by tick; the five other raids of encounter.js for the counts). The
// room is an instance of map square 64,88 (region 16472) on PLANE 1, copied
// unrotated: a tile here is the recording's world tile minus (4096, 5632).
export const npcTypeIds = {
  dormant: 16673, // CACHE "Ocellus" (16671's form, as the recordings show him before the fight), stands 14804
  phase1: 16674, // CACHE "Ocellus", level 1,121; OBS (REC): his form as the fight starts
  phase2: 16675, // CACHE, OBS (REC, 6 of 6): his form 7 ticks after his shield breaks; no "Attack" option
  phase3: 16677, // CACHE "Ocellus", OBS (REC, 6 of 6): his form 116 ticks into his second phase (not yet fought here)
  blade: 16676, // CACHE "The Blade", 3 x 3, hitpoints 1,000, Defence 250, Magic 220; OBS (REC): in his second phase
};

export const seqIds = {
  idle: 14804, // CACHE: his stance
  move: 14805, // CACHE: his walk, his pose as he travels
  travel: 14806, // OBS (REC, 6 of 6): as he sets off for a quadrant
  arrive: 14807, // OBS (REC): as he comes to it
  gather: 14809, // OBS (REC): as he gathers energy through the cracks
  release: 14810, // OBS (REC, 8 of 8): the energy released, after the centre's fourth slam
  slam: 14811, // OBS (REC): his slam of the ring round him
  charge: 14812, // OBS (REC): a third or three quarters of his shield gone, before he teleports
  teleport: 14813, // OBS (REC): to the centre
  breakShield: 14814, // OBS (REC, 6 of 6): his shield gone
  phase2Start: 14837, // OBS (REC, 6 of 6): as he takes his second form
  phase2Idle: 14839, // CACHE: his second form's stance
  enough: 14878, // OBS (REC, 6 of 6): "This... is enough..."
  phase3Start: 14881, // OBS (REC, 6 of 6): as he takes his third form
  phase3Idle: 14840, // CACHE: his third form's stance
  portalOpen: 14830, // OBS (REC): the border's portals as the Blade comes
};

export const spotAnims = {
  magicCast: 4228, // OBS (REC): on him as he throws the orange attack
  magicProjectile: 4229, // OBS (REC): the orange attack, at each player; Protect from Magic stops it
  rangedCast: 4231, // OBS (REC): on him as he throws the blue attack
  rangedProjectile: 4232, // OBS (REC): the blue attack; Protect from Missiles stops it
  slam: 4261, // OBS (REC): on him as he slams
  charge: 4266, // OBS (REC)
  teleport: 4267, // OBS (REC)
  release: 4307, // OBS (REC): on each player, a tick before the release hits
  broken: 4268, // OBS (REC): on him as his second form comes
  laneProjectile: 4269, // OBS (REC): what a border portal fires across the quadrant
  pool: 4270, // OBS (REC): the purple pools before the orange portal
  orangePortalOpen: 4271, // OBS (REC)
  orangePortal: 4272, // OBS (REC): every tick while it is open
  orangePortalClose: 4273, // OBS (REC)
  bladeDischarge: 4305, // OBS (REC): on him, as the Blade's stored damage reaches him
  enoughMiddle: 4280, // OBS (REC): on the room's middle tile, "This... is enough..."
  enough: [4281, 4282, 4283], // OBS (REC): on him then
};

// OBS (REC): the border's portals (map objects of shape 10), one every 2 tiles on each of the four arms between
// the quadrants: idle, and open (charging) for the 4 ticks before they fire.
export const portalLocs = { idle: 62684, open: 62685 };

// OBS (REC): a crack's graphics by the way its energy flows (toward him), [dx, dy]: the tip at its far end and
// the body of its telegraph, and its strike, along it from the far end to him. Each is three ids of a run of 24
// (4236 to 4259); CACHE: 4237, the east row's tip, the one the recordings never showed.
const crackIds = {
  "0,1": [4236, 4240, 4241],
  "0,-1": [4238, 4244, 4245],
  "-1,0": [4239, 4246, 4247],
  "1,0": [4237, 4242, 4243],
  "1,1": [4248, 4252, 4253],
  "1,-1": [4249, 4254, 4255],
  "-1,-1": [4250, 4256, 4257],
  "-1,1": [4251, 4258, 4259],
};
export const crackGraphics = ([dx, dy]) => crackIds[`${dx},${dy}`];
// OBS (REC): the slam's ring is drawn with these four, mixed.
export const slamRing = [4262, 4263, 4264, 4265];

export const mapSquare = { x: 64, y: 88 }; // OBS (REC): the scene's templates
export const plane = 1; // OBS (REC): the room is on plane 1
export const bossSize = 3; // CACHE
// OBS (REC, 6 of 6): his south-west tile before the fight.
export const bossStart = [30, 37];
// inferred: the player comes in from the corridor south of him (OBS (REC): the raiders stood round him).
export const playerStart = [31, 33];

// OBS (REC, 6 raids): where he stands in each quadrant, his south-west tile, and the centre. The quadrants'
// `inward` is the way to the middle of the room, from which his cracks come.
export const quadrants = {
  northWest: { position: [24, 46], inward: [1, -1] },
  southWest: { position: [24, 34], inward: [1, 1] },
  southEast: { position: [36, 34], inward: [-1, 1] },
  northEast: { position: [36, 46], inward: [-1, -1] },
};
// OBS (REC): counter-clockwise, in 5 raids of 6.
export const quadrantOrder = ["northWest", "southWest", "southEast", "northEast"];
export const centre = [30, 40];

// OBS (REC): the floor of plane 1 (the recording's collision: '#' blocked), x 19 to 43, y 52 down to 25: an
// octagon with the corridor to the south.
const floorRows = [
  "#######...........#######", // 52
  "######.............######", // 51
  "#####...............#####", // 50
  "####.................####", // 49
  "###...................###", // 48
  "##.....................##", // 47
  "#.......................#", // 46
  ".........................", // 45
  ".........................", // 44
  ".........................", // 43
  ".........................", // 42
  ".........................", // 41
  ".........................", // 40
  ".........................", // 39
  ".........................", // 38
  ".........................", // 37
  "#.......................#", // 36
  "##.....................##", // 35
  "###...................###", // 34
  "####.................####", // 33
  "#####...............#####", // 32
  "######.............######", // 31
  "#######...........#######", // 30
  "########.........########", // 29
  "###########...###########", // 28
  "###########...###########", // 27
  "###########...###########", // 26
  "#########.......#########", // 25
];
export const floorBounds = { minX: 19, maxX: 43, minY: 25, maxY: 52 };
export function isFloor([x, y]) {
  if (x < floorBounds.minX || x > floorBounds.maxX || y < floorBounds.minY || y > floorBounds.maxY) return false;
  return floorRows[floorBounds.maxY - y][x - floorBounds.minX] === ".";
}

export const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
// Edge to edge, Chebyshev: 0 under him, 1 beside him (diagonally too).
export const edgeDistance = (position, size, [x, y]) =>
  Math.max(Math.max(position[0] - x, 0, x - (position[0] + size - 1)), Math.max(position[1] - y, 0, y - (position[1] + size - 1)));
