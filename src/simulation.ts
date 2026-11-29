import { Arena } from './arena.ts';
import { Tribute } from './tribute.ts';
import { Projectile, Particle, FloatingText, Item, KillfeedEntry, WeaponType } from './types.ts';
import { WEAPONS } from './weapons.ts';
import { soundEngine } from './audio.ts';

export class GameSimulation {
  public arena: Arena;
  public tributes: Tribute[] = [];
  public projectiles: Projectile[] = [];
  public particles: Particle[] = [];
  public floatingTexts: FloatingText[] = [];
  public items: Item[] = [];
  public killfeed: KillfeedEntry[] = [];

  public countdown: number = 10.0; // 10 seconds
  public gameTime: number = 0;
  public isStarted: boolean = false;
  public gameOver: boolean = false;
  public winnerName: string | null = null;
  public winnerDistrict: number | null = null;

  private lastBeepSecond: number = 11;

  constructor() {
    this.arena = new Arena();
    this.items = [...this.arena.initialItems];
    this.createTributes();
  }

  private createTributes() {
    this.tributes = [];
    const pedestals = this.arena.pedestals;

    for (let i = 0; i < 24; i++) {
      const ped = pedestals[i];
      const tribute = new Tribute(
        `tribute-${i}`,
        ped.districtId,
        ped.tributeIndex,
        i,
        ped.x,
        ped.y,
        false
      );
      this.tributes.push(tribute);
    }

    // Link district partners (each district has index 0 and 1)
    for (let d = 1; d <= 12; d++) {
      const pair = this.tributes.filter(t => t.districtId === d);
      if (pair.length === 2) {
        pair[0].partnerId = pair[1].id;
        pair[1].partnerId = pair[0].id;
      }
    }
  }

  public setPlayerDistrict(districtId: number, tributeIndex: number = 0) {
    const trib = this.tributes.find(t => t.districtId === districtId && t.tributeIndex === tributeIndex);
    if (trib) {
      // Clear previous player flags
      this.tributes.forEach(t => { if (t.isPlayer) t.isPlayer = false; });
      trib.isPlayer = true;
    }
  }

  public getPlayerTribute(): Tribute | undefined {
    return this.tributes.find(t => t.isPlayer);
  }

  public update(dt: number) {
    this.gameTime += dt;

    // 1. Countdown & Landmines
    if (this.countdown > 0) {
      this.countdown -= dt;
      const currentSec = Math.ceil(this.countdown);
      if (currentSec < this.lastBeepSecond && currentSec > 0) {
        this.lastBeepSecond = currentSec;
        soundEngine.playCountdownBeep(currentSec <= 3);
      }

      // Check if anyone left their pedestal during countdown!
      for (const t of this.tributes) {
        if (!t.alive) continue;
        const ped = this.arena.pedestals[t.pedestalIndex];
        const distFromPed = Math.hypot(t.x - ped.x, t.y - ped.y);
        if (distFromPed > 28 && !t.hasSteppedOffPedestal) {
          // BOOM! Landmine explosion!
          t.hasSteppedOffPedestal = true;
          ped.exploded = true;
          soundEngine.playMineExplosion();
          this.createExplosion(ped.x, ped.y);
          t.takeDamage(9999);
          this.handleTributeDeath(t, 'klev av startplattan och sprängdes av en landmina!');
        }
      }

      if (this.countdown <= 0) {
        this.countdown = 0;
        this.isStarted = true;
        soundEngine.playGong();
        this.addFloatingText(this.arena.centerX, this.arena.centerY - 60, 'MÅ DE 74:E HUNGERSPELEN BÖRJA!', '#ffd700', 3.5);
      }
    }

    // 2. Update AI tributes
    for (const t of this.tributes) {
      if (t.alive && !t.isPlayer && !t.isPeerPlayer) {
        t.updateAI(dt, this.arena, this.tributes, this.items, this.countdown, (attacker, angle) => {
          this.executeAttack(attacker, angle);
        });
      }

      // Update swing visual animation
      if (t.swingProgress > 0) {
        t.swingProgress = Math.max(0, t.swingProgress - 5 * dt);
      }
    }

    // 3. Update Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const prevX = p.x;
      const prevY = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.distanceTraveled += Math.hypot(p.x - prevX, p.y - prevY);

      // Check collision with trees or rocks
      const solid = this.arena.checkSolidCollision(p.x, p.y, p.radius);
      if (solid.hit || p.distanceTraveled >= p.maxDistance) {
        this.createWoodHitParticles(p.x, p.y);
        this.projectiles.splice(i, 1);
        continue;
      }

      // Check hit with tributes
      const owner = this.tributes.find(t => t.id === p.ownerId);
      let hit = false;
      for (const target of this.tributes) {
        if (!target.alive || target.id === p.ownerId || (owner && target.id === owner.partnerId)) continue;
        const d = Math.hypot(target.x - p.x, target.y - p.y);
        if (d < (target.isStealthed ? 16 : 22)) {
          hit = true;
          this.createBloodParticles(target.x, target.y);
          soundEngine.playHit();
          this.addFloatingText(target.x, target.y - 20, `-${Math.round(p.damage)}`, '#ff3333');

          const died = target.takeDamage(p.damage);
          if (died) {
            this.handleTributeDeath(target, `sköts av ${owner ? owner.name : 'en pil'}`);
          }
          break;
        }
      }

      if (hit) {
        this.projectiles.splice(i, 1);
      }
    }

