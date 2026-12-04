import type { Arena } from './arena.ts';
import { CROSSINGS, REGIONS, TRAILS } from './arena-layout.ts';
import { ALLY, DANGER, GOLD, circle, traceRoute, waterOutline } from './arena-visuals.ts';
import type { Tribute } from './tribute.ts';
import type { Item } from './types.ts';

const paths = new Path2D();
for (const trail of TRAILS) traceRoute(paths, trail);
const water = waterOutline();

export class ArenaMap {
  private readonly background = document.createElement('canvas');
  private cachedRadius = 0;

  private prepare(arena: Arena, radius: number, dpr: number) {
    const size = Math.ceil(radius * 2 * dpr);
    if (this.cachedRadius === radius && this.background.width === size) return;
    this.cachedRadius = radius;
    this.background.width = this.background.height = size;

    const ctx = this.background.getContext('2d')!;
    const scale = size / 2 / arena.radius;
    ctx.setTransform(scale, 0, 0, scale, size / 2 - arena.centerX * scale, size / 2 - arena.centerY * scale);
    circle(ctx, arena.centerX, arena.centerY, arena.radius);
    ctx.clip();
    ctx.fillStyle = '#283a2d';
    ctx.fill();
    for (const region of REGIONS) {
      ctx.save();
      ctx.translate(region.ground.x, region.ground.y);
      ctx.scale(region.width, region.height);
      const tint = ctx.createRadialGradient(0, 0, 0.3, 0, 0, 1);
      tint.addColorStop(0, region.mapColor);
      tint.addColorStop(1, `${region.mapColor}00`);
      ctx.fillStyle = tint;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }

    ctx.beginPath();
    const grid = 1000;
    const reach = Math.floor(arena.radius / grid) * grid;
    for (let offset = -reach; offset <= reach; offset += grid) {
      ctx.moveTo(arena.centerX + offset, arena.centerY - arena.radius);
      ctx.lineTo(arena.centerX + offset, arena.centerY + arena.radius);
      ctx.moveTo(arena.centerX - arena.radius, arena.centerY + offset);
      ctx.lineTo(arena.centerX + arena.radius, arena.centerY + offset);
    }
    ctx.lineWidth = Math.max(20, 0.55 * dpr / scale);
    ctx.strokeStyle = '#c3ce9e23';
    ctx.stroke();

    ctx.strokeStyle = '#d3b6819c';
    ctx.lineWidth = Math.max(33, 0.8 * dpr / scale);
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.stroke(paths);
    ctx.fillStyle = '#4a7b77';
    ctx.fill(water);

    ctx.fillStyle = '#d2ab71';
    for (const crossing of CROSSINGS) {
      ctx.save();
      ctx.translate(crossing.x, crossing.y);
      ctx.rotate(crossing.angle);
      const width = Math.max(crossing.width, 1.1 * dpr / scale);
      ctx.fillRect(-crossing.length / 2, -width / 2, crossing.length, width);
      ctx.restore();
    }
  }

  draw(
    ctx: CanvasRenderingContext2D, arena: Arena, x: number, y: number, radius: number,
    tributes: Tribute[], items: Item[], player: Tribute | undefined, overview = false
  ) {
    this.prepare(arena, radius, ctx.getTransform().a);
    ctx.drawImage(this.background, x - radius, y - radius, radius * 2, radius * 2);
    const scale = radius / arena.radius;
    const mapX = (wx: number) => x + (wx - arena.centerX) * scale;
    const mapY = (wy: number) => y + (wy - arena.centerY) * scale;
    const point = (wx: number, wy: number, size: number, color: string) => {
      ctx.fillStyle = color;
      circle(ctx, mapX(wx), mapY(wy), size);
      ctx.fill();
    };

    ctx.save();
    circle(ctx, x, y, radius);
    ctx.strokeStyle = '#99af90a0';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${overview ? 11 : 9}px monospace`;
    ctx.fillStyle = GOLD;
    ctx.fillText('N', x, y - radius - (overview ? 9 : 4.5));

    for (const item of items) {
      // Supplies at named sites have a shared marker.
      if (item.id.startsWith('landmark-')) continue;
      point(item.x, item.y, overview ? 1.3 : 0.7, '#e4dbb389');
    }

    point(arena.centerX, arena.centerY, overview ? 3.2 : 2.6, GOLD);
    for (const region of REGIONS) {
      const px = mapX(region.site.x);
      const py = mapY(region.site.y);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.PI / 4);
      const size = overview ? 5.7 : 3.4;
      ctx.fillStyle = '#e2c68f';
      ctx.fillRect(-size / 2, -size / 2, size, size);
      ctx.restore();

      if (overview) {
        ctx.font = `650 ${Math.max(9, Math.min(13, radius * 0.073))}px system-ui, sans-serif`;
        ctx.fillStyle = '#fff0d3';
        ctx.strokeStyle = '#1a241b';
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        const labelY = py + (region.id === 'pines' ? -11 : 12);
        ctx.strokeText(region.name, px, labelY);
        ctx.fillText(region.name, px, labelY);
      }
    }

    for (const tribute of tributes) {
      if (!tribute.alive || tribute.id === player?.id) continue;
      if (tribute.id === player?.partnerId) point(tribute.x, tribute.y, overview ? 3.8 : 2.7, ALLY);
      else if (!tribute.isStealthed) point(tribute.x, tribute.y, overview ? 2.5 : 1.7, DANGER);
    }
    if (player?.alive) {
      ctx.translate(mapX(player.x), mapY(player.y));
      ctx.rotate(player.angle);
      if (overview) ctx.scale(1.25, 1.25);
      ctx.fillStyle = '#fff0d3';
      ctx.strokeStyle = '#1b231c';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(5.4, 0);
      ctx.lineTo(-3.7, -3.6);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-3.7, 3.6);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
    }
    ctx.restore();
  }
}
