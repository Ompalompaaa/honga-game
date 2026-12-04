import type { WeaponDef, WeaponType } from './types.ts';

export const MELEE_HIT_PADDING = 18;
export const MELEE_HALF_ARC = 1.1;
export const PROJECTILE_SPAWN_OFFSET = 20;

export const WEAPONS: Record<WeaponType, WeaponDef> = {
  fists: {
    type: 'fists',
    name: 'Bara händer',
    damage: 8,
    windupMs: 320,
    attackCooldownMs: 900,
    range: 38,
    isRanged: false,
    icon: '👊',
    color: '#d2b48c'
  },
  knife: {
    type: 'knife',
    name: 'Kast- & jaktkniv',
    damage: 15,
    windupMs: 380,
    attackCooldownMs: 950,
    range: 48,
    isRanged: false,
    icon: '🗡️',
    color: '#e0e0e0'
  },
  sword: {
    type: 'sword',
    name: 'Karriärist-svärd',
    damage: 24,
    windupMs: 500,
    attackCooldownMs: 1250,
    range: 70,
    isRanged: false,
    icon: '⚔️',
    color: '#ffd700'
  },
  spear: {
    type: 'spear',
    name: 'Kustfolkets spjut',
    damage: 21,
    windupMs: 510,
    attackCooldownMs: 1300,
    range: 92,
    isRanged: false,
    icon: '🔱',
    color: '#40c4ff'
  },
  bow: {
    type: 'bow',
    name: 'Jaktbåge & pilar',
    damage: 28,
    windupMs: 600,
    attackCooldownMs: 1500,
    range: 800,
    isRanged: true,
    projectileSpeed: 590,
    ammoCost: 1,
    icon: '🏹',
    color: '#8d6e63'
  }
};
