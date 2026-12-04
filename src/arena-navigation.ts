import type { Arena } from './arena.ts';
import type { Point } from './arena-layout.ts';

export const TRIBUTE_RADIUS = 18;
const GRID_STEP = 48;
const GRID_CLEARANCE = TRIBUTE_RADIUS + 4;
const SEARCH_LIMIT = 900;
const NEIGHBORS = [-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => ({ x, y }))).filter(({ x, y }) => x || y);

export class ArenaNavigation {
  private readonly size: number;
  private readonly cells = new Map<number, Point | null>();
  private readonly links = new Map<number, { cell: number; cost: number }[]>();

  constructor(private readonly arena: Arena) {
    this.size = Math.floor(arena.radius * 2 / GRID_STEP) + 1;
  }

  public findRoute(from: Point, to: Point): Point[] {
    const start = this.nearestCell(from, true);
    const goal = this.nearestCell(to, true) ?? this.nearestCell(to, false);
    if (start === undefined || goal === undefined) return [];

    const destination = this.pointAt(goal);
    const goalCoordinates = this.coordinates(goal);
    const frontier = new Set([start]);
    let nearestDistance = this.estimate(start, goalCoordinates);
    const scores = new Map([[start, nearestDistance]]);
    const costs = new Map([[start, 0]]);
    const previous = new Map<number, number>();
    let closest = start;
    for (let expanded = 0; frontier.size && expanded < SEARCH_LIMIT; expanded++) {
      let current = start;
      let bestScore = Infinity;
      for (const cell of frontier) {
        const score = scores.get(cell)!;
        if (score < bestScore) {
          current = cell;
          bestScore = score;
        }
      }
      frontier.delete(current);
      const remaining = this.estimate(current, goalCoordinates);
      if (remaining < nearestDistance) {
        closest = current;
        nearestDistance = remaining;
      }
      if (current === goal) break;

      const costSoFar = costs.get(current)!;
      for (const { cell, cost } of this.neighbors(current)) {
        const nextCost = costSoFar + cost;
        if (nextCost >= (costs.get(cell) ?? Infinity) - 1e-6) continue;
        frontier.add(cell);
        costs.set(cell, nextCost);
        scores.set(cell, nextCost + this.estimate(cell, goalCoordinates));
        previous.set(cell, current);
      }
    }

    if (closest === start && closest !== goal) return [];
    const path: Point[] = [];
    if (closest === goal && this.arena.hasMovementPath(destination, to, TRIBUTE_RADIUS)) path.push({ x: to.x, y: to.y });
    for (let cell: number | undefined = closest; cell !== undefined; cell = previous.get(cell)) {
      path.push(this.pointAt(cell));
    }
    return path.reverse();
  }

  private coordinates(cell: number) {
    return { x: cell % this.size, y: Math.floor(cell / this.size) };
  }

  private pointAt(cell: number): Point {
    const { x, y } = this.coordinates(cell);
    return { x: this.arena.centerX - this.arena.radius + x * GRID_STEP, y: this.arena.centerY - this.arena.radius + y * GRID_STEP };
  }

  private estimate(cell: number, goal: Point) {
    const { x, y } = this.coordinates(cell);
    const dx = Math.abs(x - goal.x);
    const dy = Math.abs(y - goal.y);
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  }

  private openPoint(cell: number) {
    if (!this.cells.has(cell)) {
      const point = this.pointAt(cell);
      this.cells.set(cell, this.arena.checkSolidCollision(point.x, point.y, GRID_CLEARANCE).hit ? null : point);
    }
    return this.cells.get(cell);
  }

  private contains(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.size && y < this.size;
  }

  private nearestCell(point: Point, requireConnection: boolean) {
    const x = Math.round((point.x - this.arena.centerX + this.arena.radius) / GRID_STEP);
    const y = Math.round((point.y - this.arena.centerY + this.arena.radius) / GRID_STEP);
    let best: number | undefined;
    let bestDistance = Infinity;
    for (let row = y - 2; row <= y + 2; row++) {
      for (let col = x - 2; col <= x + 2; col++) {
        if (!this.contains(col, row)) continue;
        const cell = row * this.size + col;
        const candidate = this.openPoint(cell);
        if (!candidate) continue;
        const distance = (candidate.x - point.x) ** 2 + (candidate.y - point.y) ** 2;
        if (distance >= bestDistance || (requireConnection && !this.arena.hasMovementPath(point, candidate, TRIBUTE_RADIUS))) continue;
        best = cell;
        bestDistance = distance;
      }
    }
    return best;
  }

  private neighbors(cell: number) {
    const cached = this.links.get(cell);
    if (cached) return cached;

    const from = this.pointAt(cell);
    const { x, y } = this.coordinates(cell);
    const neighbors: { cell: number; cost: number }[] = [];
    for (const offset of NEIGHBORS) {
      const col = x + offset.x;
      const row = y + offset.y;
      if (!this.contains(col, row)) continue;
      const next = row * this.size + col;
      const to = this.openPoint(next);
      if (to && this.arena.hasMovementPath(from, to, GRID_CLEARANCE)) {
        neighbors.push({ cell: next, cost: offset.x && offset.y ? Math.SQRT2 : 1 });
      }
    }
    this.links.set(cell, neighbors);
    return neighbors;
  }
}
