import { WeaponType, Item, Projectile, FloatingText, Particle, DistrictInfo } from './types.ts';
import { getDistrict } from './districts.ts';
import { WEAPONS } from './weapons.ts';
import { Arena } from './arena.ts';

export class Tribute {
  public id: string;
  public name: string;
  public districtId: number;
  public tributeIndex: number;
  public isPlayer: boolean = false;
  public isPeerPlayer: boolean = false;
  public peerId?: string;

  public x: number;
  public y: number;
  public vx: number = 0;
  public vy: number = 0;
  public angle: number = 0;

  public baseSpeed: number = 210;
  public maxHealth: number = 100;
  public health: number = 100;
  public stamina: number = 100;
  public maxStamina: number = 100;
  public isSprinting: boolean = false;

  public weapon: WeaponType = 'fists';
  public arrows: number = 0;
  public medkits: number = 0;
  public bread: number = 0;

  public alive: boolean = true;
  public pedestalIndex: number;
  public hasSteppedOffPedestal: boolean = false;

  public partnerId: string | null = null;
  public lastAttackTime: number = 0;
  public swingProgress: number = 0; // 0 to 1 for rendering attack slash
  public isStealthed: boolean = false;

  public districtInfo: DistrictInfo;
  public aiRole: 'aggressive' | 'balanced' | 'survivalist';

  // AI State variables
  private aiTargetId: string | null = null;
  private aiTargetItem: Item | null = null;
  private aiStateTimer: number = 0;
  private aiFleeTimer: number = 0;

  constructor(
    id: string,
    districtId: number,
    tributeIndex: number,
    pedestalIndex: number,
    startX: number,
    startY: number,
    isPlayer: boolean = false
  ) {
    this.id = id;
    this.districtId = districtId;
    this.tributeIndex = tributeIndex;
    this.pedestalIndex = pedestalIndex;
    this.x = startX;
    this.y = startY;
    this.isPlayer = isPlayer;

    this.districtInfo = getDistrict(districtId);
    const tribData = this.districtInfo.tributes[tributeIndex];
    this.name = tribData.name;
    this.aiRole = tribData.defaultRole;

    // Apply district bonuses
    this.maxHealth = 100 + this.districtInfo.bonus.maxHealthBonus;
    this.health = this.maxHealth;
    this.baseSpeed = 210 * this.districtInfo.bonus.speedMultiplier;

    // Face toward center of arena at start
    this.angle = Math.atan2(2000 - startY, 2000 - startX);
  }

