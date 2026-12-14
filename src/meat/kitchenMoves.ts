import { isMeatBoss, VIEW_WIDTH } from './contracts.ts';
import type { HeroView, MeatBossKind, MeatKind, MeatView } from './contracts.ts';
import { CREW_MOVES, kitchenCrew, markCrewAttack } from './kitchenCrews.ts';

// Coordinates are the same floor units as the lane artist's warning marks.
// Reach/lane decide when to commit; rx/rz describe the actual contact footprint.
export const MOVES = {
  snap:   { motion:'sweep', reach:115, lane:32, rx:61, rz:29, tell:.55, time:.28, opening:.48 },
  bounce: { motion:'jump',  reach:150, lane:65, rx:41, rz:26, tell:.62, time:.54, opening:.63 },
  flip:   { motion:'sweep', reach:142, lane:44, rx:91, rz:41, tell:.72, time:.32, opening:1.25 },
  stack:  { motion:'jump',  reach:185, lane:68, rx:81, rz:43, tell:.84, time:.66, opening:1.55 },
  cart:   { motion:'dash',  reach:338, lane:42, rx:47, rz:32, tell:.86, time:.82, opening:1.45 },
  broth:  { motion:'lob',   reach:170, lane:90, rx:76, rz:40, tell:.69, time:.76, opening:1.24 },
  stir:   { motion:'stamp', reach:125, lane:70, rx:131,rz:67, tell:.92, time:.38, opening:1.48 },
  rail:   { motion:'dash',  reach:375, lane:42, rx:40, rz:27, tell:.91, time:.65, opening:.85 },
  shunt:  { motion:'dash',  reach:275, lane:58, rx:55, rz:34, tell:.59, time:.72, opening:1.80 },
  slalom: { motion:'skate', reach:290, lane:145, rx:42, rz:25, tell:.78, time:.91, opening:1.12 },
  spin:   { motion:'stamp', reach:114, lane:65, rx:124,rz:70, tell:.77, time:.46, opening:1.65 },
  sear:   { motion:'jump',  reach:252, lane:105, rx:97, rz:52, tell:.93, time:.73, opening:1.45 },
  carve:  { motion:'sweep', reach:166, lane:50, rx:102,rz:46, tell:.72, time:.48, opening:1.30 },
  cinder: { motion:'lob',   reach:171, lane:86, rx:90, rz:46, tell:.67, time:.79, opening:1.32 },
  pea:    { motion:'lob',   reach:258, lane:110, rx:34, rz:23, tell:.55, time:.50, opening:.65 },
  palms:  { motion:'sweep', reach:139, lane:53, rx:81, rz:49, tell:.86, time:.48, opening:.95 },
  fork:   { motion:'sweep', reach:153, lane:53, rx:88, rz:51, tell:.64, time:.42, opening:1.04 },
  corn:   { motion:'lob',   reach:216, lane:107, rx:37, rz:26, tell:.61, time:.48, opening:.54 },
  fries:  { motion:'lob',   reach:239, lane:104, rx:51, rz:26, tell:.58, time:.53, opening:.55 },
  ticket: { motion:'lob',   reach:283, lane:117, rx:40, rz:20, tell:.54, time:.60, opening:.53 },
  peppercorn: { motion:'lob', reach:235, lane:112, rx:45, rz:30, tell:.65, time:.60, opening:.64 },
  frost:  { motion:'lob',   reach:259, lane:113, rx:50, rz:21, tell:.68, time:.55, opening:.61 },
  ember:  { motion:'lob',   reach:259, lane:124, rx:48, rz:33, tell:.67, time:.55, opening:.57 },
  tray:   { motion:'sweep', reach:81, lane:32, rx:49, rz:35, tell:.56, time:.36, opening:.48 },
  wing:   { motion:'sweep', reach:127, lane:53, rx:78, rz:46, tell:.79, time:.43, opening:1.02 },
  tumble: { motion:'jump',  reach:147, lane:62, rx:71, rz:42, tell:.87, time:.65, opening:1.12 },
  baggage:{ motion:'sweep', reach:139, lane:44, rx:84, rz:38, tell:.80, time:.55, opening:.98 },
  brake:  { motion:'skate', reach:155, lane:75, rx:54, rz:32, tell:.84, time:.61, opening:1.07 },
  grill:  { motion:'stamp', reach:91, lane:49, rx:97, rz:52, tell:.84, time:.48, opening:1.12 },
  shuntTurn: { motion:'skate', reach:256, lane:116, rx:57, rz:36, tell:.77, time:.76, opening:1.68 },
  servingCharge: { motion:'dash', reach:375, lane:41, rx:66, rz:39, tell:.83, time:.68, opening:1.75 },
  parade: { motion:'jump', reach:144, lane:78, rx:94, rz:43, tell:.90, time:.42, opening:1.55 },
  barrel: { motion:'dash', reach:212, lane:99, rx:45, rz:30, tell:.80, time:.62, opening:1.85 },
  bank:   { motion:'dash', reach:210, lane:99, rx:43, rz:29, tell:1.00, time:.92, opening:1.85 },
  plates: { motion:'stamp', reach:145, lane:95, rx:25, rz:22, tell:.78, time:1.13, opening:1.45 },
  split:  { motion:'stamp', reach:155, lane:67, rx:72, rz:35, tell:.69, time:1.02, opening:1.20 },
  spoon:  { motion:'sweep', reach:143, lane:71, rx:53, rz:24, tell:.76, time:.80, opening:1.60 },
  steam:  { motion:'stamp', reach:174, lane:82, rx:29, rz:23, tell:.88, time:.48, opening:1.60 },
  cracks: { motion:'skate', reach:190, lane:88, rx:35, rz:21, tell:.78, time:.83, opening:1.64 },
  cross:  { motion:'sweep', reach:149, lane:68, rx:31, rz:20, tell:.85, time:.83, opening:1.65 },
  ...CREW_MOVES,
} as const;
export type KitchenMove = keyof typeof MOVES;
export const KITCHEN_BOSS_MOVE_NAMES: Partial<Record<KitchenMove, string>> = {
  fork: 'Serving-Fork Swipe', flip: 'Spatula Sweep',
  cart: 'Trolley Dash', stack: 'Stack Drop', shuntTurn: 'Three-Point Shunt',
  broth: 'Broth Toss', stir: 'Kettle Stir',
  rail: 'Rail Charge', shunt: 'Short Shunt',
  slalom: 'Slalom', spin: 'Skate Spin',
  sear: 'Sear Stomp', carve: 'Carve', cinder: 'Coal Lob', servingCharge: 'Serving-Pass Charge',
  parade: 'Parade Downbeat', barrel: 'Bumper Run', bank: 'Banked Barrel',
  plates: 'Falling Plate Tower', split: 'Patty Pop', spoon: 'Stuck Spoon',
  steam: 'Switch and Steam', cracks: 'Skate and Crack', cross: 'Cross Carve',
};
export const PARADE_PICKUPS = [.25, .5] as const;
export const STEAM_SWITCH_BEAT = .47;
export const CRACKS_TRACE_END = .72;
export const SPLIT_EXPOSURE = { from: .12, to: .82 } as const;
export const SPOON_SWEEP = { from: .10, to: .84 } as const;
export const BOSS_WARNING_BEATS: Partial<Record<KitchenMove, readonly number[]>> = {
  parade: PARADE_PICKUPS, plates: [.48], spoon: [.46], steam: [STEAM_SWITCH_BEAT], cross: [.53],
};
export function impactBeat(move: KitchenMove) {
  if (move === 'parade') return .54;
  const motion = MOVES[move].motion;
  return motion === 'jump' || motion === 'lob' ? .8 : .55;
}
export interface MarkedAttack {
  readonly move: KitchenMove;
  readonly fromX: number; readonly fromZ: number;
  readonly toX: number; readonly toZ: number;
  readonly turns?: readonly KitchenPoint[];
  readonly plan?: BossPlan;
}
export interface KitchenPoint { readonly x: number; readonly z: number }
export interface KitchenZone {
  readonly from: KitchenPoint; readonly to: KitchenPoint;
  readonly at: number;
}
interface BossPlan {
  readonly zones: readonly KitchenZone[];
  readonly prop?: KitchenPoint;
}
const menus: Partial<Record<MeatKind, readonly KitchenMove[]>> = {
  rasher:['snap'], meatball:['bounce'], shortorder:['flip','stack'], doubledeck:['cart','stack','cart'],
  ladle:['broth','broth','stir'], conductor:['rail','shunt'], hock:['slalom','slalom','spin'], steak:['sear','carve'],
  chop:['pea'], stacker:['palms'],
};
const stageMenus: Record<MeatBossKind, readonly KitchenMove[]> = {
  colonel: ['parade'], baron: ['barrel', 'fork'], shortorder: ['plates', 'flip'],
  doubledeck: ['split', 'shuntTurn'], ladle: ['spoon', 'broth'],
  conductor: ['steam', 'shunt'], hock: ['cracks', 'spin'], steak: ['cross', 'sear'],
};
const lastCourse: readonly KitchenMove[] = ['cross', 'cinder', 'cross', 'servingCharge'];
export function kitchenMove(m: MeatView, turn: number): KitchenMove | undefined {
  const crew = kitchenCrew(m.stage);
  if (m.kind === crew?.light) return crew.throw;
  if (crew && m.kind === 'burger') return crew.guard;
  if (crew && m.kind === 'stacker') return crew.heavy;
  const late = m.hp <= m.maxHp / 2;
  if (m.kind === 'baron' && m.alley && late && turn % 2 === 0) return 'bank';
  const menu = m.kind === 'steak' && late ? lastCourse :
    (m.alley || crew) && isMeatBoss(m.kind) ? stageMenus[m.kind] : menus[m.kind];
  return menu?.[turn % menu.length];
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi,v));

