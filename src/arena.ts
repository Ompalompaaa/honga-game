import type { Pedestal, Item } from './types.ts';
import { WEAPONS } from './weapons.ts';
import { ArenaNavigation } from './arena-navigation.ts';
import {
  ARENA_CENTER, ARENA_RADIUS, CLEARING_RADIUS, CROSSINGS, LANDMARK_ROCKS, REGIONS, STRUCTURES, TRAILS, WATERWAYS,
  isOnCrossing, pathContains, seededRandom, segmentDistanceSquared
} from './arena-layout.ts';
import type { Circle, Point } from './arena-layout.ts';

export interface Tree {
  x: number;
  y: number;
  trunkRadius: number;
  canopyRadius: number;
}

type SceneryKind = 'tree' | 'bush' | 'rock';
type LootKind = 'knife' | 'spear' | 'bow' | 'arrows' | 'bread' | 'medkit';

const TAU = Math.PI * 2;
const CELL_SIZE = 256;
const LANDMARK_LOOT: Record<(typeof REGIONS)[number]['id'], LootKind[]> = {
  pines: ['bow', 'arrows', 'bread', 'bread'],
  quarry: ['spear', 'knife', 'medkit', 'bread'],
  camp: ['spear', 'medkit', 'bread', 'bread'],
  meadow: ['knife', 'bread', 'medkit', 'bread'],
  ruins: ['knife', 'bow', 'arrows', 'medkit'],
  lake: ['spear', 'arrows', 'bread', 'medkit']
};

class CircleGrid {
  private readonly cells = new Map<number, Circle[]>();
  private maxRadius = 0;
  private readonly stride = Math.ceil((ARENA_CENTER + ARENA_RADIUS) / CELL_SIZE) + 4;

  add(circle: Circle) {
    const x = Math.floor(circle.x / CELL_SIZE);
    const y = Math.floor(circle.y / CELL_SIZE);
    const key = y * this.stride + x;
    const cell = this.cells.get(key);
    if (cell) cell.push(circle);
    else this.cells.set(key, [circle]);
    this.maxRadius = Math.max(this.maxRadius, circle.radius);
  }

  *near(left: number, top: number, right: number, bottom: number) {
    const padding = this.maxRadius;
    const firstX = Math.floor((left - padding) / CELL_SIZE);
    const lastX = Math.floor((right + padding) / CELL_SIZE);
    const firstY = Math.floor((top - padding) / CELL_SIZE);
    const lastY = Math.floor((bottom + padding) / CELL_SIZE);
    for (let y = firstY; y <= lastY; y++) {
      for (let x = firstX; x <= lastX; x++) {
        const cell = this.cells.get(y * this.stride + x);
        if (cell) yield* cell;
      }
    }
  }

  overlapping(x: number, y: number, radius: number) {
    for (const circle of this.near(x - radius, y - radius, x + radius, y + radius)) {
      if ((circle.x - x) ** 2 + (circle.y - y) ** 2 < (circle.radius + radius) ** 2) return circle;
    }
  }
}

export class Arena {
  public readonly centerX = ARENA_CENTER;
  public readonly centerY = ARENA_CENTER;
  public readonly radius = ARENA_RADIUS;
  public readonly pedestalCircleRadius = 340;
  public readonly cornucopiaRadius = 110;
  public readonly navigation = new ArenaNavigation(this);

  public pedestals: Pedestal[] = [];
  public readonly trees: Tree[] = [];
  public readonly rocks: Circle[] = [...LANDMARK_ROCKS];
  public readonly bushes: Circle[] = [];
  public initialItems: Item[] = [];

  private readonly solids = new CircleGrid();
  private readonly cover = new CircleGrid();

  constructor(seed = Math.floor(Math.random() * 2 ** 32)) {
    this.generatePedestals();
    this.generateTerrain(seed);
    this.generateCornucopiaLoot();
    this.generateForestLoot();
    this.generateLandmarkLoot();
  }

