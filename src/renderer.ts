import { Arena } from './arena.ts';
import { Tribute } from './tribute.ts';
import { Item, Projectile, Particle, FloatingText } from './types.ts';
import { WEAPONS } from './weapons.ts';

export class CanvasRenderer {
  public ctx: CanvasRenderingContext2D;
  public width: number = window.innerWidth;
  public height: number = window.innerHeight;
  public cameraX: number = 2000;
  public cameraY: number = 2000;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
    this.resize();
  }

  public resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
  }

  public updateCamera(targetX: number, targetY: number, dt: number) {
    this.cameraX += (targetX - this.cameraX) * Math.min(1, 10 * dt);
    this.cameraY += (targetY - this.cameraY) * Math.min(1, 10 * dt);
  }

  public render(
    arena: Arena,
    tributes: Tribute[],
    items: Item[],
    projectiles: Projectile[],
    particles: Particle[],
    floatingTexts: FloatingText[],
    activePlayerId?: string
  ) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.save();
    // Center camera on screen
    ctx.translate(this.width / 2 - this.cameraX, this.height / 2 - this.cameraY);

    // 1. Arena Ground
    this.drawGround(arena);

    // 2. Water Bodies
    this.drawWater(arena);

    // 3. Pedestals & Landmines
    this.drawPedestals(arena);

    // 4. Cornucopia
    this.drawCornucopia(arena);

    // 5. Items on Ground
    this.drawItems(items);

    // 6. Rocks / Boulders
    this.drawRocks(arena);

    // 7. Bushes (Bottom layer)
    this.drawBushes(arena);

    // 8. Tributes
    const activePlayer = tributes.find(t => t.id === activePlayerId);
    this.drawTributes(tributes, activePlayer);

    // 9. Projectiles (Arrows)
    this.drawProjectiles(projectiles);

    // 10. Tree Trunks & Canopies (Drawn above characters for depth)
    this.drawTrees(arena, activePlayer);

    // 11. Particles (Explosions, blood, etc.)
    this.drawParticles(particles);

    // 12. Floating Damage / Info Texts
    this.drawFloatingTexts(floatingTexts);

    // 13. Forcefield Barrier
    this.drawForcefield(arena);

    ctx.restore();

    // 14. Minimap overlay (Screen space)
    this.drawMinimap(arena, tributes, items, activePlayer);
  }

  private drawGround(arena: Arena) {
    const ctx = this.ctx;
    // Base grass color
    ctx.fillStyle = '#2d4a22';
    ctx.beginPath();
    ctx.arc(arena.centerX, arena.centerY, arena.radius, 0, Math.PI * 2);
    ctx.fill();

    // Inner clearing around Cornucopia
    const grad = ctx.createRadialGradient(
      arena.centerX, arena.centerY, 100,
      arena.centerX, arena.centerY, 480
    );
    grad.addColorStop(0, '#596934');
    grad.addColorStop(0.7, '#3d5828');
    grad.addColorStop(1, '#2d4a22');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(arena.centerX, arena.centerY, 480, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawWater(arena: Arena) {
    const ctx = this.ctx;
    ctx.fillStyle = '#1e6091';
    for (const wb of arena.waterBodies) {
      ctx.beginPath();
      ctx.arc(wb.x, wb.y, wb.radius, 0, Math.PI * 2);
      ctx.fill();

      // Soft water highlight
      ctx.strokeStyle = '#34a0a4';
      ctx.lineWidth = 6;
      ctx.stroke();
    }
  }

  private drawPedestals(arena: Arena) {
    const ctx = this.ctx;
    for (const ped of arena.pedestals) {
      if (ped.exploded) {
        // Scorched crater
        ctx.fillStyle = '#1a1a1a';
        ctx.beginPath();
        ctx.arc(ped.x, ped.y, ped.radius * 1.3, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      // Metallic pedestal ring
      ctx.fillStyle = '#546e7a';
      ctx.beginPath();
      ctx.arc(ped.x, ped.y, ped.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#b0bec5';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Glowing landmine center during active phase
      if (ped.hasMine) {
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.008 + ped.index);
        ctx.fillStyle = `rgba(244, 67, 54, ${0.4 + 0.5 * pulse})`;
        ctx.beginPath();
        ctx.arc(ped.x, ped.y, 8, 0, Math.PI * 2);
        ctx.fill();
      }

      // District label
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`D${ped.districtId}`, ped.x, ped.y);
    }
  }

  private drawCornucopia(arena: Arena) {
    const ctx = this.ctx;
    const cx = arena.centerX;
    const cy = arena.centerY;

    // Golden horn shape
    ctx.save();
    ctx.translate(cx, cy);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(15, 20, 110, 75, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Metallic golden horn
    const hornGrad = ctx.createLinearGradient(-80, -60, 90, 60);
    hornGrad.addColorStop(0, '#ffd700');
    hornGrad.addColorStop(0.4, '#b8860b');
    hornGrad.addColorStop(0.7, '#d4af37');
    hornGrad.addColorStop(1, '#664d03');

    ctx.fillStyle = hornGrad;
    ctx.beginPath();
    ctx.moveTo(-90, 10);
    ctx.bezierCurveTo(-40, -90, 60, -80, 95, -30);
    ctx.lineTo(95, 30);
    ctx.bezierCurveTo(60, 80, -40, 90, -90, 10);
    ctx.closePath();
    ctx.fill();

    // Horn rim
    ctx.strokeStyle = '#fff3b0';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Cornucopia mouth opening
    ctx.fillStyle = '#1e140a';
    ctx.beginPath();
    ctx.ellipse(80, 0, 22, 55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.restore();
  }

  private drawItems(items: Item[]) {
    const ctx = this.ctx;
    for (const item of items) {
      // Glow under item
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.beginPath();
      ctx.arc(item.x, item.y, item.radius + 4, 0, Math.PI * 2);
      ctx.fill();

      // Icon / item badge
      let emoji = '📦';
      if (item.type === 'weapon') {
        if (item.weaponType === 'sword') emoji = '⚔️';
        else if (item.weaponType === 'bow') emoji = '🏹';
        else if (item.weaponType === 'knife') emoji = '🗡️';
        else if (item.weaponType === 'spear') emoji = '🔱';
      } else if (item.type === 'arrows') emoji = '🎯';
      else if (item.type === 'bread') emoji = '🍞';
      else if (item.type === 'medkit') emoji = '🩹';

      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(emoji, item.x, item.y);
    }
  }

  private drawRocks(arena: Arena) {
    const ctx = this.ctx;
    for (const r of arena.rocks) {
      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(r.x + 4, r.y + 6, r.radius, r.radius * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rock
      const grad = ctx.createRadialGradient(r.x - r.radius * 0.3, r.y - r.radius * 0.3, 2, r.x, r.y, r.radius);
      grad.addColorStop(0, '#90a4ae');
      grad.addColorStop(1, '#37474f');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawBushes(arena: Arena) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(46, 125, 50, 0.85)';
    for (const b of arena.bushes) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  private drawTributes(tributes: Tribute[], activePlayer?: Tribute) {
    const ctx = this.ctx;

    for (const t of tributes) {
      if (!t.alive) continue;

      ctx.save();
      ctx.translate(t.x, t.y);

      // Stealth opacity if hidden in bush
      if (t.isStealthed) {
        // Player sees themselves clearly, but other tributes are semi-transparent
        if (t.id === activePlayer?.id || t.id === activePlayer?.partnerId) {
          ctx.globalAlpha = 0.65;
        } else {
          ctx.globalAlpha = 0.25;
        }
      }

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(2, 6, 18, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rotate to tribute facing angle
      ctx.rotate(t.angle);

      // Attack swing arc visualization
      if (t.swingProgress > 0) {
        ctx.strokeStyle = `rgba(255, 215, 0, ${t.swingProgress * 0.8})`;
        ctx.lineWidth = 5;
        ctx.beginPath();
        const wepRange = WEAPONS[t.weapon].range;
        ctx.arc(0, 0, wepRange, -0.8, 0.8);
        ctx.stroke();
      }

      // Hands and Weapon
      ctx.fillStyle = '#ffcc80';
      ctx.beginPath();
      ctx.arc(14, -8, 5, 0, Math.PI * 2); // Right hand
      ctx.arc(14, 8, 5, 0, Math.PI * 2);  // Left hand
      ctx.fill();

      // Weapon item visually held
      const wep = WEAPONS[t.weapon];
      ctx.fillStyle = wep.color;
      if (t.weapon === 'sword') {
        ctx.fillRect(14, -3, 24, 6);
      } else if (t.weapon === 'spear') {
        ctx.fillRect(10, -2, 34, 4);
      } else if (t.weapon === 'bow') {
        ctx.strokeStyle = '#8d6e63';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(16, 0, 14, -Math.PI / 2.2, Math.PI / 2.2);
        ctx.stroke();
      } else if (t.weapon === 'knife') {
        ctx.fillRect(14, -2, 12, 4);
      }

      // Body (circle)
      ctx.fillStyle = t.districtInfo.color;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();

      // District outline ring
      const isPlayerAlly = activePlayer && t.id === activePlayer.partnerId;
      ctx.strokeStyle = t.isPlayer ? '#ffd700' : (isPlayerAlly ? '#00e676' : '#ffffff');
      ctx.lineWidth = t.isPlayer ? 4 : 2;
      ctx.stroke();

      // Head
      ctx.fillStyle = '#ffe0b2';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore(); // back to world coordinates

      // Name & District tag above head
      ctx.save();
      ctx.translate(t.x, t.y);

      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';

      let label = `${t.name} (D${t.districtId})`;
      if (t.isPlayer) label = `⭐ ${t.name} (DU)`;
      else if (activePlayer && t.id === activePlayer.partnerId) label = `🤝 ${t.name} (PARTNER)`;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.fillRect(-50, -42, 100, 16);

      ctx.fillStyle = t.isPlayer ? '#ffd700' : (isPlayerAlly ? '#69f0ae' : '#ffffff');
      ctx.fillText(label, 0, -30);

      // Mini Health Bar
      const hpPct = Math.max(0, t.health / t.maxHealth);
      const barW = 36;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(-barW / 2, -26, barW, 5);
      ctx.fillStyle = hpPct > 0.5 ? '#4caf50' : (hpPct > 0.25 ? '#ff9800' : '#f44336');
      ctx.fillRect(-barW / 2, -26, barW * hpPct, 5);

      ctx.restore();
    }
  }

  private drawProjectiles(projectiles: Projectile[]) {
    const ctx = this.ctx;
    for (const p of projectiles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      const angle = Math.atan2(p.vy, p.vx);
      ctx.rotate(angle);

      // Arrow shaft
      ctx.strokeStyle = '#8d6e63';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();

      // Arrow arrowhead
      ctx.fillStyle = '#cfd8dc';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(8, -4);
      ctx.lineTo(8, 4);
      ctx.closePath();
      ctx.fill();

      // Feather fletching
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-14, -3, 4, 6);

      ctx.restore();
    }
  }

  private drawTrees(arena: Arena, activePlayer?: Tribute) {
    const ctx = this.ctx;
    for (const tree of arena.trees) {
      // Tree trunk
      ctx.fillStyle = '#4e342e';
      ctx.beginPath();
      ctx.arc(tree.x, tree.y, tree.trunkRadius, 0, Math.PI * 2);
      ctx.fill();

      // Check if player is standing under this canopy
      let alpha = 0.92;
      if (activePlayer && Math.hypot(activePlayer.x - tree.x, activePlayer.y - tree.y) < tree.canopyRadius) {
        alpha = 0.35; // see-through when player is under
      }

      // Canopy foliage
      ctx.fillStyle = `rgba(27, 94, 32, ${alpha})`;
      ctx.beginPath();
      ctx.arc(tree.x, tree.y, tree.canopyRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(46, 125, 50, ${alpha})`;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }

  private drawParticles(particles: Particle[]) {
    const ctx = this.ctx;
    for (const part of particles) {
      ctx.fillStyle = part.color;
      ctx.globalAlpha = Math.max(0, part.alpha);
      ctx.beginPath();
      ctx.arc(part.x, part.y, part.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;
  }

  private drawFloatingTexts(floatingTexts: FloatingText[]) {
    const ctx = this.ctx;
    for (const ft of floatingTexts) {
      ctx.save();
      ctx.font = 'bold 16px sans-serif';
      ctx.fillStyle = ft.color;
      ctx.globalAlpha = Math.max(0, ft.alpha);
      ctx.textAlign = 'center';
      ctx.shadowColor = '#000000';
      ctx.shadowBlur = 4;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
    ctx.globalAlpha = 1.0;
  }

  private drawForcefield(arena: Arena) {
    const ctx = this.ctx;
    const pulse = 0.6 + 0.4 * Math.sin(performance.now() * 0.003);

    ctx.save();
    ctx.strokeStyle = `rgba(0, 229, 255, ${0.4 * pulse})`;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(arena.centerX, arena.centerY, arena.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  private drawMinimap(arena: Arena, tributes: Tribute[], items: Item[], activePlayer?: Tribute) {
    const ctx = this.ctx;
    const size = 150;
    const pad = 20;
    const mmX = this.width - size - pad;
    const mmY = pad;

    ctx.save();
    // Minimap circle mask
    ctx.beginPath();
    ctx.arc(mmX + size / 2, mmY + size / 2, size / 2, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(mmX, mmY, size, size);

    const scale = size / (arena.radius * 2.1);
    const toMmX = (wx: number) => mmX + size / 2 + (wx - arena.centerX) * scale;
    const toMmY = (wy: number) => mmY + size / 2 + (wy - arena.centerY) * scale;

    // Forcefield
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(toMmX(arena.centerX), toMmY(arena.centerY), arena.radius * scale, 0, Math.PI * 2);
    ctx.stroke();

    // Cornucopia
    ctx.fillStyle = '#ffd700';
    ctx.beginPath();
    ctx.arc(toMmX(arena.centerX), toMmY(arena.centerY), 6, 0, Math.PI * 2);
    ctx.fill();

    // Items
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    for (const it of items) {
      ctx.fillRect(toMmX(it.x) - 1, toMmY(it.y) - 1, 2, 2);
    }

    // Tributes
    for (const t of tributes) {
      if (!t.alive) continue;
      const isAlly = activePlayer && t.id === activePlayer.partnerId;
      if (t.id === activePlayer?.id) {
        ctx.fillStyle = '#ffd700'; // Player gold
        ctx.beginPath();
        ctx.arc(toMmX(t.x), toMmY(t.y), 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (isAlly) {
        ctx.fillStyle = '#00e676'; // Ally green
        ctx.beginPath();
        ctx.arc(toMmX(t.x), toMmY(t.y), 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#ef5350'; // Enemy red
        ctx.beginPath();
        ctx.arc(toMmX(t.x), toMmY(t.y), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    // Minimap border
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mmX + size / 2, mmY + size / 2, size / 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}
