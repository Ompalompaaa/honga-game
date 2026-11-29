import { Pedestal, Item } from './types.ts';

export interface Tree {
  x: number;
  y: number;
  trunkRadius: number;
  canopyRadius: number;
}

export interface Rock {
  x: number;
  y: number;
  radius: number;
}

export interface Bush {
  x: number;
  y: number;
  radius: number;
}

export interface WaterBody {
  x: number;
  y: number;
  radius: number;
}

export class Arena {
  public centerX: number = 2000;
  public centerY: number = 2000;
  public radius: number = 1800; // Forcefield boundary
  public pedestalCircleRadius: number = 340;
  public cornucopiaRadius: number = 110;

  public pedestals: Pedestal[] = [];
  public trees: Tree[] = [];
  public rocks: Rock[] = [];
  public bushes: Bush[] = [];
  public waterBodies: WaterBody[] = [];
  public initialItems: Item[] = [];

  constructor() {
    this.generatePedestals();
    this.generateTerrain();
    this.generateCornucopiaLoot();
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

  private generateTerrain() {
    // Deterministic pseudo-random seed or varied positions
    // Clear zone around Cornucopia (radius 480)
    const clearZoneRadius = 520;

    // Lake on the North-West side
    this.waterBodies = [
      { x: this.centerX - 650, y: this.centerY - 500, radius: 260 },
      { x: this.centerX - 820, y: this.centerY - 420, radius: 200 },
      { x: this.centerX - 520, y: this.centerY - 680, radius: 180 }
    ];

    // Forest of Trees (avoiding Cornucopia center clearing and deep water center)
    const treeCount = 180;
    for (let i = 0; i < treeCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = clearZoneRadius + 50 + Math.random() * (this.radius - clearZoneRadius - 150);
      const x = this.centerX + Math.cos(angle) * dist;
      const y = this.centerY + Math.sin(angle) * dist;

      // Don't place inside lake center
      const inWater = this.waterBodies.some(wb => Math.hypot(x - wb.x, y - wb.y) < wb.radius * 0.7);
      if (!inWater) {
        this.trees.push({
          x,
          y,
          trunkRadius: 16 + Math.random() * 8,
          canopyRadius: 42 + Math.random() * 24
        });
      }
    }

    // Bushes for stealth/hiding (some in forest, some near perimeter)
    const bushCount = 120;
    for (let i = 0; i < bushCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = clearZoneRadius - 80 + Math.random() * (this.radius - clearZoneRadius);
      const x = this.centerX + Math.cos(angle) * dist;
      const y = this.centerY + Math.sin(angle) * dist;
      this.bushes.push({
        x,
        y,
        radius: 32 + Math.random() * 16
      });
    }

    // Boulders/Rocks for cover
    const rockCount = 50;
    for (let i = 0; i < rockCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = clearZoneRadius + 30 + Math.random() * (this.radius - clearZoneRadius - 200);
      const x = this.centerX + Math.cos(angle) * dist;
      const y = this.centerY + Math.sin(angle) * dist;
      this.rocks.push({
        x,
        y,
        radius: 20 + Math.random() * 18
      });
    }
  }

  private generateCornucopiaLoot() {
    this.initialItems = [];
    let idCounter = 1;

    // Swords near center mouth
    const swordAngles = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
    swordAngles.forEach((a, idx) => {
      this.initialItems.push({
        id: `loot-sword-${idx}`,
        x: this.centerX + Math.cos(a) * 90,
        y: this.centerY + Math.sin(a) * 90,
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
        quantity: 12,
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

  // Check collision with trees or rocks
  public checkSolidCollision(x: number, y: number, radius: number): { hit: boolean; adjustX: number; adjustY: number } {
    // 1. Forcefield boundary check
    const distFromCenter = Math.hypot(x - this.centerX, y - this.centerY);
    if (distFromCenter + radius > this.radius) {
      const angle = Math.atan2(y - this.centerY, x - this.centerX);
      const clampedX = this.centerX + Math.cos(angle) * (this.radius - radius);
      const clampedY = this.centerY + Math.sin(angle) * (this.radius - radius);
      return { hit: true, adjustX: clampedX, adjustY: clampedY };
    }

    // 2. Cornucopia central sculpture collision
    const distFromCornucopia = Math.hypot(x - this.centerX, y - this.centerY);
    if (distFromCornucopia < this.cornucopiaRadius + radius) {
      const angle = Math.atan2(y - this.centerY, x - this.centerX);
      const pushX = this.centerX + Math.cos(angle) * (this.cornucopiaRadius + radius);
      const pushY = this.centerY + Math.sin(angle) * (this.cornucopiaRadius + radius);
      return { hit: true, adjustX: pushX, adjustY: pushY };
    }

    // 3. Tree trunks
    for (const tree of this.trees) {
      const d = Math.hypot(x - tree.x, y - tree.y);
      if (d < tree.trunkRadius + radius) {
        const angle = Math.atan2(y - tree.y, x - tree.x);
        const pushX = tree.x + Math.cos(angle) * (tree.trunkRadius + radius);
        const pushY = tree.y + Math.sin(angle) * (tree.trunkRadius + radius);
        return { hit: true, adjustX: pushX, adjustY: pushY };
      }
    }

    // 4. Rocks
    for (const rock of this.rocks) {
      const d = Math.hypot(x - rock.x, y - rock.y);
      if (d < rock.radius + radius) {
        const angle = Math.atan2(y - rock.y, x - rock.x);
        const pushX = rock.x + Math.cos(angle) * (rock.radius + radius);
        const pushY = rock.y + Math.sin(angle) * (rock.radius + radius);
        return { hit: true, adjustX: pushX, adjustY: pushY };
      }
    }

    return { hit: false, adjustX: x, adjustY: y };
  }

  // Check if inside a bush (for camouflage / stealth)
  public isInsideBush(x: number, y: number): boolean {
    return this.bushes.some(b => Math.hypot(x - b.x, y - b.y) < b.radius);
  }

  // Check if in water (slows movement)
  public isInWater(x: number, y: number): boolean {
    return this.waterBodies.some(w => Math.hypot(x - w.x, y - w.y) < w.radius);
  }
}
