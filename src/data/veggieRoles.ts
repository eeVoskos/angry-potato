import { CARROT_ROLES, type CarrotRole } from './carrotRaid.ts';
import { VEGGIES } from './levels.ts';
import type { VeggieKind } from '../types';

export type VeggieRole = CarrotRole;
type ShotMotion = 'line' | 'lob' | 'roll';
interface ShotProfile {
  prop: string;
  motion: ShotMotion;
  range: number;
  radius: number;
  color: string;
}

export const VEGGIE_SHOTS: Record<VeggieKind, ShotProfile> = {
  carrot: { prop: 'axe', motion: 'line', range: 6.5, radius: .53, color: '#e8cf91' },
  parsnip: { prop: 'peppercorn', motion: 'lob', range: 6.2, radius: 1.05, color: '#665064' },
  onion: { prop: 'peel', motion: 'lob', range: 6.2, radius: 1.55, color: '#d49ac8' },
  sprout: { prop: 'dew', motion: 'roll', range: 7.4, radius: .63, color: '#6dc6b6' },
  broccoli: { prop: 'practice bag', motion: 'lob', range: 6.8, radius: 1.35, color: '#c78356' },
  radish: { prop: 'croquet ball', motion: 'roll', range: 8.2, radius: .62, color: '#cc5a6b' },
  turnip: { prop: 'dust fan', motion: 'line', range: 7.2, radius: .80, color: '#e1c2a0' },
  pepper: { prop: 'star', motion: 'line', range: 8, radius: .53, color: '#e3ad63' },
  eggplant: { prop: 'pennant bolt', motion: 'line', range: 9.1, radius: .5, color: '#be84c9' },
  celery: { prop: 'arrow', motion: 'line', range: 11, radius: .53, color: '#80c49b' },
};

export const VEGGIE_CREWS: Record<VeggieKind, {
  names: Record<VeggieRole, string>;
  shield: 'round' | 'lid' | 'leaf' | 'tower' | 'board';
  color: string;
  bright: string;
  reach: number;
  shove: number;
  leap?: boolean;
}> = {
  carrot:   { names: { thrower: 'Axe Throwers', guard: 'Shield Guards', bruiser: 'Carrot Bruisers' },
    shield: 'tower', color: '#327780', bright: '#f6d390', reach: 2.05, shove: 1.6 },
  parsnip:  { names: { thrower: 'Peppercorn Slingers', guard: 'Cutlass Boarders', bruiser: 'Galley Bruisers' },
    shield: 'lid', color: '#486b84', bright: '#ffc96d', reach: 2.15, shove: 1.5 },
  onion:    { names: { thrower: 'Peel Tossers', guard: 'Barrel-Lid Guards', bruiser: 'Big Onion Acrobats' },
    shield: 'lid', color: '#87654f', bright: '#f6ad7e', reach: 2.9, shove: 1.6, leap: true },
  sprout:   { names: { thrower: 'Dew Sliders', guard: 'Derby Blockers', bruiser: 'Big Sprout Skaters' },
    shield: 'leaf', color: '#2d8088', bright: '#f6e17d', reach: 2.5, shove: 1.8 },
  broccoli: { names: { thrower: 'Acorn Bag Tossers', guard: 'Bark Guards', bruiser: 'Heavyweight Broccolis' },
    shield: 'leaf', color: '#795f58', bright: '#aed28a', reach: 1.85, shove: 1.85 },
  radish:   { names: { thrower: 'Pit Crew', guard: 'Hubcap Guards', bruiser: 'Big Pit Mechanics' },
    shield: 'round', color: '#475d76', bright: '#e4c88b', reach: 2.4, shove: 1.65 },
  turnip:   { names: { thrower: 'Deck Fan Crew', guard: 'Plank-Shield Guards', bruiser: 'Dock Bruisers' },
    shield: 'lid', color: '#955b59', bright: '#f7cf87', reach: 2.25, shove: 1.85 },
  pepper:   { names: { thrower: 'Cinder Ninjas', guard: 'Lacquer Guards', bruiser: 'Pepper Bruisers' },
    shield: 'board', color: '#43405c', bright: '#ffc36b', reach: 1.85, shove: 2.0 },
  eggplant: { names: { thrower: 'Pennant Bowmen', guard: 'Tower Guards', bruiser: 'Big Squires' },
    shield: 'tower', color: '#655283', bright: '#f1c16b', reach: 2.55, shove: 1.8 },
  celery:   { names: { thrower: 'Boardwalk Archers', guard: 'Lifeguard Guards', bruiser: 'Pool Bruisers' },
    shield: 'board', color: '#436979', bright: '#ffa370', reach: 2.1, shove: 2 },
};

export function veggieRoleStats(kind: VeggieKind, role: VeggieRole) {
  if (kind === 'carrot') return CARROT_ROLES[role];
  const base = VEGGIES[kind];
  const crew = VEGGIE_CREWS[kind];
  switch (role) {
    case 'thrower': {
      const range = VEGGIE_SHOTS[kind].range - .45;
      return { hp: base.hp * .87, scale: base.scale, speed: Math.max(3.4, base.speed), damage: base.damage * .79,
        range, stance: range * .61, tell: .68, action: .48 };
    }
    case 'guard':
      return { hp: base.hp * 1.18, scale: base.scale, speed: Math.max(3.5, base.speed), damage: base.damage,
        range: kind === 'eggplant' ? 3.45 : 2.7, stance: 1.58, tell: .61, action: .43 };
    case 'bruiser':
      return { hp: base.hp * 1.92, scale: base.scale * 1.62, speed: Math.max(3.6, base.speed), damage: base.damage * 1.31,
        range: crew.reach + crew.shove * .72, stance: crew.reach * .89, tell: .84, action: crew.leap ? .83 : .64 };
  }
}

const LEG_CREWS: readonly (readonly VeggieRole[])[] = [
  ['thrower'], ['guard', 'thrower', 'guard'], ['bruiser', 'thrower', 'guard', 'thrower', 'guard'],
];

export function veggieWaveRole(leg: number, index: number): VeggieRole {
  const roster = LEG_CREWS[Math.min(2, Math.max(0, leg))];
  return roster[index % roster.length];
}
