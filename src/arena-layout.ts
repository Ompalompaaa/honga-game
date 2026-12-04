export const ARENA_CENTER = 4500;
export const ARENA_RADIUS = 4200;
export const CLEARING_RADIUS = 520;

export interface Point {
  x: number;
  y: number;
}

export interface Circle extends Point {
  radius: number;
}

type RegionId = 'pines' | 'quarry' | 'camp' | 'meadow' | 'ruins' | 'lake';

interface RegionStyle {
  id: RegionId;
  name: string;
  tint: string;
  mapColor: string;
  // Relative densities of trees, bushes and rocks for this part of the arena.
  density: readonly [number, number, number];
}

export interface ArenaRegion extends RegionStyle {
  ground: Point;
  width: number;
  height: number;
  site: Point;
  trail: Point[];
}

export interface Waterway {
  points: Point[];
  radius: number;
}

export interface Crossing extends Point {
  angle: number;
  length: number;
  width: number;
  kind: 'bridge' | 'dock';
}

export interface Structure extends Circle {
  kind: 'logs' | 'crate' | 'shelter' | 'column' | 'well';
  angle: number;
}

export function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

export function segmentDistanceSquared(x: number, y: number, from: Point, to: Point) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  const along = lengthSquared ? Math.max(0, Math.min(1, ((x - from.x) * dx + (y - from.y) * dy) / lengthSquared)) : 0;
  return (x - from.x - dx * along) ** 2 + (y - from.y - dy * along) ** 2;
}

export function pathContains(x: number, y: number, points: Point[], radius: number) {
  if (points.length === 1) return (x - points[0].x) ** 2 + (y - points[0].y) ** 2 < radius ** 2;
  for (let i = 1; i < points.length; i++) {
    if (segmentDistanceSquared(x, y, points[i - 1], points[i]) < radius ** 2) return true;
  }
  return false;
}

export function isOnCrossing(x: number, y: number, crossing: Crossing) {
  const dx = x - crossing.x;
  const dy = y - crossing.y;
  const cos = Math.cos(crossing.angle);
  const sin = Math.sin(crossing.angle);
  return Math.abs(dx * cos + dy * sin) <= crossing.length / 2 &&
    Math.abs(dy * cos - dx * sin) <= crossing.width / 2;
}

const point = (x: number, y: number): Point => ({ x: x + ARENA_CENTER, y: y + ARENA_CENTER });
const points = (offsets: [number, number][]) => offsets.map(([x, y]) => point(x, y));

function region(
  style: RegionStyle,
  ground: [number, number, number, number],
  trail: [number, number][]
): ArenaRegion {
  const route = points(trail);
  return { ...style, ground: point(ground[0], ground[1]), width: ground[2], height: ground[3],
    site: route[route.length - 1], trail: route };
}

const bridgeAngle = Math.atan2(160, 360);
const bridgeCenter = point(1730, 480);
const bridgeLength = 414;
const bridgeOffsets: [number, number][] = [-1, 1].map(sign => [
  1730 + sign * Math.cos(bridgeAngle) * bridgeLength / 2,
  480 + sign * Math.sin(bridgeAngle) * bridgeLength / 2
]);

export const REGIONS = [
  region({
    id: 'pines', name: 'Tallskogen', tint: '#152f2a', mapColor: '#27483a', density: [0.78, 0.14, 0.08]
  }, [-230, -2540, 1660, 1680], [[-100, -445], [-235, -900], [-105, -1430], [-260, -1830], [-170, -2290]]),
  region({
    id: 'quarry', name: 'Stenbrottet', tint: '#857664', mapColor: '#696253', density: [0.13, 0.1, 0.67]
  }, [2370, -1650, 1400, 1490], [[275, -360], [740, -790], [1210, -1030], [1760, -1440], [2210, -1510]]),
  region({
    id: 'camp', name: 'Flodlägret', tint: '#667e4c', mapColor: '#435943', density: [0.34, 0.34, 0.16]
  }, [2680, 1110, 1320, 1430], [[420, 165], [905, 248], ...bridgeOffsets, [2240, 800], [2480, 1110]]),
  region({
    id: 'meadow', name: 'Höstängen', tint: '#9d8347', mapColor: '#706941', density: [0.12, 0.21, 0.1]
  }, [190, 2530, 1650, 1510], [[60, 445], [270, 990], [110, 1460], [335, 2000], [180, 2470]]),
  region({
    id: 'ruins', name: 'Myrruinen', tint: '#5b5265', mapColor: '#4d4c54', density: [0.2, 0.34, 0.27]
  }, [-2250, 1690, 1540, 1530], [[-370, 270], [-740, 740], [-1280, 990], [-1560, 1420], [-2170, 1560]]),
  region({
    id: 'lake', name: 'Spegelsjön', tint: '#43776d', mapColor: '#3d6459', density: [0.43, 0.27, 0.16]
  }, [-2510, -1460, 1460, 1400], [[-420, -175], [-840, -530], [-1200, -670], [-1545, -1110], [-1790, -1340]])
] satisfies ArenaRegion[];

