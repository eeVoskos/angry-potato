import type { KetchupDrop } from '../game/ketchupDrops.ts';
import type { WeaponId } from '../types.ts';

export type Slot = 1 | 2 | 3 | 4;
export const SEAT_COLORS = ['#48c8eb', '#ff9169', '#ced959', '#c9a1ff'] as const;
export const VIEW_WIDTH = 960;
export const VIEW_HEIGHT = 540;
// Simultaneous bodies for a full stampede, indexed by party size minus one.
export const STAMPEDE_LIMIT = [14, 18, 22, 26] as const;
export const BARON_DOCK_INSET = 82;
// Radii of the ground footprint in the brawl's x / lane coordinates.
export const EXPLOSION_RADIUS_X = 225;
export const EXPLOSION_RADIUS_Z = 140;

export interface Seat {
  slot: Slot;
  label: string;
  connected: boolean;
}

export interface BrawlInput {
  x: number;
  z: number;
  light: boolean;
  heavy: boolean;
  jump: boolean;
  dodge: boolean;
  explosion: boolean;
  interact: boolean; // held
  block: boolean; // held
  pause: boolean;
}

export interface PartyFrame {
  seats: Seat[];
  inputs: Partial<Record<Slot, BrawlInput>>;
  confirm: boolean; // lead player, edge
  back: boolean; // lead player, edge
}

export const REGULAR_NAMES = {
  sausage: 'Sausage', burger: 'Burger', chicken: 'Crispy Chicken Leg', rasher: 'Ribbon Rasher', meatball: 'Peppercorn Meatball',
  chop: 'Little Pork Chop', stacker: 'Double-Stack Bruiser',
} as const;
export const BOSS_NAMES = {
  colonel: 'Colonel Drumstick', baron: 'Baron Bratwurst', shortorder: 'Chef Short Stack',
  doubledeck: 'Double Decker', ladle: 'Lady Ladle', conductor: 'Conductor Kielbasa', hock: 'Slalom Hock', steak: 'Giant Steak',
} as const;
export type MeatRegularKind = keyof typeof REGULAR_NAMES;
export type MeatBossKind = keyof typeof BOSS_NAMES;
export type MeatKind = MeatRegularKind | MeatBossKind;
export function isMeatBoss(kind: unknown): kind is MeatBossKind {
  return typeof kind === 'string' && Object.hasOwn(BOSS_NAMES, kind);
}
export function isMeatRegular(kind: unknown): kind is MeatRegularKind {
  return typeof kind === 'string' && Object.hasOwn(REGULAR_NAMES, kind);
}
// Warning footprints, in the same x / lane units as the actors' feet.
export const CHICKEN_KICK = { fromProgress: .60, reach: 38, lane: 22 } as const;
export const COLONEL_SLAM = { radiusX: 94, radiusZ: 48 } as const;

export interface Encounter {
  id: string;
  landmark: string;
  stop: number; // right edge of the encounter's 960-unit shot
  enemies: [number, number, number, number]; // regular appearances by party size
  roster: MeatRegularKind[];
  followUp?: { enemies: Encounter['enemies']; roster: MeatRegularKind[] }; // Included in the encounter total.
  boss?: MeatBossKind;
}

export interface BrawlLevel {
  id: string;
  area: string;
  name: string;
  intro: string;
  exit: string;
  encounters: Encounter[];
}

export interface HeroView {
  slot: Slot;
  weaponId: WeaponId;
  x: number;
  z: number;
  height: number;
  facing: number;
  hp: number;
  maxHp: number;
  stamina: number; // 0..100
  anger: number; // 0..100
  blastProgress: number; // 1 on detonation, decays to 0
  action: 'idle' | 'move' | 'light' | 'heavy' | 'explosion' | 'dodge' | 'block' | 'down' | 'hurt';
  actionProgress: number; // 0..1
  comboStep: number; // Waterpark: 1..3 during a light swing, 0 when reset
  invulnRemaining: number; // seconds
  walkPhase: number; // radians, advanced on grounded movement
  reviveProgress: number; // 0..1 while being helped
}
export interface MeatView {
  id: number;
  kind: MeatKind;
  alley?: boolean;
  stage?: string;
  x: number;
  z: number;
  facing: number;
  hp: number;
  maxHp: number;
  action: 'entry' | 'move' | 'windup' | 'leap' | 'attack' | 'roll' | 'launched' | 'stunned' | 'hurt' | 'dying' | 'retreat';
  actionProgress: number; // normalized, also during the entire KO timeline
  landingX?: number; // fixed absolute landing coordinates during a chicken/Colonel windup and leap
  landingZ?: number;
  special?: import('./kitchenMoves.ts').MarkedAttack; // Shared locked footprint for the simulation and the ground drawing.
  exposed?: boolean; // Double Decker's grounded half is unarmored during the pop.
  fallDirection?: number; // impact direction during 'dying'; facing stays as drawn at contact
}
export interface FightView {
  phase: 'fight' | 'travel' | 'boss-ko' | 'won' | 'lost';
  cameraLeft: number;
  heroes: HeroView[];
  enemies: MeatView[];
  departures: MeatView[]; // KO performances only; never targets, projectiles or threats
  landmark: string;
  encounterIndex: number;
  remaining: number;
  revives: number;
  bowled: number;
  pickups: KetchupDrop[];
  waitingFor: Slot[];
}