  public takeDamage(amount: number): boolean {
    if (!this.alive) return false;
    this.health -= amount;
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
      return true; // died
    }
    return false;
  }

  public heal(amount: number) {
    if (!this.alive) return;
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  public useMedkit(): boolean {
    if (this.medkits > 0 && this.health < this.maxHealth) {
      this.medkits--;
      const bonus = this.districtId === 8 ? 1.3 : 1.0;
      this.heal(45 * bonus);
      return true;
    }
    return false;
  }

  public eatBread(): boolean {
    if (this.bread > 0 && this.health < this.maxHealth) {
      this.bread--;
      this.heal(25);
      this.stamina = Math.min(this.maxStamina, this.stamina + 40);
      return true;
    }
    return false;
  }

  // Update stamina regeneration / sprint
  public updateStamina(dt: number, wantSprint: boolean) {
    if (wantSprint && this.stamina > 5) {
      this.isSprinting = true;
      this.stamina = Math.max(0, this.stamina - 30 * dt);
    } else {
      this.isSprinting = false;
      this.stamina = Math.min(this.maxStamina, this.stamina + 22 * dt);
    }
  }

  // AI Logic update
  public updateAI(
    dt: number,
    arena: Arena,
    allTributes: Tribute[],
    items: Item[],
    countdownSeconds: number,
    onAttack: (tribute: Tribute, targetAngle: number) => void
  ) {
    if (!this.alive || this.isPlayer || this.isPeerPlayer) return;

    // Phase 0: COUNTDOWN - Stay rigidly still on pedestal!
    if (countdownSeconds > 0) {
      this.vx = 0;
      this.vy = 0;
      return;
    }

    this.aiStateTimer += dt;

    // Check if partner is the player or ally
    const partner = allTributes.find(t => t.id === this.partnerId && t.alive);

    // Health check - use item if wounded
    if (this.health < this.maxHealth * 0.6) {
      if (this.medkits > 0) this.useMedkit();
      else if (this.bread > 0) this.eatBread();
    }

    // Flee state if low health
    if (this.health < this.maxHealth * 0.35) {
      this.aiFleeTimer = Math.max(this.aiFleeTimer, 3.0);
    }

    let moveX = 0;
    let moveY = 0;

    if (this.aiFleeTimer > 0) {
      this.aiFleeTimer -= dt;
      // Flee away from closest enemies toward trees / bushes
      const enemies = allTributes.filter(t => t.alive && t.id !== this.id && t.id !== this.partnerId);
      if (enemies.length > 0) {
        let closest = enemies[0];
        let minDist = 99999;
        for (const e of enemies) {
          const d = Math.hypot(e.x - this.x, e.y - this.y);
          if (d < minDist) {
            minDist = d;
            closest = e;
          }
        }
        // Run away from closest enemy
        const fleeAngle = Math.atan2(this.y - closest.y, this.x - closest.x);
        moveX = Math.cos(fleeAngle);
        moveY = Math.sin(fleeAngle);
        this.angle = fleeAngle;
      }
    } else {
      // Normal AI Decision Making
      // 1. If we only have fists, search for nearest weapon/loot
      if (this.weapon === 'fists') {
        let nearestItem: Item | null = null;
        let minItemDist = 9999;
        for (const it of items) {
          const d = Math.hypot(it.x - this.x, it.y - this.y);
          if (d < minItemDist) {
            minItemDist = d;
            nearestItem = it;
          }
        }
        if (nearestItem) {
          const toItemAngle = Math.atan2(nearestItem.y - this.y, nearestItem.x - this.x);
          moveX = Math.cos(toItemAngle);
          moveY = Math.sin(toItemAngle);
          this.angle = toItemAngle;
        } else {
          // Move toward Cornucopia if aggressive, or away if survivalist
          const toCenterAngle = Math.atan2(arena.centerY - this.y, arena.centerX - this.x);
          const dir = this.aiRole === 'aggressive' ? 1 : -1;
          moveX = Math.cos(toCenterAngle) * dir;
          moveY = Math.sin(toCenterAngle) * dir;
          this.angle = Math.atan2(moveY, moveX);
        }
      } else {
        // We have a weapon!
        // If partner is fighting someone or partner is player, stay near partner
        if (partner && partner.isPlayer) {
          const distToPartner = Math.hypot(partner.x - this.x, partner.y - this.y);
          // Look for enemies attacking partner or near partner
          const enemies = allTributes.filter(t => t.alive && t.id !== this.id && t.id !== this.partnerId);
          let targetEnemy: Tribute | null = null;
          let enemyMinDist = 9999;
          for (const e of enemies) {
            const d = Math.hypot(e.x - this.x, e.y - this.y);
            const dToPartner = Math.hypot(e.x - partner.x, e.y - partner.y);
            if (dToPartner < 350 || d < 250) {
              if (d < enemyMinDist) {
                enemyMinDist = d;
                targetEnemy = e;
              }
            }
          }

          if (targetEnemy) {
            this.engageTarget(dt, targetEnemy, onAttack, (mx, my) => {
              moveX = mx;
              moveY = my;
            });
          } else if (distToPartner > 160) {
            // Regroup near player partner
            const toPartnerAngle = Math.atan2(partner.y - this.y, partner.x - this.x);
            moveX = Math.cos(toPartnerAngle);
            moveY = Math.sin(toPartnerAngle);
            this.angle = toPartnerAngle;
          }
        } else {
          // General target search
          const enemies = allTributes.filter(t => t.alive && t.id !== this.id && t.id !== this.partnerId);
          let closestEnemy: Tribute | null = null;
          let minEnemyDist = 9999;
          for (const e of enemies) {
            const d = Math.hypot(e.x - this.x, e.y - this.y);
            if (d < minEnemyDist) {
              minEnemyDist = d;
              closestEnemy = e;
            }
          }

          if (closestEnemy && minEnemyDist < 600) {
            this.engageTarget(dt, closestEnemy, onAttack, (mx, my) => {
              moveX = mx;
              moveY = my;
            });
          } else {
            // Patrol or seek loot
            const toCenterAngle = Math.atan2(arena.centerY - this.y, arena.centerX - this.x);
            moveX = Math.cos(toCenterAngle + 1.2);
            moveY = Math.sin(toCenterAngle + 1.2);
            this.angle = Math.atan2(moveY, moveX);
          }
        }
      }
    }

    // Apply movement
    const wantSprint = (this.aiFleeTimer > 0 || (moveX !== 0 && this.aiRole === 'aggressive')) && this.stamina > 30;
    this.updateStamina(dt, wantSprint);
    this.applyMovement(moveX, moveY, dt, arena);
  }

  private engageTarget(
    _dt: number,
    target: Tribute,
    onAttack: (tribute: Tribute, targetAngle: number) => void,
    setMove: (mx: number, my: number) => void
  ) {
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = Math.hypot(dx, dy);
    const aimAngle = Math.atan2(dy, dx);
    this.angle = aimAngle;

    const currentWep = WEAPONS[this.weapon];

    if (currentWep.isRanged && this.arrows > 0) {
      // Keep distance around 350px
      if (dist < 260) {
        // Back up
        setMove(-Math.cos(aimAngle), -Math.sin(aimAngle));
      } else if (dist > 450) {
        // Approach
        setMove(Math.cos(aimAngle), Math.sin(aimAngle));
      } else {
        // Strafe
        setMove(-Math.sin(aimAngle), Math.cos(aimAngle));
      }

      // Attack if line of sight
      const now = performance.now();
      if (now - this.lastAttackTime >= currentWep.attackCooldownMs) {
        onAttack(this, aimAngle);
      }
    } else {
      // Melee approach
      if (dist > currentWep.range * 0.8) {
        setMove(Math.cos(aimAngle), Math.sin(aimAngle));
      } else {
        setMove(0, 0);
      }

      // Swing if in range
      if (dist <= currentWep.range + 15) {
        const now = performance.now();
        if (now - this.lastAttackTime >= currentWep.attackCooldownMs) {
          onAttack(this, aimAngle);
        }
      }
    }
  }

  public applyMovement(moveX: number, moveY: number, dt: number, arena: Arena) {
    if (!this.alive) return;

    const mag = Math.hypot(moveX, moveY);
    if (mag > 0) {
      const normX = moveX / mag;
      const normY = moveY / mag;

      let speed = this.baseSpeed;
      if (this.isSprinting) speed *= 1.45;
      if (arena.isInWater(this.x, this.y)) speed *= 0.65;

      const targetVx = normX * speed;
      const targetVy = normY * speed;

      this.vx += (targetVx - this.vx) * Math.min(1, 14 * dt);
      this.vy += (targetVy - this.vy) * Math.min(1, 14 * dt);
    } else {
      this.vx *= Math.max(0, 1 - 16 * dt);
      this.vy *= Math.max(0, 1 - 16 * dt);
    }

    const nextX = this.x + this.vx * dt;
    const nextY = this.y + this.vy * dt;

    // Solid collision
    const col = arena.checkSolidCollision(nextX, nextY, 18);
    this.x = col.adjustX;
    this.y = col.adjustY;

    // Stealth / camouflage
    this.isStealthed = arena.isInsideBush(this.x, this.y);
  }
}
