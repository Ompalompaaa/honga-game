import type { Arena } from './arena.ts';
import { ARENA_CENTER, CROSSINGS, REGIONS, STRUCTURES } from './arena-layout.ts';
import { ArenaMap } from './arena-map.ts';
import { ALLY, ArenaVisuals, circle, DANGER, ellipse, GOLD } from './arena-visuals.ts';
import { drawGameIcon } from './game-icons.ts';
import type { Tribute } from './tribute.ts';
import type { Item, Projectile, Particle, FloatingText } from './types.ts';
import { MELEE_HALF_ARC, MELEE_HIT_PADDING, WEAPONS } from './weapons.ts';

const tagFont = '600 11px system-ui, sans-serif';
const TAU = Math.PI * 2;

export class CanvasRenderer {
  public width = window.innerWidth;
  public height = window.innerHeight;
  public cameraX = ARENA_CENTER;
  public cameraY = ARENA_CENTER;

  private pixelRatio = 1;
  private readonly minimap = new ArenaMap();
  private vignette?: CanvasGradient;
  private readonly scenery: ArenaVisuals;
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private readonly ctx: CanvasRenderingContext2D) {
    this.scenery = new ArenaVisuals(ctx);
  }

  public resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const canvas = this.ctx.canvas;
    const width = Math.round(this.width * this.pixelRatio);
    const height = Math.round(this.height * this.pixelRatio);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    this.vignette = undefined;
  }

  public updateCamera(targetX: number, targetY: number, dt: number) {
    this.cameraX += (targetX - this.cameraX) * Math.min(1, 10 * dt);
    this.cameraY += (targetY - this.cameraY) * Math.min(1, 10 * dt);
  }

  private visible(x: number, y: number, margin: number) {
    return Math.abs(x - this.cameraX) < this.width / 2 + margin &&
      Math.abs(y - this.cameraY) < this.height / 2 + margin;
  }

  public render(
    arena: Arena,
    tributes: Tribute[],
    items: Item[],
    projectiles: Pick<Projectile, 'x' | 'y' | 'vx' | 'vy'>[],
    particles: Particle[],
    floatingTexts: FloatingText[],
    activePlayerId?: string
  ) {
    const ctx = this.ctx;
    const time = this.reducedMotion.matches ? 0 : performance.now();
    const player = tributes.find(t => t.id === activePlayerId);
    ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    ctx.fillStyle = '#121b17';
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.save();
    ctx.translate(this.width / 2 - this.cameraX, this.height / 2 - this.cameraY);
    this.scenery.drawGround(arena, (x, y, margin) => this.visible(x, y, margin));
    this.scenery.drawWater(arena, time);
    for (const crossing of CROSSINGS) {
      if (this.visible(crossing.x, crossing.y, crossing.length / 2 + 20)) this.scenery.drawCrossing(crossing);
    }
    for (const region of REGIONS) {
      if (this.visible(region.site.x, region.site.y, 350)) this.scenery.drawLandmark(region);
    }
    this.scenery.drawPedestals(arena, time, player?.pedestalIndex);
    this.scenery.drawCornucopia(arena);

    const trees = arena.trees.filter(tree => this.visible(tree.x, tree.y, tree.canopyRadius + 24));
    for (const tree of trees) this.scenery.drawTreeShadow(tree);
    for (const rock of arena.rocks) {
      if (this.visible(rock.x, rock.y, rock.radius * 1.5)) this.scenery.drawRock(rock.x, rock.y, rock.radius);
    }
    for (const bush of arena.bushes) {
      if (this.visible(bush.x, bush.y, bush.radius * 1.5)) this.scenery.drawFoliage(bush.x, bush.y, bush.radius, false);
    }

    for (const structure of STRUCTURES) {
      if (this.visible(structure.x, structure.y, structure.radius + 25)) this.scenery.drawStructure(structure);
    }
    this.drawItems(items);
    this.drawTributes(tributes, player, time);
    this.drawProjectiles(projectiles);
    for (const tree of trees) {
      const overPlayer = player && Math.hypot(player.x - tree.x, player.y - tree.y) < tree.canopyRadius;
      ctx.globalAlpha = overPlayer ? 0.38 : 1;
      this.scenery.drawFoliage(tree.x, tree.y, tree.canopyRadius, true);
    }
    ctx.globalAlpha = 1;
    this.drawForcefield(arena, time);
    this.drawParticles(particles);
    this.drawFloatingTexts(floatingTexts);
    ctx.restore();

    this.drawLighting();
    this.drawMinimap(arena, tributes, items, player);
  }

  private drawItems(items: Item[]) {
    const ctx = this.ctx;
    for (const item of items) {
      if (!this.visible(item.x, item.y, item.radius + 4)) continue;
      const icon = item.type === 'weapon' ? item.weaponType ?? 'fists' : item.type;
      const color = item.type === 'medkit' ? ALLY : item.type === 'arrows' ? '#d9ddcf' : GOLD;
      const radius = item.type === 'weapon' ? 11.5 : 10;
      const { x, y } = item;
      ctx.fillStyle = '#101a14c9';
      ellipse(ctx, x + 1, y + 3, radius + 1.5, radius + 0.5);
      ctx.fill();
      ctx.fillStyle = '#252921';
      circle(ctx, x, y, radius);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.stroke();
      drawGameIcon(ctx, icon, x, y, radius * 1.45, color);
    }
  }

  private drawAttack(tribute: Tribute) {
    const ctx = this.ctx;
    const windup = tribute.attackWindup;
    if (windup) {
      const weapon = WEAPONS[windup.weapon];
      const progress = 1 - windup.remainingMs / weapon.windupMs;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 154, 104, ${0.6 + progress * 0.4})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      if (weapon.isRanged) {
        ctx.moveTo(22, 0);
        ctx.lineTo(155, 0);
      } else {
        const r = weapon.range + MELEE_HIT_PADDING;
        ctx.arc(0, 0, r, -MELEE_HALF_ARC, MELEE_HALF_ARC);
      }
      ctx.stroke();
      if (!weapon.isRanged) {
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fillStyle = `rgba(252, 136, 79, ${0.08 + progress * 0.12})`;
        ctx.fill();
      }
      ctx.restore();
    } else if (tribute.swingProgress > 0) {
      const range = tribute.attackWeapon.range + MELEE_HIT_PADDING;
      ctx.beginPath();
      ctx.arc(0, 0, range, -MELEE_HALF_ARC, MELEE_HALF_ARC);
      ctx.strokeStyle = `rgba(255, 212, 142, ${tribute.swingProgress * 0.85})`;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, range - 5, -MELEE_HALF_ARC + 0.12, MELEE_HALF_ARC - 0.12);
      ctx.strokeStyle = `rgba(255, 172, 105, ${tribute.swingProgress * 0.4})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  private drawTributes(tributes: Tribute[], player: Tribute | undefined, time: number) {
    const ctx = this.ctx;
    for (const t of tributes) {
      if (!t.alive || !this.visible(t.x, t.y, 170)) continue;
      const isPlayer = t.id === player?.id;
      const isAlly = t.id === player?.partnerId;
      const teamColor = isPlayer ? GOLD : isAlly ? ALLY : '#e9e4cf';
      const opacity = t.isStealthed ? (isPlayer || isAlly ? 0.65 : 0.25) : 1;
      const stride = Math.sin(time * (t.isSprinting ? 0.021 : 0.015) + t.pedestalIndex) *
        Math.min(4, Math.hypot(t.vx, t.vy) / 42);
      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.translate(t.x, t.y);

      ctx.fillStyle = '#12160ec4';
      ellipse(ctx, 3, 5, 19, 15, 0.25);
      ctx.fill();
      if (isPlayer || isAlly) {
        ctx.strokeStyle = teamColor;
        ctx.lineWidth = isPlayer ? 2.2 : 1.5;
        ctx.setLineDash(isAlly ? [5, 4] : []);
        circle(ctx, 0, 0, 21);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.save();
      ctx.rotate(t.attackWindup?.angle ?? t.angle);
      this.drawAttack(t);

      ctx.fillStyle = '#212520';
      ellipse(ctx, -9 + stride, -7, 8, 4, -0.12);
      ctx.fill();
      ellipse(ctx, -9 - stride, 7, 8, 4, 0.12);
      ctx.fill();

      ctx.fillStyle = t.districtInfo.color;
      ellipse(ctx, -1, 0, 12, 15);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#161e18';
      ctx.stroke();
      ctx.fillStyle = '#252b23';
      ctx.beginPath();
      ctx.roundRect(-13, -8.5, 11, 17, 3);
      ctx.fill();
      ctx.strokeStyle = '#121711';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#cdc8a172';
      ctx.fillRect(-10, -5, 3, 10);

      ctx.fillStyle = '#e1b68a';
      circle(ctx, 10 + stride * 0.5, -10, 4.5);
      ctx.fill();
      circle(ctx, 10 - stride * 0.5, 10, 4.5);
      ctx.fill();
      if (t.weapon !== 'fists') {
        drawGameIcon(ctx, t.weapon, 19, 8, t.weapon === 'knife' ? 15 : 21, '#fff0c9');
      }

      ctx.fillStyle = '#201b19';
      ellipse(ctx, 1, 0, 8.5, 7.8);
      ctx.fill();
      ctx.fillStyle = '#d4a77f';
      ellipse(ctx, 5, 0, 4, 5.6);
      ctx.fill();
      ctx.fillStyle = '#534033';
      ellipse(ctx, 0, 0, 5.8, 6.8);
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = '#896b52';
      ctx.stroke();
      ctx.restore();

      const label = isPlayer ? `${t.name} · Du` : isAlly ? `${t.name} · Partner` : `D${t.districtId} · ${t.name}`;
      ctx.font = tagFont;
      const w = Math.ceil(ctx.measureText(label).width) + 16;
      ctx.fillStyle = '#121915ed';
      ctx.beginPath();
      ctx.roundRect(-w / 2, -48, w, 19, 3);
      ctx.fill();
      ctx.fillStyle = teamColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, -39);
      const hp = Math.max(0, t.health / t.maxHealth);
      ctx.fillStyle = '#1a2119';
      ctx.fillRect(-w / 2 + 3, -30, w - 6, 2);
      ctx.fillStyle = hp <= 0.25 ? DANGER : hp <= 0.5 ? GOLD : '#89be88';
      ctx.fillRect(-w / 2 + 3, -30, (w - 6) * hp, 2);
      ctx.restore();
    }
  }

  private drawProjectiles(projectiles: Pick<Projectile, 'x' | 'y' | 'vx' | 'vy'>[]) {
    const ctx = this.ctx;
    for (const p of projectiles) {
      if (!this.visible(p.x, p.y, 50)) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      const trail = ctx.createLinearGradient(-46, 0, 0, 0);
      trail.addColorStop(0, '#ffd38c00');
      trail.addColorStop(1, '#ffd38c9e');
      ctx.fillStyle = trail;
      ctx.fillRect(-46, -1.2, 46, 2.4);
      ctx.fillStyle = '#fff0c9';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(6, -3.5);
      ctx.lineTo(7.5, -1);
      ctx.lineTo(-13, -1);
      ctx.lineTo(-13, 1);
      ctx.lineTo(7.5, 1);
      ctx.lineTo(6, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private drawParticles(particles: Particle[]) {
    const ctx = this.ctx;
    for (const part of particles) {
      ctx.fillStyle = part.color;
      ctx.globalAlpha = Math.max(0, part.alpha);
      const rotation = Math.atan2(part.vy, part.vx);
      ellipse(ctx, part.x, part.y, part.radius * 1.25, part.radius * 0.78, rotation);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawFloatingTexts(floatingTexts: FloatingText[]) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111b16';
    for (const ft of floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.alpha);
      ctx.fillStyle = ft.color;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  private drawForcefield(arena: Arena, time: number) {
    const ctx = this.ctx;
    const { centerX: x, centerY: y, radius } = arena;
    const pulse = 0.45 + 0.14 * Math.sin(time * 0.003);
    ctx.save();
    circle(ctx, x, y, radius);
    ctx.strokeStyle = '#83d6c41b';
    ctx.lineWidth = 20;
    ctx.stroke();
    ctx.strokeStyle = '#a2efdc6b';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = `rgba(205, 255, 242, ${pulse})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([11, 9]);
    ctx.lineDashOffset = -time / 50 % 20;
    ctx.stroke();
    ctx.restore();
  }

  private drawLighting() {
    const ctx = this.ctx;
    if (!this.vignette) {
      const x = this.width / 2;
      const y = this.height / 2;
      this.vignette = ctx.createRadialGradient(x, y, Math.min(x, y) * 0.42, x, y, Math.hypot(x, y));
      this.vignette.addColorStop(0, '#11191000');
      this.vignette.addColorStop(0.62, '#10171120');
      this.vignette.addColorStop(1, '#090f0dc0');
    }
    ctx.fillStyle = this.vignette;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  private drawMinimap(arena: Arena, tributes: Tribute[], items: Item[], player?: Tribute) {
    const ctx = this.ctx;
    const compact = this.width <= 650 || this.height <= 480;
    const radius = compact ? 44 : 65;
    const pad = Math.min(28, Math.max(12, this.width * 0.02));
    const x = this.width - pad - radius;
    const y = pad + 48 + radius;
    ctx.save();
    ctx.fillStyle = '#101814ef';
    circle(ctx, x, y, radius);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#9a8960';
    ctx.stroke();

    this.minimap.draw(ctx, arena, x, y, radius - 10, tributes, items, player);
    const region = arena.regionAt(player?.alive ? player.x : this.cameraX, player?.alive ? player.y : this.cameraY);
    if (!compact && region) {
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#141c17';
      ctx.lineWidth = 4;
      ctx.strokeText(region.name, x, y + radius + 12);
      ctx.fillStyle = '#f3eddc';
      ctx.fillText(region.name, x, y + radius + 12);
    }
    ctx.restore();
  }
}
