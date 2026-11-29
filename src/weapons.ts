import { WeaponDef, WeaponType } from './types.ts';

export const WEAPONS: Record<WeaponType, WeaponDef> = {
  fists: {
    type: 'fists',
    name: 'Bara händer',
    damage: 12,
    attackCooldownMs: 400,
    range: 38,
    isRanged: false,
    icon: '👊',
    color: '#d2b48c'
  },
  knife: {
    type: 'knife',
    name: 'Kast- & jaktkniv',
    damage: 24,
    attackCooldownMs: 320,
    range: 48,
    isRanged: false,
    icon: '🗡️',
    color: '#e0e0e0'
  },
  sword: {
    type: 'sword',
    name: 'Karriärist-svärd',
    damage: 40,
    attackCooldownMs: 520,
    range: 70,
    isRanged: false,
    icon: '⚔️',
    color: '#ffd700'
  },
  spear: {
    type: 'spear',
    name: 'Kustfolkets spjut',
    damage: 34,
    attackCooldownMs: 580,
    range: 92,
    isRanged: false,
    icon: '🔱',
    color: '#40c4ff'
  },
  bow: {
    type: 'bow',
    name: 'Jaktbåge & pilar',
    damage: 48,
    attackCooldownMs: 750,
    range: 800,
    isRanged: true,
    projectileSpeed: 820,
    ammoCost: 1,
    icon: '🏹',
    color: '#8d6e63'
  }
};