export const TRAILS = [
  ...REGIONS.map(region => region.trail),
  points([[-170, -2290], [465, -2320], [1050, -2090], [1610, -2180], [2110, -1880], [2210, -1510]]),
  points([[-1790, -1340], [-1470, -1830], [-1080, -2240], [-645, -2410], [-170, -2290]]),
  points([[-2170, 1560], [-1610, 1755], [-1080, 2150], [-490, 2340], [180, 2470]]),
  points([[2480, 1110], [2760, 1530], [2920, 2040], [2740, 2560]])
];

export const WATERWAYS: Waterway[] = [
  ...([
    [-2540, -1480, 520], [-2790, -1260, 402], [-2440, -1790, 384], [-2840, -1640, 340],
    [-2590, 1360, 238], [-2770, 1530, 170], [-2350, 2060, 250], [-2580, 2095, 198],
    [-1790, 1940, 135], [-2020, 1140, 124], [-2460, 975, 112],
    [3320, -925, 232], [3520, -1030, 175], [1190, 1850, 210]
  ].map(([x, y, radius]) => ({ points: [point(x, y)], radius }))),
  { points: points([[3480, -1010], [3140, -879], [2780, -655], [2440, -600], [2170, -421],
    [1950, -140], [1810, 300], [1650, 660], [1740, 1040], [1650, 1350], [1460, 1630], [1180, 1840],
    [1270, 2090], [1560, 2380], [1930, 2570], [2300, 2920], [2530, 3200], [2730, 3470]]), radius: 135 }
];

export const CROSSINGS: Crossing[] = [
  { ...bridgeCenter, angle: bridgeAngle, length: bridgeLength, width: 112, kind: 'bridge' },
  { ...point(-1945, -1340), angle: 0, length: 380, width: 82, kind: 'dock' }
];

const structure = (kind: Structure['kind'], x: number, y: number, radius: number, angle = 0): Structure =>
  ({ kind, ...point(x, y), radius, angle });

export const STRUCTURES = [
  structure('logs', -296, -2360, 37, -0.32), structure('logs', -286, -2220, 29, 0.34),
  structure('crate', -60, -2380, 23, 0.2),
  structure('crate', 2150, -1600, 26, -0.1), structure('crate', 2230, -1610, 30, 0.11),
  structure('crate', 2325, -1445, 24, 0.47),
  structure('shelter', 2375, 1170, 54, -0.33), structure('shelter', 2575, 1030, 49, 0.65),
  structure('crate', 2595, 1180, 30, 0.15), structure('crate', 2625, 1140, 19, 0.4),
  structure('well', 180, 2470, 38), structure('crate', 278, 2500, 24, -0.21),
  structure('column', -2285, 1465, 32), structure('column', -2055, 1465, 32, 0.1),
  structure('column', -2280, 1660, 36, -0.05), structure('column', -2075, 1660, 31, 0.24),
  structure('column', -2165, 1415, 25, 0.18), structure('column', -2165, 1710, 26, -0.18),
  structure('crate', -1830, -1248, 26, 0.3), structure('logs', -1850, -1430, 29, 0.1)
];

export const LANDMARK_ROCKS: Circle[] = [
  ...points([[1990, -1670], [2080, -1740], [2190, -1770], [2310, -1770], [2410, -1710],
    [2475, -1590], [2470, -1330], [2350, -1275], [2250, -1280], [2170, -1320]])
    .map((center, i) => ({ ...center, radius: i % 3 === 0 ? 57 : 43 })),
  ...points([[-2360, 1480], [-2380, 1565], [-2360, 1635], [-2010, 1700], [-1980, 1635]])
    .map(center => ({ ...center, radius: 26 }))
];
