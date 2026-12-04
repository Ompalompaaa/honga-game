import type { WeaponType } from './types.ts';

type GameIcon = WeaponType | 'arrows' | 'bread' | 'medkit' | 'sound' | 'muted';

// Each glyph uses the same 24px drawing grid in the arena and HUD.
const sound = 'M3 9H7L12 5V19L7 15H3Z';
const icons: Record<GameIcon, Path2D> = {
  fists: new Path2D('M7 13V7Q7 5 9 5Q11 5 11 7V11V5Q11 3 13 3Q15 3 15 5V11V6Q15 4 17 4Q19 4 19 6V11Q19 8 21 9V14L17 20H9L4 15Q2 12 5 11Z'),
  knife: new Path2D('M8 13L15 5L21 3L19 9L11 16M6 12L12 18M8 16L4 21L2.5 19L6 15'),
  sword: new Path2D('M8 12L17 3L22 2L21 7L12 16Z M9 15L20 4M6 11L13 18M8 16L4 21L2 19L6 15'),
  spear: new Path2D('M3 21L15 9M14 10L16 5L22 2L19 8Z M7 17L4 14M5 19L2 16'),
  bow: new Path2D('M17 3C19 14 14 19 3 17L17 3Z M5 5L19 19M14 19H19V14'),
  arrows: new Path2D('M4 20L19 5M14 5H19V10M3 13L13 3M9 3H13V7M11 21L21 11M17 11H21V15'),
  bread: new Path2D('M10 5C14 3 20 5 21 8C23 14 16 19 11 20C6 21 2 18 3 14C4 10 7 7 10 5Z M9 8L12 11M13 6L16 9M6 12L9 15'),
  medkit: new Path2D('M8 7V5Q8 4 9 4H15Q16 4 16 5V7 M5 7H19Q21 7 21 9V18Q21 20 19 20H5Q3 20 3 18V9Q3 7 5 7Z M12 10V17M8.5 13.5H15.5'),
  sound: new Path2D(`${sound} M16 9Q19 12 16 15M19 6Q24 12 19 18`),
  muted: new Path2D(`${sound} M16 9L21 15M21 9L16 15`)
};

export function drawGameIcon(ctx: CanvasRenderingContext2D, icon: GameIcon, x: number, y: number, size: number, color: string) {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(icons[icon]);
  ctx.restore();
}

export function paintHudIcon(canvas: HTMLCanvasElement, icon: GameIcon, color: string) {
  if (canvas.dataset.icon === icon) return;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGameIcon(ctx, icon, canvas.width / 2, canvas.height / 2, canvas.width - 4, color);
  canvas.dataset.icon = icon;
}
