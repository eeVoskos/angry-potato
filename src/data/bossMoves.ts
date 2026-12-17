import type { VeggieKind } from '../types';

type Family = 'rush' | 'jump' | 'sweep' | 'pound' | 'lob' | 'zone';
interface Technique {
  family: Family;
  tell: number;
  recovery: number;
  radius: number;
  beats: number;
  power: number;
  reach?: number;
  pace?: number;
  height?: number;
  spin?: number;
  shield?: boolean;
  skid?: boolean;
}

// Seconds of warning and vulnerability are part of the move, not the boss's
// movement speed. Every repeat gets a fresh warning before it can deal damage.
const moves = {
  raidAxe:    { family: 'lob',   tell: .82, recovery: 1.55, radius: 2.2, beats: 1, power: 1 },
  jab:        { family: 'sweep', tell: .54, recovery: .88, radius: 1.55, beats: 1, power: .80 },
  raidCleave: { family: 'sweep', tell: .70, recovery: 1.24, radius: 1.75, beats: 2, power: .78, reach: 4.4 },
  bull:       { family: 'rush',  tell: 1.15, recovery: 1.65, radius: 1.25, beats: 1, power: 1, pace: 18 },
  boarding:   { family: 'sweep', tell: .55, recovery: 1.24, radius: 1.28, beats: 2, power: .66 },
  lidCounter: { family: 'sweep', tell: .98, recovery: 1.58, radius: 1.7, beats: 1, power: 1, shield: true },
  rigging:    { family: 'jump',  tell: .84, recovery: 1.47, radius: 2.30, beats: 1, power: 1, height: 5.1 },
  barrel:     { family: 'jump',  tell: .76, recovery: 1.12, radius: 2.24, beats: 1, power: .95, height: 3.6 },
  tears:      { family: 'zone',  tell: .68, recovery: 1.31, radius: 2.30, beats: 2, power: .65 },
  slip:       { family: 'rush',  tell: .73, recovery: 1.97, radius: 1.3, beats: 1, power: .85, pace: 12, reach: 9, skid: true },
  banked:     { family: 'rush',  tell: .66, recovery: 1.12, radius: 1.35, beats: 1, power: .85, spin: 2 },
  bellflower: { family: 'jump',  tell: .64, recovery: 1.38, radius: 2.25, beats: 1, power: .85, height: 3.1 },
  overroll:   { family: 'rush',  tell: .73, recovery: 1.93, radius: 1.45, beats: 1, power: 1.1, reach: 15, pace: 19, spin: 3, skid: true },
  oneTwo:     { family: 'sweep', tell: .55, recovery: 1.18, radius: 1.35, beats: 2, power: .68, pace: 13 },
  haymaker:   { family: 'sweep', tell: .95, recovery: 1.55, radius: 2.10, beats: 1, power: 1.15, reach: 2.6, pace: 7 },
  rebound:    { family: 'rush',  tell: .71, recovery: 1.54, radius: 1.35, beats: 2, power: .76, pace: 15 },
  starting:   { family: 'rush',  tell: .73, recovery: 1.25, radius: 1.12, beats: 1, power: .95, pace: 19 },
  hairpin:    { family: 'rush',  tell: .62, recovery: 1.58, radius: 1.25, beats: 2, power: .69, pace: 17, reach: 11, skid: true },
  lastLap:    { family: 'rush',  tell: .58, recovery: 1.82, radius: 1.25, beats: 2, power: .77, reach: 15, pace: 22 },
  captainCut: { family: 'sweep', tell: .68, recovery: 1.45, radius: 1.48, beats: 1, power: 1, reach: 4.2 },
  deckLunge:  { family: 'rush',  tell: .88, recovery: 1.53, radius: 1.35, beats: 1, power: 1, reach: 9.5, pace: 13 },
  captainParry: { family: 'sweep', tell: .72, recovery: 1.78, radius: 1.36, beats: 2, power: .72, reach: 3.7 },
  cinderCross:{ family: 'lob',   tell: .65, recovery: 1.3, radius: 1.65, beats: 2, power: .72 },
  smokeDash:  { family: 'rush',  tell: .65, recovery: 1.38, radius: 1.12, beats: 1, power: .93, pace: 19 },
  vents:      { family: 'zone',  tell: .68, recovery: 1.73, radius: 2.45, beats: 3, power: .68 },
  counter:    { family: 'sweep', tell: 1.05, recovery: 1.57, radius: 1.72, beats: 1, power: 1, shield: true },
  thrust:     { family: 'sweep', tell: .70, recovery: 1.25, radius: .92, beats: 1, power: 1, reach: 5.7, pace: 15 },
  gateCrash:  { family: 'rush',  tell: .95, recovery: 1.84, radius: 1.70, beats: 1, power: 1.05, reach: 13, pace: 12 },
  volley:     { family: 'lob',   tell: .58, recovery: 1.38, radius: 1.46, beats: 2, power: .74 },
  slideDive:  { family: 'jump',  tell: .79, recovery: 1.48, radius: 2.55, beats: 1, power: 1, height: 3.8 },
  waveRun:    { family: 'rush',  tell: .76, recovery: 1.65, radius: 1.68, beats: 1, power: .96, pace: 15 },
} as const satisfies Record<string, Technique>;

