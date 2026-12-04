export type TributeGender = 'M' | 'F';

export interface DistrictInfo {
  id: number;
  name: string;
  industry: string;
  color: string;
  secondaryColor: string;
  isCareer: boolean;
  bonus: {
    meleeDamageMultiplier: number;
    rangedDamageMultiplier: number;
    speedMultiplier: number;
    maxHealthBonus: number;
    description: string;
  };
  tributes: [
    { name: string; gender: TributeGender; defaultRole: 'aggressive' | 'balanced' | 'survivalist' },
    { name: string; gender: TributeGender; defaultRole: 'aggressive' | 'balanced' | 'survivalist' }
  ];
}

export type WeaponType = 'fists' | 'knife' | 'sword' | 'spear' | 'bow';

export interface WeaponDef {
  type: WeaponType;
  name: string;
  damage: number;
  windupMs: number;
  attackCooldownMs: number;
  range: number;
  isRanged: boolean;
  projectileSpeed?: number;
  ammoCost?: number;
  icon: string;
  color: string;
}

export interface AttackWindup {
  weapon: WeaponType;
  angle: number;
  remainingMs: number;
}

export interface Item {
  id: string;
  x: number;
  y: number;
  type: 'weapon' | 'arrows' | 'bread' | 'medkit';
  weaponType?: WeaponType;
  name: string;
  quantity: number;
  radius: number;
  awaitingClearance?: boolean;
}

export interface PlayerInput {
  moveX: number;
  moveY: number;
  sprint: boolean;
  angle: number;
  attack: boolean;
  useMed: boolean;
  eatBread: boolean;
}

export interface Projectile {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  distanceTraveled: number;
  maxDistance: number;
  radius: number;
  color: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  decay: number;
  life: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  alpha: number;
  life: number;
}

export interface Pedestal {
  index: number;
  districtId: number;
  tributeIndex: number; // 0 or 1
  x: number;
  y: number;
  radius: number;
  hasMine: boolean;
  exploded: boolean;
}

export interface KillfeedEntry {
  id: string;
  text: string;
  killerName?: string;
  victimName: string;
  victimDistrict: number;
  isCannon: boolean;
  timestamp: number;
}
