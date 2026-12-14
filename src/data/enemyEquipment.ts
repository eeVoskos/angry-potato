import type { VeggieKind } from '../types';
import type { MeatKind } from '../meat/contracts.ts';
import type { VeggieRole } from './veggieRoles.ts';

export type EnemyWeaponId = 'hatchet' | 'cutlass' | 'sling' | 'club' | 'mallet' | 'bow' |
  'star' | 'fan' | 'fork' | 'spoon' | 'cleaver' | 'hook' | 'spatula' | 'pike';

// Scout, shield guard, boss. Bruisers fight with their own mitts. The
// Broccoli boss's painted boxing gloves are his equipment.
const veggieArms: Record<VeggieKind, readonly [EnemyWeaponId, EnemyWeaponId, EnemyWeaponId | null]> = {
  carrot: ['hatchet', 'hatchet', 'hatchet'],
  parsnip: ['sling', 'cutlass', 'cutlass'],
  onion: ['sling', 'club', 'club'],
  sprout: ['sling', 'club', 'mallet'],
  broccoli: ['sling', 'club', null],
  radish: ['mallet', 'mallet', 'mallet'],
  turnip: ['fan', 'cutlass', 'cutlass'],
  pepper: ['star', 'cutlass', 'star'],
  eggplant: ['bow', 'pike', 'pike'],
  celery: ['bow', 'club', 'bow'],
};

export function veggieWeapon(kind: VeggieKind, boss: boolean, role?: VeggieRole): EnemyWeaponId | null {
  if (boss) return veggieArms[kind][2];
  if (role === 'bruiser') return null;
  return veggieArms[kind][role === 'guard' ? 1 : 0];
}

// Shield guards carry a separate striking tool in their open hand. The
// implements double as kitchen or stage props for the smaller fighters.
const kitchenArms: Readonly<Record<string, readonly [EnemyWeaponId, EnemyWeaponId]>> = {
  'poolside-bbq-ambush': ['spoon', 'mallet'],
  'sausage-alley': ['spoon', 'cleaver'],
  'greasy-griddle-diner': ['spatula', 'mallet'],
  'drive-thru-burger-pit': ['sling', 'cleaver'],
  'bubbling-stew-cellar': ['spoon', 'spoon'],
  'smokehouse-express': ['hook', 'mallet'],
  'freezer-loading-dock': ['hook', 'cleaver'],
  'charcoal-volcano-steakhouse': ['sling', 'fork'],
};

const meatArms: Record<MeatKind, EnemyWeaponId | null> = {
  sausage: 'club', burger: 'cleaver', chicken: 'spoon', rasher: 'sling', meatball: 'spoon', chop: 'spoon', stacker: null,
  colonel: 'mallet', baron: 'fork', shortorder: 'spatula', doubledeck: 'mallet',
  ladle: 'spoon', conductor: 'hook', hock: 'hook', steak: 'fork',
};

export function meatWeapon(kind: MeatKind, stage?: string): EnemyWeaponId | null {
  const local = stage && kitchenArms[stage];
  if (local) {
    if (kind === 'burger') return local[1];
    if (kind === 'chicken' || kind === 'rasher' || kind === 'meatball' || kind === 'chop') return local[0];
  }
  return meatArms[kind];
}
