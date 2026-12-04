import type { Arena, Tree } from './arena.ts';
import { CROSSINGS, REGIONS, TRAILS, WATERWAYS, pathContains, seededRandom } from './arena-layout.ts';
import type { ArenaRegion, Crossing, Point, Structure } from './arena-layout.ts';

const TAU = Math.PI * 2;
const propSheetUrl = new URL('./assets/arena-props.webp', import.meta.url).href;
// Source bounds in the 1269 × 1240 artwork before compression.
const propBounds = {
  pine: [16, 13, 612, 589],
  shrub: [645, 37, 608, 543],
  rock: [9, 621, 604, 602],
  horn: [626, 622, 635, 598]
} as const;

export const GOLD = '#edca84';
export const ALLY = '#91dfba';
export const DANGER = '#ff876c';

export function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
}

export function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, TAU);
}

const surfaces = {
  grass: { seed: 1974, base: [53, 69, 42], weights: [27, 23, 17, 9], grain: 10 },
  stone: { seed: 1290, base: [86, 83, 66], weights: [14, 15, 17, 13], grain: 10 },
  dirt: { seed: 654, base: [124, 105, 72], weights: [18, 16, 18, 9], grain: 12 },
  water: { seed: 1675, base: [36, 67, 66], weights: [22, 13, 5, 3], grain: 4 }
};

// The repeatable textures stay in world coordinates as the camera moves.
function surfaceTexture(ctx: CanvasRenderingContext2D, surface: keyof typeof surfaces) {
  const size = 384;
  const tile = document.createElement('canvas');
  tile.width = tile.height = size;
  const paint = tile.getContext('2d')!;
  const { seed, base, weights, grain } = surfaces[surface];
  const random = seededRandom(seed);
  const image = paint.createImageData(size, size);
  const layers = [3, 8, 24, 64].map(cells => ({
    cells,
    samples: Array.from({ length: cells * cells }, random)
  }));

  const smooth = (t: number) => t * t * (3 - 2 * t);
  const valueAt = (x: number, y: number, cells: number, samples: number[]) => {
    const gridX = x * cells / size;
    const gridY = y * cells / size;
    const cx = Math.floor(gridX);
    const cy = Math.floor(gridY);
    const nx = (cx + 1) % cells;
    const ny = (cy + 1) % cells;
    const fx = smooth(gridX - cx);
    const fy = smooth(gridY - cy);
    const top = samples[cy * cells + cx] * (1 - fx) + samples[cy * cells + nx] * fx;
    const bottom = samples[ny * cells + cx] * (1 - fx) + samples[ny * cells + nx] * fx;
    return top * (1 - fy) + bottom * fy;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let shade = (random() - 0.5) * grain;
      for (const [index, { cells, samples }] of layers.entries()) {
        shade += (valueAt(x, y, cells, samples) - 0.5) * weights[index];
      }
      const i = (y * size + x) * 4;
      image.data[i] = base[0] + shade;
      image.data[i + 1] = base[1] + shade * 0.96;
      image.data[i + 2] = base[2] + shade * 0.67;
      image.data[i + 3] = 255;
    }
  }
  paint.putImageData(image, 0, 0);
  if (surface === 'water') return ctx.createPattern(tile, 'repeat')!;

  const stone = surface === 'stone';
  const flecks = stone ? ['#22272055', '#c5b79250', '#65574790'] : ['#142b20a0', '#9b995b70', '#b39a5760', '#536038'];
  for (let i = 0; i < 1900; i++) {
    paint.fillStyle = flecks[i % flecks.length];
    const x = random() * size;
    const y = random() * size;
    const length = (stone ? 1.5 : 3.1) * random() + 0.4;
    ellipse(paint, x, y, length, length * 0.24, random() * Math.PI);
    paint.fill();
  }
  return ctx.createPattern(tile, 'repeat')!;
}

function softShadow() {
  const size = 96;
  const tile = document.createElement('canvas');
  tile.width = tile.height = size;
  const paint = tile.getContext('2d')!;
  const gradient = paint.createRadialGradient(48, 48, 14, 48, 48, 48);
  gradient.addColorStop(0, '#10171088');
  gradient.addColorStop(0.62, '#10171065');
  gradient.addColorStop(1, '#10171000');
  paint.fillStyle = gradient;
  paint.fillRect(0, 0, size, size);
  return tile;
}

