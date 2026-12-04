import { Arena } from './arena.ts';
import { Tribute } from './tribute.ts';
import type { AttackWindup, Projectile, Particle, FloatingText, Item, KillfeedEntry, PlayerInput } from './types.ts';
import { MELEE_HALF_ARC, MELEE_HIT_PADDING, PROJECTILE_SPAWN_OFFSET, WEAPONS } from './weapons.ts';
import { soundEngine } from './audio.ts';

const COUNTDOWN_SECONDS = 10;
const COMBAT_HIT_INTERVAL = 0.4;

export class GameSimulation {
  public arena: Arena;
  public tributes: Tribute[] = [];
  public projectiles: Projectile[] = [];
  public particles: Particle[] = [];
  public floatingTexts: FloatingText[] = [];
  public items: Item[] = [];
  public killfeed: KillfeedEntry[] = [];

  public countdown: number = COUNTDOWN_SECONDS;
  public gameTime: number = 0;
  public isStarted: boolean = false;
  public gameOver: boolean = false;
  public winnerName: string | null = null;
  public winnerDistrict: number | null = null;

  private lastBeepSecond: number = COUNTDOWN_SECONDS + 1;

  constructor(seed?: number) {
    this.arena = new Arena(seed);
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

  public applyInput(tribute: Tribute, input: PlayerInput, dt: number) {
    if (!tribute.alive || this.gameOver) return;
    tribute.angle = input.angle;
    if (input.attack) this.prepareAttack(tribute, input.angle);
    tribute.updateStamina(dt, input.sprint && (input.moveX !== 0 || input.moveY !== 0));
    if (input.eatBread) tribute.eatBread();
    if (input.useMed) tribute.useMedkit();
    tribute.applyMovement(input.moveX, input.moveY, dt, this.arena);
  }

  public update(dt: number) {
    if (this.gameOver) return;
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
        for (const pedestal of this.arena.pedestals) pedestal.hasMine = false;
        soundEngine.playGong();
        this.addFloatingText(this.arena.centerX, this.arena.centerY - 60, 'MÅ DE 74:E HUNGERSPELEN BÖRJA!', '#ffd700', 3.5);
      }
    }

    const matchTime = this.isStarted ? Math.max(0, this.gameTime - COUNTDOWN_SECONDS) : -1;
    for (const t of this.tributes) {
      if (t.alive && !t.isPlayer && !t.isPeerPlayer) {
        t.updateAI(dt, this.arena, this.tributes, this.items, matchTime, (attacker, angle) => {
          this.prepareAttack(attacker, angle);
        });
      }

      // Update swing visual animation
      if (t.swingProgress > 0) {
        t.swingProgress = Math.max(0, t.swingProgress - 5 * dt);
      }
    }

    for (const t of this.tributes) {
      if (!t.alive || !t.attackWindup) continue;
      const attack = t.attackWindup;
      attack.remainingMs -= dt * 1000;
      if (attack.remainingMs <= 0) {
        t.attackWindup = null;
        this.resolveAttack(t, attack);
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      if (this.advanceProjectile(this.projectiles[i], dt)) this.projectiles.splice(i, 1);
    }

    // 4. Update Item Pickups
    if (this.countdown <= 0) {
      for (const item of this.items) {
        if (item.awaitingClearance && !this.tributes.some(t => t.alive && Math.hypot(t.x - item.x, t.y - item.y) < 30)) {
          item.awaitingClearance = false;
        }
      }
      for (const t of this.tributes) {
        if (!t.alive) continue;
        const isBot = !t.isPlayer && !t.isPeerPlayer;
        for (let i = this.items.length - 1; i >= 0; i--) {
          const item = this.items[i];
          if (item.awaitingClearance || item.weaponType === t.weapon || Math.hypot(t.x - item.x, t.y - item.y) >= 30) continue;
          if (item.type === 'weapon' && (t.attackWindup || (isBot && !t.canEquipWeapon(item, this.items)))) continue;
          this.items.splice(i, 1);
          this.pickupItem(t, item);
        }
      }
    }

    this.updateParticles(dt);

    // 6. Update Floating Text
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 25 * dt;
      ft.life -= dt;
      ft.alpha = Math.min(1, ft.life / 0.5);
      if (ft.alpha <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }

    // 7. Check Victory condition
    const living = this.tributes.filter(t => t.alive);
    const survivor = living[0];
    if (this.isStarted && (!survivor || living.every(t => t.districtId === survivor.districtId))) {
      this.gameOver = true;
      if (survivor) {
        this.winnerName = living.map(t => t.name).join(' och ');
        this.winnerDistrict = survivor.districtId;
      }
    }
  }