// Fixed to the loading dock's fight shot, both for collision and for the painted bumpers.
export function dockBumpers(left: number) {
  return [{ x: left + 151, z: 52 }, { x: left + 369, z: 131 },
    { x: left + 591, z: 49 }, { x: left + 809, z: 130 }];
}

function markBossPlan(move: KitchenMove, m: MeatView, h: HeroView, minX: number, maxX: number): MarkedAttack | undefined {
  const point = (x: number, z: number): KitchenPoint =>
    Object.freeze({ x: clamp(x, minX, maxX), z: clamp(z, 0, 180) });
  const zone = (at: number, from: KitchenPoint, to = from): KitchenZone => Object.freeze({ at, from, to });
  const from = point(m.x, m.z);
  const target = point(h.x, h.z);
  const dir = m.facing;
  const across = h.z < 90 ? 1 : -1;
  let to = from;
  let turns: KitchenPoint[] | undefined;
  let prop: KitchenPoint | undefined;
  let zones: KitchenZone[];
  switch (move) {
    case 'parade':
      to = target;
      zones = [zone(impactBeat(move), to)];
      break;
    case 'barrel':
    case 'bank': {
      const bumpers = dockBumpers((minX + maxX - VIEW_WIDTH) / 2);
      // Select a bumper near the bait; don't commit to a bumper at the
      // barrel's own feet, even if the target is pressing it at the rail.
      const distance = (p: KitchenPoint) => Math.hypot(p.x - target.x, 1.45 * (p.z - target.z))
        + Math.max(0, 68 - Math.hypot(p.x - m.x, p.z - m.z));
      const bumper = bumpers.sort((a, b) => distance(a) - distance(b))[0];
      const first = point(bumper.x, bumper.z);
      to = first;
      if (move === 'bank') {
        const incoming = Math.sign(first.x - m.x) || dir;
        const rebound = clamp((first.x - target.x) * incoming + 45, 60, 99);
        to = point(first.x - incoming * rebound, first.z + (first.z < 90 ? 55 : -55));
        turns = [first];
      }
      prop = first;
      zones = turns ? [zone(.5, from, first), zone(1, first, to)] : [zone(1, from, to)];
      break;
    }
    case 'plates': {
      // Start in the baited lane, then topple toward the other two.
      const lanes = h.z < 90 ? [34, 90, 146] : [146, 90, 34];
      const x = clamp(h.x, minX, maxX);
      to = point(x - dir * 50, lanes[1]);
      prop = point(x + dir * 42, lanes[0]);
      zones = lanes.map((z, i) => zone(.24 + .30 * i, point(x - 68, z), point(x + 68, z)));
      break;
    }
    case 'split':
      // Body stays on its wheels; only the top half lands on this mark.
      prop = target;
      zones = [zone(SPLIT_EXPOSURE.to, prop)];
      break;
    case 'spoon': {
      const start = point(h.x, clamp(h.z, 41, 139) - across * 42);
      prop = point(h.x + dir * 32, clamp(h.z, 41, 139) + across * 42);
      to = point(prop.x - dir * 52, prop.z - across * 12);
      zones = [zone(SPOON_SWEEP.to, start, prop)];
      break;
    }
    case 'steam': {
      const lane = h.z < 62 ? 34 : h.z < 118 ? 90 : 146;
      const dry = lane === 34 ? 64 : lane === 146 ? 116 : m.z < 90 ? 58 : 122;
      prop = point(h.x - dir * 70, dry);
      to = prop;
      zones = [zone(.64, point(h.x - 108, lane), point(h.x + 108, lane))];
      break;
    }
    case 'cracks': {
      const bendZ = clamp(h.z, 30, 150) + across * 30;
      const bend = point((m.x + h.x) / 2, bendZ);
      const pass = point(h.x, h.z);
      to = point(h.x + dir * 51, h.z - across * 32);
      turns = [bend, pass];
      zones = [zone(.86, from, bend), zone(.86, bend, pass), zone(.86, pass, to)];
      break;
    }
    case 'cross': {
      const x = clamp(h.x, minX, maxX);
      const z = clamp(h.z, 47, 133);
      const a = point(x - dir * 88, z - 44), b = point(x + dir * 88, z + 44);
      const c = point(x - dir * 88, z + 44), d = point(x + dir * 88, z - 44);
      prop = d;
      to = point(d.x - dir * 51, d.z + 12);
      zones = [zone(.38, a, b), zone(.79, c, d)];
      break;
    }
    default: return undefined;
  }
  return Object.freeze({ move, fromX: m.x, fromZ: m.z, toX: to.x, toZ: to.z,
    turns: turns && Object.freeze(turns), plan: Object.freeze({ zones: Object.freeze(zones), prop }) });
}