export function traceRoute(path: Path2D, points: Point[]) {
  path.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i++) {
    const bend = points[i];
    const before = points[i - 1];
    const after = points[i + 1];
    const entry = Math.min(0.3, 55 / Math.hypot(before.x - bend.x, before.y - bend.y));
    const exit = Math.min(0.3, 55 / Math.hypot(after.x - bend.x, after.y - bend.y));
    path.lineTo(bend.x + (before.x - bend.x) * entry, bend.y + (before.y - bend.y) * entry);
    path.quadraticCurveTo(bend.x, bend.y, bend.x + (after.x - bend.x) * exit, bend.y + (after.y - bend.y) * exit);
  }
  const end = points[points.length - 1];
  path.lineTo(end.x, end.y);
}

export function waterOutline(offset = 0) {
  const path = new Path2D();
  for (const water of WATERWAYS) {
    const radius = water.radius + offset;
    if (water.points.length === 1) {
      const { x, y } = water.points[0];
      path.moveTo(x + radius, y);
      path.arc(x, y, radius, 0, TAU);
      continue;
    }
    for (let i = 1; i < water.points.length; i++) {
      const from = water.points[i - 1];
      const to = water.points[i];
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      const dx = Math.sin(angle) * radius;
      const dy = -Math.cos(angle) * radius;
      path.moveTo(from.x + dx, from.y + dy);
      path.lineTo(to.x + dx, to.y + dy);
      path.arc(to.x, to.y, radius, angle - Math.PI / 2, angle + Math.PI / 2);
      path.lineTo(from.x - dx, from.y - dy);
      path.arc(from.x, from.y, radius, angle + Math.PI / 2, angle + Math.PI * 1.5);
      path.closePath();
    }
  }
  return path;
}

const TRAIL_PATH = new Path2D();
for (const trail of TRAILS) traceRoute(TRAIL_PATH, trail);

const SHORE_PATHS = [13, 5, 0, -7, -22].map(waterOutline);
const RIPPLE_PATH = new Path2D();
const waterRandom = seededRandom(735);
for (const { points, radius } of WATERWAYS) {
  for (const point of points) {
    const count = Math.round(radius * 0.32);
    for (let i = 0; i < count; i++) {
      const x = point.x + (waterRandom() - 0.5) * radius * 3.1;
      const y = point.y + (waterRandom() - 0.5) * radius * 2;
      const length = 5 + waterRandom() * 29;
      RIPPLE_PATH.moveTo(x, y);
      RIPPLE_PATH.quadraticCurveTo(x + length * 0.5, y - 2, x + length, y - 1);
    }
  }
}

const DETAIL_COLORS = {
  pines: ['#10271fc0', '#68845a85'],
  quarry: ['#302c23a0', '#c5ad8d9a'],
  camp: ['#213c298c', '#95aa6c95'],
  meadow: ['#c3a151c0', '#e0bc61ad'],
  ruins: ['#38334496', '#9d879da0'],
  lake: ['#203b34ba', '#8aaf7e8a']
};

const REGION_DETAILS = REGIONS.map((region, index) => {
  const random = seededRandom(2749 + index * 793);
  const paths = [new Path2D(), new Path2D()];
  for (let cluster = 0; cluster < 200; cluster++) {
    const angle = random() * TAU;
    const distance = Math.sqrt(random()) * 0.94;
    const x = region.ground.x + Math.cos(angle) * region.width * distance;
    const y = region.ground.y + Math.sin(angle) * region.height * distance;
    if (TRAILS.some(trail => pathContains(x, y, trail, 64))) continue;
    const path = paths[cluster % paths.length];
    for (let fleck = 0; fleck < 7; fleck++) {
      const px = x + (random() - 0.5) * 60;
      const py = y + (random() - 0.5) * 50;
      const size = 2 + random() * 5;
      path.moveTo(px - size, py + 1);
      if (region.id === 'quarry' || region.id === 'ruins') {
        path.lineTo(px + size * 0.55, py - size * 0.65);
        path.lineTo(px + size, py + size * 0.6);
      } else {
        path.quadraticCurveTo(px - 1, py - size, px + size * 0.6, py - size * 1.55);
        path.quadraticCurveTo(px + size * 0.05, py - size, px + size * 0.2, py + 1);
      }
      path.closePath();
    }
  }
  return paths;
});

