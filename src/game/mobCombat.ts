import type { VeggieKind } from '../types';

// The range at which a fighter commits is separate from the hit shape. Once
// a warning appears neither the weapon nor the landing spot tracks Potato.
export const MOB = {
  carrot:   { role: 'Axe Viking',       range: 2.45, tell: .59, action: .38, stance: 1.8 },
  parsnip:  { role: 'Cutlass Pirate',   range: 3.1,  tell: .48, action: .55, stance: 2.3 },
  onion:    { role: 'Barrel Acrobat',   range: 4.4,  tell: .52, action: .67, stance: 3.3 },
  sprout:   { role: 'Roller Derby',     range: 4.3,  tell: .46, action: .53, stance: 3.1 },
  broccoli: { role: 'Prizefighter',     range: 2.15, tell: .42, action: .80, stance: 1.4 },
  radish:   { role: 'Speed Racer',      range: 5.4,  tell: .62, action: .46, stance: 4.2 },
  turnip:   { role: 'Deck Pirate',      range: 2.55, tell: .66, action: .50, stance: 1.8 },
  pepper:   { role: 'Cinder Ninja',     range: 6.6,  tell: .50, action: .41, stance: 4.7 },
  eggplant: { role: 'Lance Guard',      range: 3.55, tell: .68, action: .45, stance: 2.7 },
  celery:   { role: 'Boardwalk Archer', range: 9.4,  tell: .82, action: .36, stance: 7.1 },
} as const satisfies Record<VeggieKind, {role: string; range: number; tell: number; action: number; stance: number}>;

export interface Spot { x: number; z: number }
export interface Aim { from: Spot; ux: number; uz: number; distance: number }

export function lockAim(from: Spot, to: Spot, facing: number): Aim {
  const dx = to.x - from.x, dz = to.z - from.z, distance = Math.hypot(dx, dz);
  return { from: { x: from.x, z: from.z }, ux: distance > .001 ? dx / distance : facing,
    uz: distance > .001 ? dz / distance : 0, distance };
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const step = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const ranged = (kind: VeggieKind): kind is 'celery' | 'pepper' => kind === 'celery' || kind === 'pepper';

// Displacement along the locked direction. The pirate cuts on the way in
// then springs back; the racer overshoots; the acrobat lands on the mark.
export function mobTravel(kind: VeggieKind, t: number, distance: number): number {
  switch (kind) {
    case 'onion': return distance * step(t / .85);
    case 'sprout': return (distance + .6) * step(t);
    case 'radish': return (distance + 1.6) * t;
    case 'parsnip': return 1.25 * step(t / .48) - 1.65 * step((t - .48) / .52);
    case 'turnip': return .86 * step(t / .5);
    case 'pepper': return -.95 * step(t);
    case 'eggplant': return .48 * step(t / .55);
    default: return 0;
  }
}

export function hitSegment(p: Spot, a: Spot, b: Spot, radius: number): boolean {
  const dx = b.x - a.x, dz = b.z - a.z, length2 = dx * dx + dz * dz;
  const t = length2 > 0 ? clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / length2) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t) <= radius;
}

export function mobStrike(kind: VeggieKind, aim: Aim, previous: Spot, now: Spot, p: Spot & {y: number},
  before: number, t: number): boolean {
  if (ranged(kind) || p.y > 1.35) return false;
  if (kind === 'onion') return before < .85 && t >= .85 && Math.hypot(p.x - now.x, p.z - now.z) <= 1.55;
  if (kind === 'sprout' || kind === 'radish') return hitSegment(p, previous, now, kind === 'sprout' ? .92 : .74);
  const dx = p.x - now.x, dz = p.z - now.z;
  const forward = dx * aim.ux + dz * aim.uz;
  const across = Math.abs(dx * aim.uz - dz * aim.ux);
  if (forward < -.12) return false;
  switch (kind) {
    case 'carrot': return before <= .52 && t >= .20 && across < .65 + .36 * forward && Math.hypot(dx,dz) < 2.58;
    case 'parsnip': return before <= .55 && t >= .25 && across < .85 && forward < 2.15;
    case 'broccoli': return ((before <= .24 && t >= .12) || (before <= .82 && t >= .68)) && across < .83 && forward < 2.25;
    case 'turnip': return before <= .61 && t >= .27 && across < 1.05 && forward < 2.12;
    case 'eggplant': return before <= .62 && t >= .24 && across < .61 && forward < 3.30;
    default: return false;
  }
}