export function markKitchenAttack(move: KitchenMove, m: MeatView, h: HeroView, minX: number, maxX: number): MarkedAttack {
  const plan = markBossPlan(move, m, h, minX, maxX) ?? markCrewAttack(move, m, h, minX, maxX);
  if (plan) return plan;
  const {motion, reach, rx} = MOVES[move];
  let x = h.x, z = h.z;
  if (motion === 'dash') {
    x = m.stage && (move === 'shunt' || move === 'servingCharge') ? h.x + m.facing * 62 :
      m.x + m.facing * (reach + (move === 'shunt' ? 5 : 65));
    z = m.z;
  } else if (motion === 'skate') {
    x += m.facing * 70; z += Math.sign(h.z - m.z) * 28;
    if (move === 'shuntTurn') z = h.z - Math.sign(h.z - m.z || m.facing) * 34;
  } else if (motion === 'sweep') {
    x = m.x + m.facing * (rx - 9); z = m.z;
  } else if (motion === 'stamp') {
    x = m.x; z = m.z;
  }
  const movingBody = motion === 'dash' || motion === 'skate' || motion === 'jump';
  const point = (px: number, pz: number) => Object.freeze({ x: clamp(px, minX, maxX), z: clamp(pz, 0, 180) });
  let turns: MarkedAttack['turns'];
  if (move === 'shuntTurn') {
    const turn = Math.sign(h.z - m.z || m.facing);
    turns = Object.freeze([
      point(m.x + m.facing * 96, m.z),
      point(m.x + m.facing * 61, m.z + turn * 56),
    ]);
  } else if (move === 'slalom' && m.stage) {
    const turn = Math.sign(h.z - m.z || m.facing);
    turns = Object.freeze([
      point(m.x + (h.x - m.x) * .48, h.z + turn * 40),
      point(h.x, h.z),
    ]);
  }
  // Snapshots share this immutable mark, so its canvas is painted just once.
  return Object.freeze({ move, fromX: m.x, fromZ: m.z, toX: movingBody ? clamp(x,minX,maxX) : x, toZ: clamp(z,0,180), turns });
}