    // 4. Update Item Pickups
    if (this.countdown <= 0) {
      for (const t of this.tributes) {
        if (!t.alive) continue;
        for (let i = this.items.length - 1; i >= 0; i--) {
          const item = this.items[i];
          const d = Math.hypot(t.x - item.x, t.y - item.y);
          if (d < 30) {
            this.pickupItem(t, item);
            this.items.splice(i, 1);
          }
        }
      }
    }

    // 5. Update Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const part = this.particles[i];
      part.x += part.vx * dt;
      part.y += part.vy * dt;
      part.alpha -= part.decay * dt;
      if (part.alpha <= 0) {
        this.particles.splice(i, 1);
      }
    }

    // 6. Update Floating Text
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 25 * dt;
      ft.alpha -= 0.6 * dt;
      if (ft.alpha <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }

    // 7. Check Victory condition
    const living = this.tributes.filter(t => t.alive);
    if (living.length <= 1 && !this.gameOver && this.isStarted) {
      this.gameOver = true;
      if (living.length === 1) {
        this.winnerName = living[0].name;
        this.winnerDistrict = living[0].districtId;
      }
    }
  }

  public executeAttack(tribute: Tribute, targetAngle: number) {
    if (!tribute.alive) return;
    const wep = WEAPONS[tribute.weapon];
    const now = performance.now();
    tribute.lastAttackTime = now;
    tribute.swingProgress = 1.0;
    tribute.angle = targetAngle;

    if (wep.isRanged) {
      if (tribute.arrows <= 0) return;
      tribute.arrows--;
      soundEngine.playArrowShoot();

      const speed = wep.projectileSpeed || 800;
      const damage = wep.damage * tribute.districtInfo.bonus.rangedDamageMultiplier;

      this.projectiles.push({
        id: `proj-${Math.random()}`,
        ownerId: tribute.id,
        x: tribute.x + Math.cos(targetAngle) * 20,
        y: tribute.y + Math.sin(targetAngle) * 20,
        vx: Math.cos(targetAngle) * speed,
        vy: Math.sin(targetAngle) * speed,
        damage,
        distanceTraveled: 0,
        maxDistance: wep.range,
        radius: 4,
        color: '#ffffff'
      });
    } else {
      // Melee attack
      soundEngine.playSwing();
      const baseDamage = wep.damage * tribute.districtInfo.bonus.meleeDamageMultiplier;

      // Check arc hit
      for (const target of this.tributes) {
        if (!target.alive || target.id === tribute.id || target.id === tribute.partnerId) continue;
        const d = Math.hypot(target.x - tribute.x, target.y - tribute.y);
        if (d <= wep.range + 18) {
          const angleToTarget = Math.atan2(target.y - tribute.y, target.x - tribute.x);
          let diff = Math.abs(angleToTarget - targetAngle);
          while (diff > Math.PI) diff = Math.abs(diff - Math.PI * 2);

          if (diff < 1.1) {
            // Hit!
            soundEngine.playHit();
            this.createBloodParticles(target.x, target.y);

            // Knockback
            target.vx += Math.cos(angleToTarget) * 120;
            target.vy += Math.sin(angleToTarget) * 120;

            const died = target.takeDamage(baseDamage);
            this.addFloatingText(target.x, target.y - 20, `-${Math.round(baseDamage)}`, '#ff4444');

            if (died) {
              this.handleTributeDeath(target, `eliminerades av ${tribute.name}`);
            }
          }
        }
      }
    }
  }

  private pickupItem(tribute: Tribute, item: Item) {
    soundEngine.playPickup();
    if (item.type === 'weapon' && item.weaponType) {
      // Drop current weapon if not fists
      if (tribute.weapon !== 'fists') {
        this.items.push({
          id: `dropped-${Math.random()}`,
          x: tribute.x + (Math.random() * 20 - 10),
          y: tribute.y + (Math.random() * 20 - 10),
          type: 'weapon',
          weaponType: tribute.weapon,
          name: WEAPONS[tribute.weapon].name,
          quantity: 1,
          radius: 16
        });
      }
      tribute.weapon = item.weaponType;
      this.addFloatingText(tribute.x, tribute.y - 30, `+ ${item.name}`, '#4fc3f7');
    } else if (item.type === 'arrows') {
      tribute.arrows += item.quantity;
      this.addFloatingText(tribute.x, tribute.y - 30, `+ ${item.quantity} Pilar`, '#81c784');
    } else if (item.type === 'bread') {
      tribute.bread += 1;
      this.addFloatingText(tribute.x, tribute.y - 30, `+ Bröd`, '#ffb74d');
    } else if (item.type === 'medkit') {
      tribute.medkits += 1;
      this.addFloatingText(tribute.x, tribute.y - 30, `+ Första hjälpen`, '#e57373');
    }
  }

  public handleTributeDeath(tribute: Tribute, cause: string) {
    // Iconic cannon shot!
    soundEngine.playCannon();

    // Drop items
    if (tribute.weapon !== 'fists') {
      this.items.push({
        id: `drop-${Math.random()}`,
        x: tribute.x,
        y: tribute.y,
        type: 'weapon',
        weaponType: tribute.weapon,
        name: WEAPONS[tribute.weapon].name,
        quantity: 1,
        radius: 16
      });
    }
    if (tribute.arrows > 0) {
      this.items.push({
        id: `drop-arr-${Math.random()}`,
        x: tribute.x + 12,
        y: tribute.y + 12,
        type: 'arrows',
        name: 'Pilar',
        quantity: tribute.arrows,
        radius: 15
      });
    }

    const entry: KillfeedEntry = {
      id: `kf-${Date.now()}-${Math.random()}`,
      text: `${tribute.name} (Distrikt ${tribute.districtId}) ${cause}`,
      victimName: tribute.name,
      victimDistrict: tribute.districtId,
      isCannon: true,
      timestamp: Date.now()
    };
    this.killfeed.unshift(entry);
    if (this.killfeed.length > 8) this.killfeed.pop();
  }

  public createBloodParticles(x: number, y: number) {
    for (let i = 0; i < 12; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 90;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2 + Math.random() * 3,
        color: '#c62828',
        alpha: 1.0,
        decay: 1.8,
        life: 0.6
      });
    }
  }

  public createExplosion(x: number, y: number) {
    for (let i = 0; i < 40; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 260;
      const isFire = Math.random() > 0.4;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 3 + Math.random() * 6,
        color: isFire ? (Math.random() > 0.5 ? '#ff5722' : '#ffeb3b') : '#424242',
        alpha: 1.0,
        decay: 1.2,
        life: 0.8
      });
    }
  }

  private createWoodHitParticles(x: number, y: number) {
    for (let i = 0; i < 6; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 20 + Math.random() * 50;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2,
        color: '#8d6e63',
        alpha: 0.8,
        decay: 2.2,
        life: 0.4
      });
    }
  }

  public addFloatingText(x: number, y: number, text: string, color: string = '#ffffff', duration: number = 1.0) {
    this.floatingTexts.push({
      x,
      y,
      text,
      color,
      alpha: 1.0,
      life: duration
    });
  }
}
