import type { AttackWindup, WeaponDef, WeaponType, Item, DistrictInfo } from './types.ts';
import { getDistrict } from './districts.ts';
import { MELEE_HIT_PADDING, PROJECTILE_SPAWN_OFFSET, WEAPONS } from './weapons.ts';
import type { Arena } from './arena.ts';
import { ARENA_CENTER, REGIONS } from './arena-layout.ts';
import type { Point } from './arena-layout.ts';
import { TRIBUTE_RADIUS } from './arena-navigation.ts';

const OPENING_SECONDS = 8;
const HUNT_SECONDS = 100;
const AIM_LOCK_MS = 160;
const AIM_TURN_SPEED = Math.PI;
const BOW_ENGAGE_RANGE = 370;
const SIGHTING_SECONDS = 4;
const HUNT_CELL_SIZE = 96;
const WEAPON_VALUE: Record<WeaponType, number> = { fists: 0, knife: 1, sword: 2, spear: 2, bow: 3 };

export class Tribute {
  public id: string;
  public name: string;
  public districtId: number;
  public tributeIndex: number;
  public isPlayer: boolean = false;
  public isPeerPlayer: boolean = false;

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
  public nextAttackTime: number = 0;
  public attackWindup: AttackWindup | null = null;
  public lastCombatHitTime: number = -Infinity;
  public swingProgress: number = 0; // 0 to 1 for rendering attack slash
  public isStealthed: boolean = false;

  public districtInfo: DistrictInfo;
  public aiRole: 'aggressive' | 'balanced' | 'survivalist';

  // AI State variables
  private aiFleeTimer: number = 0;
  private attackTarget?: Tribute;
  private lastSighting?: { enemy: Tribute; position: Point; expiresAt: number };
  private huntCell?: Point;
  private huntDestination?: Point;
  private huntSweep = 0;
  private nextHuntUpdate = 0;
  private route: Point[] = [];
  private routeGoal?: Point;
  private nextRouteUpdate = 0;
  private roamAngle: number;
  private roamTimer: number = 0;
  private roamRegion?: (typeof REGIONS)[number];
  private roamWaypoint = 1;