  public updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const part = this.particles[i];
      part.x += part.vx * dt;
      part.y += part.vy * dt;
      part.alpha -= part.decay * dt;
      if (part.alpha <= 0) this.particles.splice(i, 1);
    }
  }

  private advanceProjectile(projectile: Projectile, dt: number): boolean {
    const p = projectile;
    const owner = this.tributes.find(t => t.id === p.ownerId);
    const speed = Math.hypot(p.vx, p.vy);
    const distance = Math.min(speed * dt, p.maxDistance - p.distanceTraveled);
    // Sample along the flight path so slower frames cannot skip over targets or cover.
    const steps = Math.max(1, Math.ceil(distance / 8));
    const step = distance / steps;
    for (let i = 0; i < steps; i++) {
      p.x += p.vx / speed * step;
      p.y += p.vy / speed * step;
      p.distanceTraveled += step;
      if (this.arena.checkSolidCollision(p.x, p.y, p.radius).hit) {
        this.createWoodHitParticles(p.x, p.y);
        return true;
      }
      const target = this.tributes.find(t => t.alive && t.id !== p.ownerId && t.id !== owner?.partnerId &&
        Math.hypot(t.x - p.x, t.y - p.y) < (t.isStealthed ? 16 : 22));
      if (target) {
        this.damageTribute(target, p.damage, `sköts av ${owner?.name ?? 'en pil'}`);
        return true;
      }
    }
    return p.maxDistance - p.distanceTraveled < 0.001;
  }

  private prepareAttack(tribute: Tribute, angle: number) {
    if (!tribute.alive || !this.isStarted || this.gameOver || tribute.attackWindup || this.gameTime < tribute.nextAttackTime) return;
    const weapon = tribute.attackWeapon;
    tribute.attackWindup = { weapon: weapon.type, angle, remainingMs: weapon.windupMs };
    tribute.nextAttackTime = this.gameTime + weapon.attackCooldownMs / 1000;
  }

  private resolveAttack(tribute: Tribute, attack: AttackWindup) {
    const wep = WEAPONS[attack.weapon];
    const targetAngle = attack.angle;
    tribute.swingProgress = wep.isRanged ? 0 : 1;
    tribute.angle = targetAngle;

    if (wep.isRanged) {
      tribute.arrows--;
      soundEngine.playArrowShoot();

      const speed = wep.projectileSpeed || 800;
      const damage = wep.damage * tribute.districtInfo.bonus.rangedDamageMultiplier;

      this.projectiles.push({
        id: `proj-${Math.random()}`,
        ownerId: tribute.id,
        x: tribute.x + Math.cos(targetAngle) * PROJECTILE_SPAWN_OFFSET,
        y: tribute.y + Math.sin(targetAngle) * PROJECTILE_SPAWN_OFFSET,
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
        if (d <= wep.range + MELEE_HIT_PADDING) {
          const angleToTarget = Math.atan2(target.y - tribute.y, target.x - tribute.x);
          const diff = Math.atan2(Math.sin(angleToTarget - targetAngle), Math.cos(angleToTarget - targetAngle));

          if (Math.abs(diff) < MELEE_HALF_ARC && this.arena.hasLineOfSight(tribute.x, tribute.y, target.x, target.y) &&
              this.damageTribute(target, baseDamage, `eliminerades av ${tribute.name}`)) {
            target.vx += Math.cos(angleToTarget) * 120;
            target.vy += Math.sin(angleToTarget) * 120;
          }
        }
      }
    }
  }

  private damageTribute(target: Tribute, damage: number, cause: string) {
    if (this.gameTime - target.lastCombatHitTime < COMBAT_HIT_INTERVAL) return false;
    target.lastCombatHitTime = this.gameTime;
    this.createBloodParticles(target.x, target.y);
    soundEngine.playHit();
    this.addFloatingText(target.x, target.y - 20, `-${Math.round(damage)}`, '#ff4444');
    if (target.takeDamage(damage)) this.handleTributeDeath(target, cause);
    return true;
  }

  private pickupItem(tribute: Tribute, item: Item) {
    soundEngine.playPickup();
    if (item.type === 'weapon' && item.weaponType) {
      // Drop current weapon if not fists
      if (tribute.weapon !== 'fists') {
        this.items.push({
          id: `dropped-${Math.random()}`,
          x: item.x,
          y: item.y,
          type: 'weapon',
          weaponType: tribute.weapon,
          name: WEAPONS[tribute.weapon].name,
          quantity: 1,
          radius: 16,
          awaitingClearance: true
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
    tribute.attackWindup = null;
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
