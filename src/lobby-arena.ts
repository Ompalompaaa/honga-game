import { ARENA_CENTER, ARENA_RADIUS, CLEARING_RADIUS, REGIONS, TRAILS, seededRandom } from './arena-layout.ts';
import { circle, traceRoute, waterOutline } from './arena-visuals.ts';

const SIZE = 600;
const CENTER = SIZE / 2;
const RADIUS = 222;
const TAU = Math.PI * 2;

function drawTerrain(ctx: CanvasRenderingContext2D) {
  const scale = RADIUS / ARENA_RADIUS;
  const light = ctx.createLinearGradient(115, 85, 460, 530);
  light.addColorStop(0, '#59291b');
  light.addColorStop(0.45, '#241510');
  light.addColorStop(0.73, '#20120e');
  light.addColorStop(1, '#5e2717');

  ctx.save();
  circle(ctx, CENTER, CENTER, RADIUS);
  ctx.clip();
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.translate(CENTER - ARENA_CENTER * scale, CENTER - ARENA_CENTER * scale);
  ctx.scale(scale, scale);

  // The game has no elevation data. These contours shade the six terrain regions.
  ctx.lineWidth = 0.75 / scale;
  ctx.strokeStyle = '#e2a56b44';
  for (const [index, region] of REGIONS.entries()) {
    ctx.beginPath();
    for (let band = 1; band <= 11; band++) {
      const spread = 0.17 + band * 0.098;
      for (let step = 0; step <= 96; step++) {
        const angle = step * TAU / 96;
        const warp = 1 + 0.13 * Math.sin(3 * angle + index) + 0.072 * Math.cos(7 * angle + band * 0.19)
          + 0.026 * Math.sin(13 * angle + index);
        const x = region.ground.x + Math.cos(angle) * region.width * spread * warp;
        const y = region.ground.y + Math.sin(angle) * region.height * spread * warp;
        if (step === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    }
    ctx.stroke();
  }

  ctx.fillStyle = '#795037';
  ctx.fill(waterOutline(22));
  ctx.fillStyle = '#160f0d';
  ctx.fill(waterOutline());

  const trails = new Path2D();
  for (const trail of TRAILS) traceRoute(trails, trail);
  ctx.lineWidth = 1.15 / scale;
  ctx.strokeStyle = '#f6c184a3';
  ctx.setLineDash([3 / scale, 4 / scale]);
  ctx.stroke(trails);
  ctx.setLineDash([]);

  ctx.fillStyle = '#f0b879';
  for (const { site } of REGIONS) {
    ctx.save();
    ctx.translate(site.x, site.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-2.2 / scale, -2.2 / scale, 4.4 / scale, 4.4 / scale);
    ctx.restore();
  }
  ctx.restore();
}

export function drawLobbyArena(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const scale = canvas.width / SIZE;
  ctx.scale(scale, scale);

  const haze = ctx.createRadialGradient(CENTER, CENTER, 120, CENTER, CENTER, 297);
  haze.addColorStop(0, '#a6411500');
  haze.addColorStop(0.58, '#ad481c36');
  haze.addColorStop(0.77, '#8a381422');
  haze.addColorStop(1, '#8a381400');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, SIZE, SIZE);

  drawTerrain(ctx);

  // Twenty-four starting positions surround the central clearing.
  const clearing = CLEARING_RADIUS / ARENA_RADIUS * RADIUS;
  ctx.strokeStyle = '#edbb7970';
  ctx.lineWidth = 1;
  circle(ctx, CENTER, CENTER, clearing + 11);
  ctx.stroke();
  ctx.fillStyle = '#f3bd81';
  circle(ctx, CENTER, CENTER, 3.2);
  ctx.fill();
  for (let index = 0; index < 24; index++) {
    const angle = index * TAU / 24;
    circle(ctx, CENTER + Math.cos(angle) * clearing, CENTER + Math.sin(angle) * clearing, 1.45);
    ctx.fill();
  }

  for (const radius of [RADIUS, 232, 248, 271]) {
    circle(ctx, CENTER, CENTER, radius);
    ctx.strokeStyle = radius === RADIUS ? '#dc97688a' : '#dc976845';
    ctx.stroke();
  }

  for (let tick = 0; tick < 72; tick++) {
    const major = tick % 6 === 0;
    const angle = tick * TAU / 72;
    const inner = major ? 250 : 261;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    ctx.beginPath();
    ctx.moveTo(CENTER + dx * inner, CENTER + dy * inner);
    ctx.lineTo(CENTER + dx * 268, CENTER + dy * 268);
    ctx.strokeStyle = major ? '#eec28cab' : '#d09a6b60';
    ctx.lineWidth = major ? 1.6 : 1;
    ctx.stroke();
  }

  const arcs = [
    { radius: 232, start: 3.3, end: 5.32, light: '#ffd29e', glow: '#e86530' },
    { radius: 248, start: 0.26, end: 1.64, light: '#ff9a61', glow: '#ed521d' },
    { radius: 248, start: 3.68, end: 4.13, light: '#f6b77d', glow: '#e87539' }
  ];
  for (const arc of arcs) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, arc.radius, arc.start, arc.end);
    ctx.lineCap = 'round';
    ctx.shadowColor = arc.glow;
    ctx.shadowBlur = 17 * scale;
    ctx.strokeStyle = arc.glow;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = arc.light;
    ctx.lineWidth = 1.7;
    ctx.stroke();
    ctx.restore();
  }

  const random = seededRandom(74);
  const embers = ['#fa9765be', '#dd693472', '#ffc68cdd'];
  for (let index = 0; index < 340; index++) {
    const { start, end, radius } = arcs[index % arcs.length];
    const angle = start + (end - start) * random();
    const drift = (random() - random()) * 63;
    const x = CENTER + Math.cos(angle) * (radius + drift);
    const y = CENTER + Math.sin(angle) * (radius + drift);
    const size = 0.45 + random() ** 3 * 2.2;
    ctx.fillStyle = embers[Math.floor(random() * embers.length)];
    ctx.fillRect(x, y, size, size);
  }
}