const MEADOW_GRASS = [new Path2D(), new Path2D()];
const meadowRandom = seededRandom(91239);
for (let i = 0; i < 420; i++) {
  const angle = meadowRandom() * TAU;
  const distance = 70 + Math.sqrt(meadowRandom()) * 275;
  const x = Math.cos(angle) * distance;
  const y = Math.sin(angle) * distance * 0.67;
  if (y < -30 && Math.abs(x) < 55) continue;
  const height = 4 + meadowRandom() * 16;
  const path = MEADOW_GRASS[i % 3 === 0 ? 0 : 1];
  path.moveTo(x, y);
  path.quadraticCurveTo(x + 3, y - height * 0.6, x + 7, y - height);
}

export class ArenaVisuals {
  private props?: HTMLImageElement;
  private grass: CanvasPattern | undefined;
  private stone: CanvasPattern | undefined;
  private dirt: CanvasPattern | undefined;
  private water: CanvasPattern | undefined;
  private shadow?: HTMLCanvasElement;

  constructor(private readonly ctx: CanvasRenderingContext2D) {}

  private drawShadow(x: number, y: number, rx: number, ry: number) {
    this.shadow ??= softShadow();
    this.ctx.drawImage(this.shadow, x - rx, y - ry, rx * 2, ry * 2);
  }

  private drawProp(prop: keyof typeof propBounds, x: number, y: number, width: number) {
    if (!this.props) {
      this.props = new Image();
      this.props.src = propSheetUrl;
    }
    if (!this.props.naturalWidth) return false;

    const [left, top, sourceWidth, sourceHeight] = propBounds[prop];
    const scaleX = this.props.naturalWidth / 1269;
    const scaleY = this.props.naturalHeight / 1240;
    const height = width * sourceHeight / sourceWidth;
    this.ctx.drawImage(this.props, left * scaleX, top * scaleY, sourceWidth * scaleX, sourceHeight * scaleY,
      x - width / 2, y - height / 2, width, height);
    return true;
  }