export function kitchenRoute(mark: MarkedAttack) {
  return [{ x: mark.fromX, z: mark.fromZ }, ...(mark.turns ?? []), { x: mark.toX, z: mark.toZ }];
}

export function routePosition(mark: MarkedAttack, progress: number) {
  const route = kitchenRoute(mark);
  const leg = (route.length - 1) * clamp(progress, 0, 1);
  const index = Math.min(route.length - 2, Math.floor(leg));
  const a = route[index], b = route[index + 1];
  return { ...betweenKitchenPoints(a, b, leg - index), index, direction: Math.sign(b.x - a.x) };
}

export function betweenKitchenPoints(a: KitchenPoint, b: KitchenPoint, t: number): KitchenPoint {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

/** Closest point on a swept ellipse, so fast rail or skate passes never skip a seat. */
export function kitchenContact(h: KitchenPoint, x0: number, z0: number, x1: number, z1: number, move: KitchenMove) {
  const {rx,rz} = MOVES[move];
  const dx = (x1-x0)/rx, dz = (z1-z0)/rz, hx = (h.x-x0)/rx, hz = (h.z-z0)/rz;
  const length2 = dx*dx + dz*dz;
  const t = length2 ? clamp((hx*dx + hz*dz)/length2, 0, 1) : 0;
  return Math.hypot(hx-t*dx, hz-t*dz) <= 1;
}
