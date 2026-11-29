import { DistrictInfo } from './types.ts';

export const DISTRICTS: DistrictInfo[] = [
  {
    id: 1,
    name: 'Distrikt 1',
    industry: 'Lyxartiklar',
    color: '#e5c158',
    secondaryColor: '#f7e7a9',
    isCareer: true,
    bonus: {
      meleeDamageMultiplier: 1.25,
      rangedDamageMultiplier: 1.1,
      speedMultiplier: 1.05,
      maxHealthBonus: 10,
      description: 'Karriärist: Högre skada och självsäker stridskonst.'
    },
    tributes: [
      { name: 'Marvel', gender: 'M', defaultRole: 'aggressive' },
      { name: 'Glimmer', gender: 'F', defaultRole: 'aggressive' }
    ]
  },
  {
    id: 2,
    name: 'Distrikt 2',
    industry: 'Murverk & Vapen',
    color: '#b0bec5',
    secondaryColor: '#cfd8dc',
    isCareer: true,
    bonus: {
      meleeDamageMultiplier: 1.35,
      rangedDamageMultiplier: 1.0,
      speedMultiplier: 1.0,
      maxHealthBonus: 25,
      description: 'Karriärist: Massiv fysik, tål mycket stryk och slår hårdast.'
    },
    tributes: [
      { name: 'Cato', gender: 'M', defaultRole: 'aggressive' },
      { name: 'Clove', gender: 'F', defaultRole: 'aggressive' }
    ]
  },
  {
    id: 3,
    name: 'Distrikt 3',
    industry: 'Teknologi',
    color: '#00e5ff',
    secondaryColor: '#80d8ff',
    isCareer: false,
    bonus: {
      meleeDamageMultiplier: 0.95,
      rangedDamageMultiplier: 1.1,
      speedMultiplier: 1.1,
      maxHealthBonus: 0,
      description: 'Teknisk snillrikhet: Snabbare rörelse och kvick reaktionsförmåga.'
    },
    tributes: [
      { name: 'Noah', gender: 'M', defaultRole: 'survivalist' },
      { name: 'Wiress', gender: 'F', defaultRole: 'survivalist' }
    ]
  },
  {
    id: 4,
    name: 'Distrikt 4',
    industry: 'Fiske & Hav',
    color: '#00b0ff',
    secondaryColor: '#40c4ff',
    isCareer: true,
    bonus: {
      meleeDamageMultiplier: 1.15,
      rangedDamageMultiplier: 1.2,
      speedMultiplier: 1.1,
      maxHealthBonus: 15,
      description: 'Kustfolk: Mästerlig med spjut och rör sig kvickt i alla terränger.'
    },
    tributes: [
      { name: 'Finnick', gender: 'M', defaultRole: 'aggressive' },
      { name: 'Coral', gender: 'F', defaultRole: 'aggressive' }
    ]
  },
  {
    id: 5,
    name: 'Distrikt 5',
    industry: 'Energi',
    color: '#ff9100',
    secondaryColor: '#ffab40',
    isCareer: false,
    bonus: {
      meleeDamageMultiplier: 0.9,
      rangedDamageMultiplier: 1.0,
      speedMultiplier: 1.2,
      maxHealthBonus: 5,
      description: 'Rävlika reflexer: Snabbast i arenan, perfekt för att fly och samla.'
    },
    tributes: [
      { name: 'Jason', gender: 'M', defaultRole: 'survivalist' },
      { name: 'Foxface', gender: 'F', defaultRole: 'survivalist' }
    ]
  },
  {
    id: 6,
    name: 'Distrikt 6',
    industry: 'Transport',
    color: '#7c4dff',
    secondaryColor: '#b388ff',
    isCareer: false,
    bonus: {
      meleeDamageMultiplier: 1.0,
      rangedDamageMultiplier: 1.0,
      speedMultiplier: 1.05,
      maxHealthBonus: 10,
      description: 'Uthållig: Balanserad fysik och god sprintuthållighet.'
    },
    tributes: [
      { name: 'Titus', gender: 'M', defaultRole: 'balanced' },
      { name: 'Megan', gender: 'F', defaultRole: 'balanced' }
    ]
  },
  {
    id: 7,
    name: 'Distrikt 7',
    industry: 'Skogsbruk',
    color: '#43a047',
    secondaryColor: '#81c784',
    isCareer: false,
    bonus: {
      meleeDamageMultiplier: 1.2,
      rangedDamageMultiplier: 0.95,
      speedMultiplier: 1.05,
      maxHealthBonus: 15,
      description: 'Skogshuggare: Vana vid hårda tag, starka med vassa klingor.'
    },
    tributes: [
      { name: 'Blane', gender: 'M', defaultRole: 'balanced' },
      { name: 'Johanna', gender: 'F', defaultRole: 'aggressive' }
    ]
  },
  {
    id: 8,
    name: 'Distrikt 8',
    industry: 'Textil',
    color: '#e91e63',
    secondaryColor: '#f06292',
    isCareer: false,
    bonus: {
      meleeDamageMultiplier: 0.95,
      rangedDamageMultiplier: 1.0,
      speedMultiplier: 1.0,
      maxHealthBonus: 10,
      description: 'Snabbläkare: Får 30% mer hälsa vid intag av medicin.'
    },
    tributes: [
      { name: 'Woof', gender: 'M', defaultRole: 'survivalist' },
      { name: 'Cecelia', gender: 'F', defaultRole: 'survivalist' }
    ]
  },
  {
    id: 9,
    name: 'Distrikt 9',
    industry: 'Spannmål',
    color: '#d4e157',
    secondaryColor: '#e6ee9c',
    isCareer: false,
    bonus: {
      meleeDamageMultiplier: 1.0,
      rangedDamageMultiplier: 1.05,
      speedMultiplier: 1.0,
      maxHealthBonus: 10,
      description: 'Fältarbetare: Uthållig och effektiv på att samla proviant.'
    },
    tributes: [
      { name: 'Daniel', gender: 'M', defaultRole: 'balanced' },
      { name: 'Marian', gender: 'F', defaultRole: 'balanced' }
    ]
  },
  {
    id: 10,
    name: 'Distrikt 10',
    industry: 'Boskap',
    color: '#8d6e63',
    secondaryColor: '#bcaaa4',
    isCareer: false,
    bonus: {
      meleeDamageMultiplier: 1.1,
      rangedDamageMultiplier: 0.95,
      speedMultiplier: 1.0,
      maxHealthBonus: 20,
      description: 'Ranchvana: Tål hårda törnar och har stabil fysik.'
    },
    tributes: [
      { name: 'Tanner', gender: 'M', defaultRole: 'balanced' },
      { name: 'Brandy', gender: 'F', defaultRole: 'balanced' }
    ]
  },
  {
    id: 11,
    name: 'Distrikt 11',
    industry: 'Jordbruk',
    color: '#2e7d32',
    secondaryColor: '#66bb6a',
    isCareer: false,
    bonus: {
      meleeDamageMultiplier: 1.15,
      rangedDamageMultiplier: 1.1,
      speedMultiplier: 1.1,
      maxHealthBonus: 15,
      description: 'Naturkänsla: Utmärkt smygförmåga i buskar och snabba fötter.'
    },
    tributes: [
      { name: 'Thresh', gender: 'M', defaultRole: 'aggressive' },
      { name: 'Rue', gender: 'F', defaultRole: 'survivalist' }
    ]
  },
  {
    id: 12,
    name: 'Distrikt 12',
    industry: 'Kol & Gruvor',
    color: '#ff7043',
    secondaryColor: '#ffab91',
    isCareer: false,
    bonus: {
      meleeDamageMultiplier: 1.05,
      rangedDamageMultiplier: 1.3,
      speedMultiplier: 1.08,
      maxHealthBonus: 10,
      description: 'Överlevare: Expert med pilbåge och kamouflage i naturen.'
    },
    tributes: [
      { name: 'Peeta', gender: 'M', defaultRole: 'balanced' },
      { name: 'Katniss', gender: 'F', defaultRole: 'survivalist' }
    ]
  }
];

export function getDistrict(id: number): DistrictInfo {
  const d = DISTRICTS.find(d => d.id === id);
  if (!d) return DISTRICTS[11]; // default 12
  return d;
}