  drawGround(arena: Arena, visible: (x: number, y: number, margin: number) => boolean) {
    const ctx = this.ctx;
    const { centerX: x, centerY: y, radius, pedestalCircleRadius } = arena;
    this.grass ??= surfaceTexture(ctx, 'grass');
    this.stone ??= surfaceTexture(ctx, 'stone');

    ctx.fillStyle = this.grass;
    circle(ctx, x, y, radius);
    ctx.fill();

    ctx.save();
    ctx.clip();
    for (const [index, region] of REGIONS.entries()) {
      if (!visible(region.ground.x, region.ground.y, Math.max(region.width, region.height))) continue;
      ctx.save();
      ctx.translate(region.ground.x, region.ground.y);
      ctx.scale(region.width, region.height);
      const soil = ctx.createRadialGradient(0, 0, 0.22, 0, 0, 1);
      soil.addColorStop(0, `${region.tint}da`);
      soil.addColorStop(0.62, `${region.tint}8a`);
      soil.addColorStop(1, `${region.tint}00`);
      ctx.fillStyle = soil;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
      for (const [i, path] of REGION_DETAILS[index].entries()) {
        ctx.fillStyle = DETAIL_COLORS[region.id][i];
        ctx.fill(path);
      }
    }

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#aaa37434';
    ctx.lineWidth = 73;
    ctx.stroke(TRAIL_PATH);
    this.dirt ??= surfaceTexture(ctx, 'dirt');
    ctx.strokeStyle = this.dirt;
    ctx.globalAlpha = 0.47;
    ctx.lineWidth = 56;
    ctx.stroke(TRAIL_PATH);
    ctx.globalAlpha = 0.29;
    ctx.lineWidth = 30;
    ctx.stroke(TRAIL_PATH);
    ctx.restore();

    const clearing = ctx.createRadialGradient(x - 32, y - 48, 85, x, y, 530);
    clearing.addColorStop(0, '#d0b98055');
    clearing.addColorStop(0.62, '#b6a16942');
    clearing.addColorStop(1, '#92795900');
    ctx.fillStyle = clearing;
    circle(ctx, x, y, 530);
    ctx.fill();

    // Worn stone beneath the supplies, with the surrounding launch ring scored into the clearing.
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = this.stone;
    circle(ctx, x, y, 270);
    ctx.fill();
    ctx.restore();

    const grades = ctx.createRadialGradient(x - 66, y - 75, 15, x, y, 270);
    grades.addColorStop(0, '#efcc8c3b');
    grades.addColorStop(0.82, '#8a6f3233');
    grades.addColorStop(1, '#1e241c3d');
    ctx.fillStyle = grades;
    ctx.fill();

    ctx.strokeStyle = '#d3bd7f48';
    ctx.lineWidth = 1;
    for (const r of [118, 224, 253, 266, 270, pedestalCircleRadius - 26, pedestalCircleRadius + 28]) {
      circle(ctx, x, y, r);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(x, y);
    for (let i = 0; i < 24; i++) {
      ctx.rotate(TAU / 24);
      ctx.strokeStyle = '#201e1470';
      ctx.beginPath();
      ctx.moveTo(119, 0);
      ctx.lineTo(266, 0);
      ctx.stroke();
      ctx.fillStyle = i % 2 === 0 ? '#ceb27280' : '#ceb27244';
      ctx.fillRect(pedestalCircleRadius - 32, -1, 7, 2);
      ctx.fillRect(pedestalCircleRadius + 25, -1, 7, 2);
    }
    ctx.restore();
  }

  drawWater(arena: Arena, time: number) {
    const ctx = this.ctx;
    this.water ??= surfaceTexture(ctx, 'water');
    ctx.save();
    circle(ctx, arena.centerX, arena.centerY, arena.radius);
    ctx.clip();
    const colors = ['#253e327e', '#8896819c', '#567468', '#375b58', this.water];
    for (const [index, shore] of SHORE_PATHS.entries()) {
      ctx.fillStyle = colors[index];
      ctx.fill(shore);
    }

    ctx.clip(SHORE_PATHS[2]);
    ctx.strokeStyle = '#a4c7b33c';
    ctx.lineWidth = 1;
    ctx.translate(6 * Math.sin(time * 0.0006), 3 * Math.cos(time * 0.001));
    ctx.stroke(RIPPLE_PATH);
    ctx.restore();
  }

  drawCrossing({ x, y, angle, length, width, kind }: Crossing) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const left = -length / 2;
    const top = -width / 2;
    ctx.fillStyle = '#142725a0';
    ctx.fillRect(left + 8, top + 12, length, width + 5);
    ctx.fillStyle = '#4d3929';
    ctx.fillRect(left, top, length, width);
    const planks = Math.ceil(length / 13);
    const step = length / planks;
    const timber = ['#826449', '#927253', '#a1815c', '#725943', '#947651'];
    for (let i = 0; i < planks; i++) {
      ctx.fillStyle = timber[(i * 7 + (i % 3)) % timber.length];
      ctx.fillRect(left + i * step, top + 2, step - 1.25, width - 4);
    }
    for (const side of [-1, 1]) {
      const railY = side * (width / 2 - 7);
      ctx.fillStyle = '#51402c';
      ctx.fillRect(left, railY - 4, length, 8);
      ctx.fillStyle = '#b49b71';
      ctx.fillRect(left, railY - 5, length, 2);
      for (let i = 0; i <= 6; i++) {
        ctx.fillStyle = '#3f3326';
        ctx.fillRect(left + 3 + (length - 17) * i / 6, railY - 6, 11, 12);
      }
    }
    if (kind === 'dock') {
      ctx.fillStyle = '#584331';
      ctx.fillRect(left + 10, top - 11, 63, width + 22);
      ctx.strokeStyle = '#bd9c68';
      ctx.strokeRect(left + 14, top - 7, 55, width + 14);
      ctx.strokeStyle = '#c0a16d';
      ellipse(ctx, left + 42, top + 14, 13, 8, -0.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawLandmark(region: ArenaRegion) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(region.site.x, region.site.y);
    if (region.id === 'ruins') {
      ctx.rotate(-0.075);
      ctx.fillStyle = this.stone ?? '#676453';
      ctx.fillRect(-144, -121, 288, 243);
      ctx.fillStyle = '#48454d6d';
      ctx.fillRect(-144, -121, 288, 243);
      ctx.strokeStyle = '#aea49995';
      ctx.lineWidth = 4;
      ctx.strokeRect(-148, -125, 296, 251);
      ctx.lineWidth = 1.5;
      for (let i = -115; i < 120; i += 34) {
        ctx.beginPath();
        ctx.moveTo(-139, i);
        ctx.lineTo(139, i + 3);
        ctx.stroke();
      }
      for (const r of [21, 39, 55]) {
        circle(ctx, 0, 0, r);
        ctx.stroke();
      }
    } else if (region.id === 'quarry') {
      for (const [rx, ry, color] of [[284, 236, '#a7977a72'], [250, 202, '#4b463a68'], [216, 168, '#a3987a7b']] as const) {
        ellipse(ctx, 44, 3, rx, ry, -0.37);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#c5af838a';
        ctx.stroke();
      }
      ctx.save();
      ctx.rotate(-0.34);
      for (let x = -180; x <= 183; x += 17) {
        ctx.fillStyle = '#514639';
        ctx.fillRect(x, -16, 7, 32);
      }
      for (const y of [-10, 10]) {
        ctx.fillStyle = '#302c27';
        ctx.fillRect(-188, y - 2, 379, 5);
        ctx.fillStyle = '#ae9e83';
        ctx.fillRect(-188, y - 2, 379, 1.5);
      }
      ctx.restore();
    } else if (region.id === 'meadow') {
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = '#dbbd72bc';
      ctx.stroke(MEADOW_GRASS[0]);
      ctx.strokeStyle = '#a68d52c0';
      ctx.stroke(MEADOW_GRASS[1]);
    } else if (region.id === 'camp' || region.id === 'pines') {
      ellipse(ctx, 0, 0, 153, 116, -0.17);
      ctx.fillStyle = '#9c80564f';
      ctx.fill();
      ctx.setLineDash([11, 7]);
      ctx.strokeStyle = '#ad9a6572';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      if (region.id === 'camp') {
        circle(ctx, 9, 27, 23);
        ctx.fillStyle = '#39392c';
        ctx.fill();
        ctx.strokeStyle = '#9e917c';
        ctx.setLineDash([7, 3]);
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = '#70604a';
        ctx.beginPath();
        ctx.moveTo(-5, 19);
        ctx.lineTo(21, 34);
        ctx.moveTo(17, 14);
        ctx.lineTo(2, 38);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawStructure({ x, y, radius, kind, angle }: Structure) {
    const ctx = this.ctx;
    this.drawShadow(x + 8, y + 12, radius * 1.19, radius * 1.13);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(radius, radius);
    ctx.lineWidth = 0.055;
    if (kind === 'shelter') {
      ctx.fillStyle = '#aa946c';
      ctx.beginPath();
      ctx.moveTo(-0.88, -0.57);
      ctx.lineTo(0.9, -0.57);
      ctx.lineTo(0.78, 0.54);
      ctx.lineTo(0.37, 0.71);
      ctx.lineTo(-0.82, 0.59);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#40382c';
      ctx.stroke();
      ctx.fillStyle = '#756348';
      ctx.beginPath();
      ctx.moveTo(-0.72, 0.01);
      ctx.lineTo(0.88, 0.04);
      ctx.lineTo(0.78, 0.54);
      ctx.lineTo(0.37, 0.71);
      ctx.lineTo(-0.82, 0.59);
      ctx.fill();
      ctx.strokeStyle = '#ddc497';
      ctx.beginPath();
      ctx.moveTo(-0.72, 0.01);
      ctx.lineTo(0.88, 0.04);
      ctx.stroke();
    } else if (kind === 'crate') {
      ctx.fillStyle = '#906c44';
      ctx.fillRect(-0.72, -0.67, 1.44, 1.34);
      ctx.strokeStyle = '#443729';
      ctx.strokeRect(-0.72, -0.67, 1.44, 1.34);
      ctx.beginPath();
      ctx.moveTo(-0.62, -0.24);
      ctx.lineTo(0.62, -0.24);
      ctx.moveTo(-0.62, 0.24);
      ctx.lineTo(0.62, 0.24);
      ctx.stroke();
      ctx.strokeStyle = '#b8986e';
      ctx.lineWidth = 0.12;
      ctx.beginPath();
      ctx.moveTo(-0.62, 0.56);
      ctx.lineTo(0.58, -0.58);
      ctx.stroke();
    } else if (kind === 'logs') {
      for (const [i, offset] of [-0.46, 0, 0.46].entries()) {
        ctx.fillStyle = ['#614631', '#775539', '#87684a'][i];
        ctx.fillRect(-0.81, offset - 0.22, 1.55, 0.44);
        ctx.fillStyle = '#ae8c5a';
        ellipse(ctx, 0.74, offset, 0.19, 0.22);
        ctx.fill();
        ctx.strokeStyle = '#6d5039';
        ellipse(ctx, 0.74, offset, 0.105, 0.13);
        ctx.stroke();
      }
    } else {
      circle(ctx, 0, 0, 1);
      ctx.fillStyle = '#7e7b71';
      ctx.fill();
      ctx.lineWidth = 0.14;
      ctx.strokeStyle = '#b9ab94';
      ctx.stroke();
      circle(ctx, 0, 0, 0.67);
      ctx.fillStyle = kind === 'well' ? '#222f2c' : '#66605a';
      ctx.fill();
      ctx.strokeStyle = '#47443c';
      ctx.lineWidth = 0.09;
      ctx.stroke();
      if (kind === 'column') {
        ctx.beginPath();
        ctx.moveTo(-0.85, -0.3);
        ctx.lineTo(0.06, -0.16);
        ctx.lineTo(0.28, 0.26);
        ctx.lineTo(0.67, 0.4);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawPedestals(arena: Arena, time: number, activePlayerIndex?: number) {
    const ctx = this.ctx;
    for (const ped of arena.pedestals) {
      ctx.save();
      ctx.translate(ped.x, ped.y);
      const r = ped.radius;
      if (ped.exploded) {
        const scorch = ctx.createRadialGradient(0, 0, 4, 0, 0, r * 1.7);
        scorch.addColorStop(0, '#10130f');
        scorch.addColorStop(0.6, '#1c1c14e6');
        scorch.addColorStop(1, '#221a1200');
        ctx.fillStyle = scorch;
        circle(ctx, 0, 0, r * 1.7);
        ctx.fill();
        ctx.rotate(ped.index);
        ctx.strokeStyle = '#6f655280';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.75, 0.2, 1.6);
        ctx.moveTo(-r * 0.75, 0);
        ctx.arc(0, 0, r * 0.75, Math.PI, 4.6);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      ctx.fillStyle = '#141b12aa';
      ellipse(ctx, 5, 7, r + 3, r + 1);
      ctx.fill();
      const plate = ctx.createLinearGradient(-r, -r, r, r);
      plate.addColorStop(0, '#939589');
      plate.addColorStop(0.47, '#535953');
      plate.addColorStop(1, '#313934');
      ctx.fillStyle = plate;
      circle(ctx, 0, 0, r);
      ctx.fill();
      ctx.strokeStyle = ped.index === activePlayerIndex ? GOLD : '#a8a38a';
      ctx.lineWidth = ped.index === activePlayerIndex ? 2 : 1;
      ctx.stroke();
      ctx.fillStyle = '#2b312a';
      circle(ctx, 0, 0, r - 5);
      ctx.fill();
      ctx.strokeStyle = '#151c17';
      ctx.stroke();

      ctx.fillStyle = '#b1ad92';
      for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
        circle(ctx, Math.cos(angle) * (r - 2.5), Math.sin(angle) * (r - 2.5), 1);
        ctx.fill();
      }

      if (ped.hasMine) {
        const pulse = 0.65 + 0.35 * Math.sin(time * 0.008 + ped.index);
        ctx.strokeStyle = `rgba(255, 116, 80, ${pulse})`;
        ctx.lineWidth = 1.8;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.arc(0, 0, r - 7, i * TAU / 4 + 0.15, i * TAU / 4 + 1.23);
          ctx.stroke();
        }
      }

      ctx.fillStyle = '#d6d6bb';
      ctx.font = '700 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`D${ped.districtId}`, 0, 0);
      ctx.restore();
    }
  }

  drawCornucopia(arena: Arena) {
    const ctx = this.ctx;
    const { centerX: x, centerY: y, cornucopiaRadius: r } = arena;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#151a13a0';
    ellipse(ctx, 8, 10, r + 9, r + 3);
    ctx.fill();

    const stone = ctx.createLinearGradient(-r, -r, r, r);
    stone.addColorStop(0, '#837d62');
    stone.addColorStop(0.56, '#4c4d3d');
    stone.addColorStop(1, '#333a2e');
    ctx.fillStyle = stone;
    circle(ctx, 0, 0, r);
    ctx.fill();
    ctx.strokeStyle = '#b7a06f';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = '#b8a57862';
    circle(ctx, 0, 0, r - 7);
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      ctx.rotate(TAU / 12);
      ctx.fillStyle = '#cab27b76';
      ctx.fillRect(r - 10, -1, 6, 2);
    }

    ctx.fillStyle = '#1b1c12a0';
    ellipse(ctx, 5, 20, 82, 60, 0.19);
    ctx.fill();
    if (this.drawProp('horn', 0, -3, 170)) {
      ctx.restore();
      return;
    }

    const horn = ctx.createLinearGradient(0, -64, 10, 66);
    horn.addColorStop(0, '#5f3d22');
    horn.addColorStop(0.28, '#d5a859');
    horn.addColorStop(0.5, '#b47836');
    horn.addColorStop(0.74, '#72471f');
    horn.addColorStop(1, '#39291c');
    ctx.fillStyle = horn;
    ctx.beginPath();
    ctx.moveTo(-87, -32);
    ctx.bezierCurveTo(-69, 8, 4, -76, 65, -48);
    ctx.bezierCurveTo(84, -27, 85, 31, 63, 57);
    ctx.bezierCurveTo(11, 64, -71, 41, -87, -32);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#50341c';
    ctx.lineWidth = 2;
    ctx.stroke();

    const lip = ctx.createLinearGradient(37, -55, 81, 55);
    lip.addColorStop(0, '#f7d28a');
    lip.addColorStop(0.45, '#b78646');
    lip.addColorStop(1, '#6a4629');
    ctx.fillStyle = '#212017';
    ellipse(ctx, 66, 4, 26, 55, 0.18);
    ctx.fill();
    ctx.strokeStyle = lip;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.restore();
  }

  drawTreeShadow(tree: Tree) {
    const ctx = this.ctx;
    this.drawShadow(tree.x + 15, tree.y + 17, tree.canopyRadius * 1.14, tree.canopyRadius);
    ctx.fillStyle = '#453b28';
    circle(ctx, tree.x, tree.y, tree.trunkRadius);
    ctx.fill();
  }

  drawFoliage(x: number, y: number, radius: number, isTree: boolean) {
    const ctx = this.ctx;
    if (!isTree) this.drawShadow(x + radius * 0.15, y + radius * 0.21, radius * 1.08, radius * 0.92);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(x + y) * 0.35);
    if (this.drawProp(isTree ? 'pine' : 'shrub', 0, 0, radius * 2.06)) {
      ctx.restore();
      return;
    }
    ctx.fillStyle = isTree ? '#243b2b' : '#354a2c';
    circle(ctx, 0, 0, radius * 0.91);
    ctx.fill();

    for (let i = 0; i < 10; i++) {
      ctx.rotate(TAU / 10);
      const lobeRadius = radius * (i % 3 === 0 ? 0.39 : 0.31);
      const lobeX = radius - lobeRadius - radius * (i % 4) * 0.025;
      ctx.fillStyle = isTree ? '#3c553a' : '#576b39';
      circle(ctx, lobeX, 0, lobeRadius);
      ctx.fill();
    }
    ctx.restore();
  }

  drawRock(x: number, y: number, radius: number) {
    const ctx = this.ctx;
    this.drawShadow(x + radius * 0.25, y + radius * 0.37, radius * 1.12, radius * 0.96);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(x + y) * 0.24);
    if (this.drawProp('rock', 0, 0, radius * 2)) {
      ctx.restore();
      return;
    }
    const stone = ctx.createLinearGradient(-radius, -radius, radius, radius);
    stone.addColorStop(0, '#aaa99a');
    stone.addColorStop(0.5, '#777e72');
    stone.addColorStop(1, '#484f49');
    ctx.fillStyle = stone;
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const angle = i * TAU / 7;
      const r = radius * (i % 3 === 0 ? 0.84 : 1);
      ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#424a40';
    ctx.stroke();
    ctx.restore();
  }
}