  public get attackWeapon() {
    return WEAPONS[this.weapon === 'bow' && this.arrows === 0 ? 'fists' : this.weapon];
  }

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
    this.angle = Math.atan2(ARENA_CENTER - startY, ARENA_CENTER - startX);
    this.roamAngle = this.angle + Math.PI;
  }

  public takeDamage(amount: number): boolean {
    if (!this.alive) return false;
    const previousHealth = this.health;
    this.health -= amount;
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
      return true; // died
    }
    if (previousHealth >= this.maxHealth * 0.5 && this.health < this.maxHealth * 0.5) {
      this.aiFleeTimer = 4;
    }
    return false;
  }

  public heal(amount: number) {
    if (!this.alive) return;
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  public useMedkit(): boolean {
    if (this.alive && this.medkits > 0 && this.health < this.maxHealth) {
      this.medkits--;
      const bonus = this.districtId === 8 ? 1.3 : 1.0;
      this.heal(45 * bonus);
      return true;
    }
    return false;
  }

  public eatBread(): boolean {
    if (this.alive && this.bread > 0 && (this.health < this.maxHealth || this.stamina < this.maxStamina)) {
      this.bread--;
      this.heal(25);
      this.stamina = Math.min(this.maxStamina, this.stamina + 40);
      return true;
    }
    return false;
  }

  // Update stamina regeneration / sprint
  public updateStamina(dt: number, wantSprint: boolean) {
    if (wantSprint && this.stamina > 5 && !this.attackWindup) {
      this.isSprinting = true;
      this.stamina = Math.max(0, this.stamina - 30 * dt);
    } else {
      this.isSprinting = false;
      this.stamina = Math.min(this.maxStamina, this.stamina + 22 * dt);
    }
  }

  public updateAI(
    dt: number,
    arena: Arena,
    allTributes: Tribute[],
    items: Item[],
    matchTime: number,
    onAttack: (tribute: Tribute, targetAngle: number) => void
  ) {
    if (!this.alive || this.isPlayer || this.isPeerPlayer) return;

    if (matchTime < 0) {
      this.vx = 0;
      this.vy = 0;
      return;
    }

    const ally = allTributes.find(t => t.id === this.partnerId && t.alive && (t.isPlayer || t.isPeerPlayer));
    const aggressive = this.aiRole === 'aggressive';
    const opening = matchTime < OPENING_SECONDS;
    const hunting = matchTime >= HUNT_SECONDS;
    this.aiFleeTimer = Math.max(0, this.aiFleeTimer - dt);

    const missingHealth = this.maxHealth - this.health;
    if (missingHealth >= 45 && this.medkits > 0) this.useMedkit();
    else if (missingHealth >= 25 || (this.stamina < 30 && this.maxStamina - this.stamina >= 40)) this.eatBread();

    if (!this.attackWindup || !this.attackTarget?.alive) this.attackTarget = undefined;
    this.trackAttack(dt, arena);

    let movement: Point | number | undefined;
    let sprint = false;
    let faceMovement = true;
    if (opening && !aggressive && !ally) {
      movement = this.findLoot(items, undefined, 210, arena) ?? this.roam(dt, arena);
      sprint = true;
    } else {
      const awareness = hunting && !ally ? 620 : this.attackWeapon.isRanged ? BOW_ENGAGE_RANGE : aggressive ? 340 : 230;
      const target = this.findEnemy(allTributes, arena, awareness, ally);
      const lastSeen = this.rememberEnemy(target, matchTime);
      const distance = target ? Math.hypot(target.x - this.x, target.y - this.y) : Infinity;
      const allyDistance = ally ? Math.hypot(ally.x - this.x, ally.y - this.y) : 0;
      const nextLoot = this.attackWindup || (opening && ally) ? undefined : this.findLoot(items, ally, opening ? 420 : 290);
      if (ally && allyDistance > 220) {
        movement = ally;
        sprint = true;
      } else if (target && !hunting && this.aiFleeTimer > 0 && this.health < this.maxHealth * 0.5) {
        movement = Math.atan2(this.y - target.y, this.x - target.x);
        sprint = true;
      } else if (nextLoot && !lastSeen && distance > (opening ? 60 : 120)) {
        movement = nextLoot;
      } else if (target) {
        movement = this.engageTarget(target, distance, onAttack);
        sprint = aggressive || hunting;
        faceMovement = false;
      } else if (lastSeen) {
        movement = lastSeen;
        sprint = aggressive || hunting;
      } else if (ally) {
        if (allyDistance > 100) movement = ally;
      } else if (hunting) {
        movement = this.searchForOpponents(allTributes, matchTime) ?? this.explore(dt);
        sprint = true;
      } else {
        movement = this.explore(dt);
      }
    }

    const moveAngle = typeof movement === 'number'
      ? this.steerAroundObstacles(movement, arena)
      : movement && this.navigateTo(movement, arena, matchTime);
    const sprintThreshold = this.isSprinting ? 10 : 40;
    this.updateStamina(dt, moveAngle !== undefined && sprint && this.stamina > sprintThreshold);
    if (moveAngle === undefined) {
      this.applyMovement(0, 0, dt, arena);
    } else {
      if (!this.attackWindup && faceMovement) this.angle = moveAngle;
      this.applyMovement(Math.cos(moveAngle), Math.sin(moveAngle), dt, arena);
    }
  }

  private findEnemy(tributes: Tribute[], arena: Arena, awareness: number, ally?: Tribute) {
    let target: Tribute | undefined;
    let distance = awareness;
    for (const enemy of tributes) {
      if (!enemy.alive || enemy.id === this.id || enemy.id === this.partnerId) continue;
      const range = Math.hypot(enemy.x - this.x, enemy.y - this.y);
      if (range >= awareness || (range >= distance && enemy !== this.attackTarget)) continue;
      if (ally && range > 150 && Math.hypot(enemy.x - ally.x, enemy.y - ally.y) > 180) continue;
      if (!this.canSeeEnemy(enemy, range, arena)) continue;
      if (enemy === this.attackTarget) return enemy;
      target = enemy;
      distance = range;
    }
    return target;
  }

  private canSeeEnemy(enemy: Tribute, range: number, arena: Arena) {
    return (!enemy.isStealthed || range <= 80) && arena.hasLineOfSight(this.x, this.y, enemy.x, enemy.y);
  }

  private rememberEnemy(target: Tribute | undefined, matchTime: number) {
    if (target) {
      if (this.lastSighting?.enemy === target) {
        this.lastSighting.position.x = target.x;
        this.lastSighting.position.y = target.y;
        this.lastSighting.expiresAt = matchTime + SIGHTING_SECONDS;
      } else {
        this.lastSighting = { enemy: target, position: { x: target.x, y: target.y }, expiresAt: matchTime + SIGHTING_SECONDS };
      }
      return;
    }
    const sighting = this.lastSighting;
    if (!sighting) return;
    if (!sighting.enemy.alive || matchTime >= sighting.expiresAt || Math.hypot(this.x - sighting.position.x, this.y - sighting.position.y) < 32) {
      this.lastSighting = undefined;
      return;
    }
    return sighting.position;
  }

  private searchForOpponents(tributes: Tribute[], matchTime: number) {
    if (matchTime < this.nextHuntUpdate) return this.huntDestination;

    let nearest: Tribute | undefined;
    let distance = Infinity;
    for (const enemy of tributes) {
      if (!enemy.alive || enemy.id === this.id || enemy.id === this.partnerId) continue;
      const range = Math.hypot(enemy.x - this.x, enemy.y - this.y);
      if (range >= distance) continue;
      nearest = enemy;
      distance = range;
    }
    if (!nearest) return;
    const cell = {
      x: Math.round(nearest.x / HUNT_CELL_SIZE) * HUNT_CELL_SIZE,
      y: Math.round(nearest.y / HUNT_CELL_SIZE) * HUNT_CELL_SIZE
    };
    const sameCell = this.huntCell?.x === cell.x && this.huntCell.y === cell.y;
    const sweep = sameCell && (this.huntSweep > 0 || Math.hypot(this.x - cell.x, this.y - cell.y) < 140);
    this.huntCell = cell;
    if (sweep) {
      // Check another side of the area when cover still blocks the view.
      const angle = (this.pedestalIndex + this.huntSweep++) * Math.PI / 4;
      this.huntDestination = { x: cell.x + Math.cos(angle) * 112, y: cell.y + Math.sin(angle) * 112 };
    } else {
      this.huntSweep = 0;
      this.huntDestination = cell;
    }
    this.nextHuntUpdate = matchTime + (sweep ? 3.5 : 2) + (this.pedestalIndex % 6) * 0.15;
    return this.huntDestination;
  }

  public canEquipWeapon(item: Item, items: Item[]): boolean {
    const weapon = item.weaponType;
    if (!weapon || weapon === this.weapon || this.attackWindup) return false;
    if (weapon === 'bow' && this.arrows === 0 && !items.some(other =>
      other.type === 'arrows' && !other.awaitingClearance && Math.hypot(other.x - item.x, other.y - item.y) < 75
    )) return false;
    return WEAPON_VALUE[weapon] > WEAPON_VALUE[this.attackWeapon.type];
  }

  private findLoot(items: Item[], ally: Tribute | undefined, searchRadius: number, forest?: Arena) {
    let bestItem: Item | undefined;
    let bestScore = -Infinity;
    const unarmed = this.attackWeapon.type === 'fists';
    const missingHealth = this.maxHealth - this.health;
    for (const item of items) {
      if (item.awaitingClearance) continue;
      const range = Math.hypot(item.x - this.x, item.y - this.y);
      if (range >= searchRadius || (ally && Math.hypot(ally.x - item.x, ally.y - item.y) > 170)) continue;
      if (forest && Math.hypot(forest.centerX - item.x, forest.centerY - item.y) < forest.pedestalCircleRadius) continue;

      let priority: number;
      if (item.type === 'weapon' && this.canEquipWeapon(item, items)) priority = unarmed ? 145 : 45;
      else if (item.type === 'arrows' && this.weapon === 'bow' && this.arrows < 3) priority = unarmed ? 165 : 80;
      else if (item.type === 'medkit' && this.medkits === 0) priority = missingHealth >= 45 ? 130 : 55;
      else if (item.type === 'bread' && this.bread === 0) priority = missingHealth >= 25 ? 95 : 40;
      else continue;

      const score = priority - range;
      if (score > bestScore) {
        bestItem = item;
        bestScore = score;
      }
    }
    return bestItem;
  }

  private roam(dt: number, arena: Arena) {
    const radius = 850 + (this.pedestalIndex % 4) * 110;
    const point = () => ({ x: arena.centerX + Math.cos(this.roamAngle) * radius, y: arena.centerY + Math.sin(this.roamAngle) * radius });
    const destination = point();
    this.roamTimer += dt;
    if (Math.hypot(destination.x - this.x, destination.y - this.y) < 55 || this.roamTimer > 9) {
      this.roamAngle += this.pedestalIndex % 2 === 0 ? 0.8 : -0.8;
      this.roamTimer = 0;
      return point();
    }
    return destination;
  }

  private explore(dt: number) {
    if (!this.roamRegion) {
      const headingX = Math.cos(this.roamAngle);
      const headingY = Math.sin(this.roamAngle);
      const alignment = ({ site }: (typeof REGIONS)[number]) => {
        const dx = site.x - ARENA_CENTER;
        const dy = site.y - ARENA_CENTER;
        return (dx * headingX + dy * headingY) / Math.hypot(dx, dy);
      };
      this.roamRegion = REGIONS.reduce((best, region) => alignment(region) > alignment(best) ? region : best);
      this.roamTimer = 0;
    }

    const { trail, site } = this.roamRegion;
    const patrolPoint = () => ({ x: site.x + Math.cos(this.roamAngle) * 450, y: site.y + Math.sin(this.roamAngle) * 450 });
    let destination = trail[this.roamWaypoint] ?? patrolPoint();
    this.roamTimer += dt;
    if (Math.hypot(destination.x - this.x, destination.y - this.y) < 56 || this.roamTimer > 12) {
      if (this.roamWaypoint < trail.length) this.roamWaypoint++;
      else this.roamAngle += this.pedestalIndex % 2 === 0 ? 1.25 : -1.25;
      this.roamTimer = 0;
      destination = trail[this.roamWaypoint] ?? patrolPoint();
    }
    return destination;
  }

  private engageTarget(target: Tribute, distance: number, onAttack: (tribute: Tribute, targetAngle: number) => void): Point | number | undefined {
    const aimAngle = Math.atan2(target.y - this.y, target.x - this.x);
    const weapon = this.attackWeapon;
    const attackRange = weapon.isRanged ? BOW_ENGAGE_RANGE : weapon.range + MELEE_HIT_PADDING;
    if (!this.attackWindup) this.angle = aimAngle;
    if (distance > attackRange) return target;

    if (!this.attackWindup) {
      onAttack(this, this.predictAttackAngle(target, weapon, weapon.windupMs / 1000));
      if (this.attackWindup) this.attackTarget = target;
    }

    if (weapon.isRanged) {
      if (distance < 150) return aimAngle + Math.PI;
      if (!this.attackWindup) return aimAngle + (this.pedestalIndex % 2 === 0 ? Math.PI / 2 : -Math.PI / 2);
      return;
    }

    if (distance > weapon.range - 10) return target;
  }

  private trackAttack(dt: number, arena: Arena) {
    const attack = this.attackWindup;
    const target = this.attackTarget;
    // The final part of a windup gives opponents a fixed direction to dodge.
    if (!attack || !target || attack.remainingMs <= AIM_LOCK_MS) return;
    if (!this.canSeeEnemy(target, Math.hypot(target.x - this.x, target.y - this.y), arena)) return;

    const aim = this.predictAttackAngle(target, WEAPONS[attack.weapon], attack.remainingMs / 1000);
    const turn = Math.atan2(Math.sin(aim - attack.angle), Math.cos(aim - attack.angle));
    const maxTurn = AIM_TURN_SPEED * dt;
    attack.angle += Math.max(-maxTurn, Math.min(maxTurn, turn));
  }

  private predictAttackAngle(target: Tribute, weapon: WeaponDef, windupSeconds: number) {
    const step = Math.min(windupSeconds, AIM_LOCK_MS / 1000);
    const dx = target.x - this.x - this.vx * step;
    const dy = target.y - this.y - this.vy * step;
    if (!weapon.projectileSpeed) return Math.atan2(dy + target.vy * step, dx + target.vx * step);

    const releaseX = dx + target.vx * windupSeconds;
    const releaseY = dy + target.vy * windupSeconds;
    const firstEstimate = Math.max(0, Math.hypot(releaseX, releaseY) - PROJECTILE_SPAWN_OFFSET) / weapon.projectileSpeed;
    // Re-estimate the flight time from where the target will be when the arrow arrives.
    const flightDistance = Math.hypot(releaseX + target.vx * firstEstimate, releaseY + target.vy * firstEstimate);
    const travel = Math.max(0, flightDistance - PROJECTILE_SPAWN_OFFSET) / weapon.projectileSpeed;
    return Math.atan2(releaseY + target.vy * travel, releaseX + target.vx * travel);
  }

  private navigateTo(goal: Point, arena: Arena, matchTime: number) {
    const dx = goal.x - this.x;
    const dy = goal.y - this.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 8) return;

    const direction = Math.atan2(dy, dx);
    if (arena.hasMovementPath(this, goal, TRIBUTE_RADIUS)) {
      this.route.length = 0;
      return direction;
    }

    const goalMoved = !this.routeGoal || Math.hypot(goal.x - this.routeGoal.x, goal.y - this.routeGoal.y) > 72;
    if (matchTime >= this.nextRouteUpdate && (goalMoved || this.route.length === 0)) {
      this.routeGoal = { x: goal.x, y: goal.y };
      this.route = arena.navigation.findRoute(this, this.routeGoal);
      this.nextRouteUpdate = matchTime + (this.route.length ? 0.25 : 0.65) + (this.pedestalIndex % 6) * 0.045;
    }

    while (this.route.length > 1 && arena.hasMovementPath(this, this.route[1], TRIBUTE_RADIUS + 1)) this.route.shift();
    while (this.route.length && Math.hypot(this.route[0].x - this.x, this.route[0].y - this.y) < 10) this.route.shift();
    const waypoint = this.route[0];
    if (!waypoint) return this.steerAroundObstacles(direction, arena, Math.min(32, distance));

    const waypointDistance = Math.hypot(waypoint.x - this.x, waypoint.y - this.y);
    const waypointAngle = Math.atan2(waypoint.y - this.y, waypoint.x - this.x);
    return this.steerAroundObstacles(waypointAngle, arena, Math.min(32, waypointDistance));
  }

  private steerAroundObstacles(angle: number, arena: Arena, probeDistance = 32) {
    const canMove = (direction: number) => !arena.checkSolidCollision(
      this.x + Math.cos(direction) * probeDistance,
      this.y + Math.sin(direction) * probeDistance,
      TRIBUTE_RADIUS
    ).hit;
    if (canMove(angle)) return angle;
    for (const offset of [Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2]) {
      if (canMove(angle + offset)) return angle + offset;
    }
    return angle;
  }

  public applyMovement(moveX: number, moveY: number, dt: number, arena: Arena) {
    if (!this.alive) return;

    const mag = Math.hypot(moveX, moveY);
    if (mag > 0) {
      const normX = moveX / mag;
      const normY = moveY / mag;

      let speed = this.baseSpeed;
      if (this.attackWindup) speed *= 0.8;
      else if (this.isSprinting) speed *= 1.45;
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
    const col = arena.checkSolidCollision(nextX, nextY, TRIBUTE_RADIUS);
    this.x = col.adjustX;
    this.y = col.adjustY;

    // Stealth / camouflage
    this.isStealthed = arena.isInsideBush(this.x, this.y);
  }
}