export type BossMove = keyof typeof moves;
export const TECHNIQUES: Record<BossMove, Technique> = moves;
export const BOSS_MOVE_NAMES: Record<BossMove, string> = {
  raidAxe: 'Stuck Axe', jab: 'Viking Axe Chop', raidCleave: 'Double Cleave', bull: 'Axe Rush',
  boarding: 'Boarding Flurry', lidCounter: 'Lid Counter', rigging: 'Rigging Swing',
  barrel: 'Barrel Vault', tears: 'Tear Puffs', slip: 'Slipped Landing',
  banked: 'Banked Roll', bellflower: 'Bellflower Hop', overroll: 'Overroll',
  oneTwo: 'One–Two', haymaker: 'Haymaker', rebound: 'Rope Rebound',
  starting: 'Starting Dash', hairpin: 'Hairpin Skid', lastLap: 'Last Lap',
  captainCut: 'Cutlass Sweep', deckLunge: 'Boarding Lunge', captainParry: 'Captain’s Riposte',
  cinderCross: 'Cinder Cross', smokeDash: 'Smoke Dash', vents: 'Caldera Vents',
  counter: 'Royal Counter', thrust: 'Pennant Thrust', gateCrash: 'Gate Crash',
  volley: 'Boardwalk Volley', slideDive: 'Slide Dive', waveRun: 'Wave-Pool Run',
};
interface Repertoire { signature: BossMove; near: BossMove; far: BossMove; enraged: BossMove }

export const REPERTOIRE: Record<VeggieKind, Repertoire> = {
  carrot:   { signature: 'raidAxe',    near: 'jab',       far: 'raidAxe',   enraged: 'raidCleave' },
  parsnip:  { signature: 'boarding',  near: 'lidCounter',far: 'rigging',   enraged: 'rigging' },
  onion:    { signature: 'barrel',    near: 'slip',      far: 'tears',     enraged: 'slip' },
  sprout:   { signature: 'banked',    near: 'bellflower',far: 'bellflower',enraged: 'overroll' },
  broccoli: { signature: 'oneTwo',    near: 'haymaker',  far: 'rebound',   enraged: 'rebound' },
  radish:   { signature: 'starting',  near: 'hairpin',   far: 'hairpin',   enraged: 'lastLap' },
  turnip:   { signature: 'captainCut', near: 'captainParry', far: 'deckLunge', enraged: 'captainParry' },
  pepper:   { signature: 'cinderCross',near:'smokeDash',  far: 'smokeDash', enraged: 'vents' },
  eggplant: { signature: 'counter',   near: 'thrust',    far: 'gateCrash', enraged: 'gateCrash' },
  celery:   { signature: 'volley',    near: 'slideDive', far: 'waveRun',   enraged: 'waveRun' },
};

export function bossMoveInRange(move: BossMove, distance: number): boolean {
  const spec = TECHNIQUES[move];
  if (spec.family === 'pound') return distance <= spec.radius;
  if (spec.family === 'sweep') return distance < (move === 'thrust' ? 6.4 : 4.1);
  return distance < 11;
}

export function chooseBossMove(kind: VeggieKind, previous: BossMove | null, distance: number, enraged: boolean, roll: number): BossMove | null {
  const book = REPERTOIRE[kind];
  if (!previous) return bossMoveInRange(book.signature, distance) ? book.signature : null;
  const moves = [book.signature, book.signature, book.near, book.far, distance < 4 ? book.near : book.far];
  if (enraged) moves.push(book.enraged);
  const eligible = moves.filter(move => bossMoveInRange(move, distance));
  const fresh = eligible.filter(move => move !== previous);
  const pool = fresh.length ? fresh : eligible;
  return pool.length ? pool[Math.floor(roll * pool.length)] : null;
}