  private generatePedestals() {
    this.pedestals = [];
    const count = 24;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      const x = this.centerX + Math.cos(angle) * this.pedestalCircleRadius;
      const y = this.centerY + Math.sin(angle) * this.pedestalCircleRadius;
      const districtId = Math.floor(i / 2) + 1; // 1 to 12
      const tributeIndex = i % 2; // 0 or 1

      this.pedestals.push({
        index: i,
        districtId,
        tributeIndex,
        x,
        y,
        radius: 24,
        hasMine: true,
        exploded: false
      });
    }
  }

  private generateTerrain(seed: number) {
    // Keep landmark positions fixed and use the match seed for natural cover.
    for (const solid of [...STRUCTURES, ...this.rocks]) this.solids.add(solid);

    const random = seededRandom(seed);
    for (let i = 0; i < 2900; i++) {
      const angle = random() * TAU;
      const distance = Math.sqrt(CLEARING_RADIUS ** 2 + random() * ((this.radius - 75) ** 2 - CLEARING_RADIUS ** 2));
      const x = this.centerX + Math.cos(angle) * distance;
      const y = this.centerY + Math.sin(angle) * distance;

      const density = this.regionAt(x, y)?.density ?? [0.39, 0.24, 0.16];
      const sample = random();
      if (sample > density[0] + density[1] + density[2]) continue;
      const kind: SceneryKind = sample < density[0] ? 'tree' : sample < density[0] + density[1] ? 'bush' : 'rock';
      const radius = kind === 'tree' ? 16 + random() * 8 : kind === 'bush' ? 26 + random() * 21 : 18 + random() * 24;
      if (REGIONS.some(region => (x - region.site.x) ** 2 + (y - region.site.y) ** 2 < 175 ** 2)) continue;
      if (TRAILS.some(trail => pathContains(x, y, trail, 36 + radius))) continue;
      if (WATERWAYS.some(water => pathContains(x, y, water.points, water.radius + radius * 0.7))) continue;
      if (this.solids.overlapping(x, y, radius + 26) || this.cover.overlapping(x, y, radius * 0.6)) continue;

      const circle = { x, y, radius };
      if (kind === 'tree') {
        this.trees.push({ x, y, trunkRadius: radius, canopyRadius: 41 + random() * 26 });
        this.solids.add(circle);
      } else if (kind === 'bush') {
        this.bushes.push(circle);
        this.cover.add(circle);
      } else {
        this.rocks.push(circle);
        this.solids.add(circle);
      }
    }
  }

  public regionAt(x: number, y: number) {
    let bestDistance = 1;
    let result: (typeof REGIONS)[number] | undefined;
    for (const region of REGIONS) {
      const distance = ((x - region.ground.x) / region.width) ** 2 + ((y - region.ground.y) / region.height) ** 2;
      if (distance >= bestDistance) continue;
      bestDistance = distance;
      result = region;
    }
    return result;
  }

  private generateCornucopiaLoot() {
    this.initialItems = [];

    // Swords near center mouth
    const swordAngles = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
    swordAngles.forEach((a, idx) => {
      this.initialItems.push({
        id: `loot-sword-${idx}`,
        x: this.centerX + Math.cos(a) * 130,
        y: this.centerY + Math.sin(a) * 130,
        type: 'weapon',
        weaponType: 'sword',
        name: 'Karriärist-svärd',
        quantity: 1,
        radius: 18
      });
    });

    // Bows & Quivers
    const bowAngles = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4];
    bowAngles.forEach((a, idx) => {
      this.initialItems.push({
        id: `loot-bow-${idx}`,
        x: this.centerX + Math.cos(a) * 115,
        y: this.centerY + Math.sin(a) * 115,
        type: 'weapon',
        weaponType: 'bow',
        name: 'Jaktbåge',
        quantity: 1,
        radius: 18
      });
      // Arrows near each bow
      this.initialItems.push({
        id: `loot-arrows-${idx}`,
        x: this.centerX + Math.cos(a) * 145,
        y: this.centerY + Math.sin(a) * 145,
        type: 'arrows',
        name: 'Koger med pilar',
        quantity: 8,
        radius: 15
      });
    });

    // Spears
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + 0.3;
      this.initialItems.push({
        id: `loot-spear-${i}`,
        x: this.centerX + Math.cos(a) * 170,
        y: this.centerY + Math.sin(a) * 170,
        type: 'weapon',
        weaponType: 'spear',
        name: 'Kustfolkets spjut',
        quantity: 1,
        radius: 18
      });
    }

    // Knives scattered closer to the pedestals
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      this.initialItems.push({
        id: `loot-knife-${i}`,
        x: this.centerX + Math.cos(a) * 210,
        y: this.centerY + Math.sin(a) * 210,
        type: 'weapon',
        weaponType: 'knife',
        name: 'Kastkniv',
        quantity: 1,
        radius: 16
      });
    }

    // Medkits and Bread packages (Survival Packs)
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8 + 0.2;
      const isMed = i % 2 === 0;
      this.initialItems.push({
        id: `loot-pack-${i}`,
        x: this.centerX + Math.cos(a) * 190,
        y: this.centerY + Math.sin(a) * 190,
        type: isMed ? 'medkit' : 'bread',
        name: isMed ? 'Första hjälpen-paket' : 'Distrikt-bröd',
        quantity: isMed ? 40 : 25,
        radius: 16
      });
    }
  }

  private generateForestLoot() {
    for (let sector = 0; sector < 12; sector++) {
      const angle = (sector + 0.25) * Math.PI / 6 - Math.PI / 2;
      const isMedkit = sector % 3 === 0;
      this.placeForestLoot(angle, 680, {
        id: `forest-pack-${sector}`,
        type: isMedkit ? 'medkit' : 'bread',
        name: isMedkit ? 'Första hjälpen-paket' : 'Distrikt-bröd',
        quantity: 1,
        radius: 16
      });
      if (sector % 2 === 0) {
        this.placeForestLoot(angle + 0.14, 850, {
          id: `forest-knife-${sector}`,
          type: 'weapon',
          weaponType: 'knife',
          name: WEAPONS.knife.name,
          quantity: 1,
          radius: 16
        });
      }
    }
  }

  private placeForestLoot(angle: number, startRadius: number, item: Omit<Item, 'x' | 'y'>) {
    for (let radius = startRadius; radius < this.radius - 80; radius += 55) {
      const x = this.centerX + Math.cos(angle) * radius;
      const y = this.centerY + Math.sin(angle) * radius;
      if (!this.canPlaceLoot(x, y)) continue;
      this.initialItems.push({ ...item, x, y });
      return;
    }
  }

  private generateLandmarkLoot() {
    const offsets = [[-75, -22], [50, 10], [-43, 78], [55, -67]];
    for (const region of REGIONS) {
      for (const [index, kind] of LANDMARK_LOOT[region.id].entries()) {
        const [offsetX, offsetY] = offsets[index];
        const item = this.landmarkItem(`landmark-${region.id}-${index}`, kind);
        this.placeLandmarkLoot(region.site.x + offsetX, region.site.y + offsetY, item);
      }
    }
    this.placeLandmarkLoot(this.centerX - 2040, this.centerY - 1340, this.landmarkItem('dock-cache', 'bread'));
    this.placeLandmarkLoot(this.centerX + 2740, this.centerY + 2560, this.landmarkItem('river-cache', 'medkit'));
  }

  private landmarkItem(id: string, kind: LootKind): Omit<Item, 'x' | 'y'> {
    if (kind === 'knife' || kind === 'spear' || kind === 'bow') {
      return { id, type: 'weapon', weaponType: kind, name: WEAPONS[kind].name, quantity: 1, radius: 16 };
    }
    const name = kind === 'arrows' ? 'Koger med pilar' : kind === 'medkit' ? 'Första hjälpen-paket' : 'Distrikt-bröd';
    return { id, type: kind, name, quantity: kind === 'arrows' ? 6 : 1, radius: 16 };
  }

  private placeLandmarkLoot(x: number, y: number, item: Omit<Item, 'x' | 'y'>) {
    // Move around occupied parts of the site until the pickup is reachable.
    for (let i = 0; i < 55; i++) {
      const angle = i * 2.3999632297; // Golden angle
      const radius = Math.sqrt(i) * 24;
      const itemX = x + Math.cos(angle) * radius;
      const itemY = y + Math.sin(angle) * radius;
      if (!this.canPlaceLoot(itemX, itemY)) continue;
      this.initialItems.push({ ...item, x: itemX, y: itemY });
      return;
    }
  }

  private canPlaceLoot(x: number, y: number) {
    return !this.isInWater(x, y) && !this.isInsideBush(x, y) && !this.checkSolidCollision(x, y, 32).hit &&
      !this.initialItems.some(item => (x - item.x) ** 2 + (y - item.y) ** 2 < 36 ** 2);
  }

  public hasLineOfSight(x: number, y: number, targetX: number, targetY: number): boolean {
    if (x === targetX && y === targetY) return true;
    return this.clearSegment({ x, y }, { x: targetX, y: targetY }, 0);
  }

  public hasMovementPath(from: Point, to: Point, radius: number): boolean {
    const limit = (this.radius - radius) ** 2 + 1e-6;
    if ((to.x - this.centerX) ** 2 + (to.y - this.centerY) ** 2 > limit) return false;
    return this.clearSegment(from, to, radius);
  }

  private clearSegment(from: Point, to: Point, padding: number): boolean {
    // Allow paths that start in contact with a solid after collision resolution.
    const tolerance = padding > 0 ? 1e-6 : 0;
    if (segmentDistanceSquared(this.centerX, this.centerY, from, to) < (this.cornucopiaRadius + padding) ** 2 - tolerance) return false;
    const left = Math.min(from.x, to.x) - padding;
    const top = Math.min(from.y, to.y) - padding;
    const right = Math.max(from.x, to.x) + padding;
    const bottom = Math.max(from.y, to.y) + padding;
    for (const solid of this.solids.near(left, top, right, bottom)) {
      if (segmentDistanceSquared(solid.x, solid.y, from, to) < (solid.radius + padding) ** 2 - tolerance) return false;
    }
    return true;
  }

  public checkSolidCollision(x: number, y: number, radius: number): { hit: boolean; adjustX: number; adjustY: number } {
    const dx = x - this.centerX;
    const dy = y - this.centerY;
    const distance = Math.hypot(dx, dy);
    const minDistance = this.cornucopiaRadius + radius;
    const maxDistance = this.radius - radius;
    if (distance < minDistance || distance > maxDistance) {
      const limit = distance < minDistance ? minDistance : maxDistance;
      return {
        hit: true,
        adjustX: this.centerX + (distance ? dx / distance : 1) * limit,
        adjustY: this.centerY + (distance ? dy / distance : 0) * limit
      };
    }

    const solid = this.solids.overlapping(x, y, radius);
    if (!solid) return { hit: false, adjustX: x, adjustY: y };
    const angle = Math.atan2(y - solid.y, x - solid.x);
    return {
      hit: true,
      adjustX: solid.x + Math.cos(angle) * (solid.radius + radius),
      adjustY: solid.y + Math.sin(angle) * (solid.radius + radius)
    };
  }

  public isInsideBush(x: number, y: number): boolean {
    return this.cover.overlapping(x, y, 0) !== undefined;
  }

  public isInWater(x: number, y: number): boolean {
    return WATERWAYS.some(water => pathContains(x, y, water.points, water.radius)) &&
      !CROSSINGS.some(crossing => isOnCrossing(x, y, crossing));
  }
}
