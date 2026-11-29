import type { VeggieKind } from '../types';

type Family = 'rush' | 'jump' | 'sweep' | 'pound' | 'lob';
interface Technique {
  family: Family;
  tell: number;
  recovery: number;
  radius: number;
  beats: number;
  power: number;
}

// Seconds of warning and vulnerability are part of the move, not the boss's
// movement speed. Every repeat gets a fresh warning before it can deal damage.
export const TECHNIQUES = {
  bull:       { family: 'rush',  tell: 1.15, recovery: 1.65, radius: 1.25, beats: 1, power: 1 },
  ricochet:   { family: 'rush',  tell: .70, recovery: 1.55, radius: 1, beats: 2, power: .75 },
  roll:       { family: 'rush',  tell: .65, recovery: 1.05, radius: 1.35, beats: 1, power: .85 },
  bellyFlop:  { family: 'jump',  tell: .78, recovery: 1.4, radius: 2.6, beats: 1, power: 1 },
  doubleHop:  { family: 'jump',  tell: .60, recovery: 1.45, radius: 1.8, beats: 2, power: .70 },
  stomp:      { family: 'pound', tell: .90, recovery: 1.45, radius: 3.0, beats: 1, power: 1 },
  aftershock: { family: 'pound', tell: .85, recovery: 1.65, radius: 3.35, beats: 2, power: .80 },
  jab:        { family: 'sweep', tell: .54, recovery: .88, radius: 1.55, beats: 1, power: .80 },
  flurry:     { family: 'sweep', tell: .52, recovery: 1.35, radius: 1.35, beats: 2, power: .66 },
  counter:    { family: 'sweep', tell: 1.05, recovery: 1.65, radius: 1.7, beats: 1, power: 1 },
  seedPod:    { family: 'lob',   tell: .66, recovery: 1.15, radius: 1.85, beats: 1, power: .85 },
  volley:     { family: 'lob',   tell: .55, recovery: 1.6, radius: 1.55, beats: 2, power: .72 },
} as const satisfies Record<string, Technique>;

export type BossMove = keyof typeof TECHNIQUES;
interface Repertoire { signature: BossMove; near: BossMove; far: BossMove; enraged: BossMove }

export const REPERTOIRE: Record<VeggieKind, Repertoire> = {
  carrot:   { signature: 'bull',      near: 'jab',       far: 'roll',     enraged: 'stomp' },
  parsnip:  { signature: 'flurry',    near: 'counter',   far: 'seedPod',  enraged: 'bellyFlop' },
  onion:    { signature: 'doubleHop', near: 'stomp',     far: 'bellyFlop',enraged: 'seedPod' },
  sprout:   { signature: 'roll',      near: 'doubleHop', far: 'ricochet', enraged: 'flurry' },
  broccoli: { signature: 'bellyFlop', near: 'stomp',     far: 'bull',     enraged: 'aftershock' },
  radish:   { signature: 'ricochet',  near: 'flurry',    far: 'roll',     enraged: 'doubleHop' },
  turnip:   { signature: 'aftershock',near: 'counter',   far: 'bull',     enraged: 'bellyFlop' },
  pepper:   { signature: 'seedPod',   near: 'stomp',     far: 'volley',   enraged: 'volley' },
  eggplant: { signature: 'counter',   near: 'flurry',    far: 'ricochet', enraged: 'stomp' },
  celery:   { signature: 'volley',    near: 'aftershock',far: 'bellyFlop',enraged: 'bull' },
};

function inRange(move: BossMove, distance: number): boolean {
  const spec = TECHNIQUES[move];
  if (spec.family === 'pound') return distance <= spec.radius;
  if (spec.family === 'sweep') return distance < 4.1;
  return distance < 11;
}

export function chooseBossMove(kind: VeggieKind, previous: BossMove | null, distance: number, enraged: boolean, roll: number): BossMove | null {
  const book = REPERTOIRE[kind];
  if (!previous) return inRange(book.signature, distance) ? book.signature : null;
  const moves = [book.signature, book.signature, book.near, book.far, distance < 4 ? book.near : book.far];
  if (enraged) moves.push(book.enraged);
  const eligible = moves.filter(move => inRange(move, distance));
  const fresh = eligible.filter(move => move !== previous);
  const pool = fresh.length ? fresh : eligible;
  return pool.length ? pool[Math.floor(roll * pool.length)] : null;
}
