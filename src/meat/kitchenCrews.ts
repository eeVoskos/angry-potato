import type { HeroView, MeatRegularKind, MeatView } from './contracts.ts';
import type { KitchenMove, KitchenPoint, KitchenZone, MarkedAttack } from './kitchenMoves.ts';
import type { RescueStage } from './rescueRoute.ts';

type KitchenStage = RescueStage | 'poolside-bbq-ambush' | 'sausage-alley';

// Shorter, narrower rehearsals of the local boss patterns. Keep their damage
// and threat slots on the ordinary Meat actor, alongside the older attacks.
export const CREW_MOVES = {
  wingSlam: { motion: 'jump', reach: 143, lane: 59, rx: 71, rz: 36, tell: .78, time: .52, opening: .90 },
  fryVolley: { motion: 'lob', reach: 240, lane: 104, rx: 24, rz: 21, tell: .65, time: 1.03, opening: .70 },
  queueJack: { motion: 'stamp', reach: 81, lane: 35, rx: 84, rz: 39, tell: .63, time: .50, opening: .70 },
  driveDrop: { motion: 'jump', reach: 151, lane: 58, rx: 65, rz: 39, tell: .81, time: .58, opening: .95 },
  pepperGap: { motion: 'sweep', reach: 215, lane: 112, rx: 39, rz: 19, tell: .72, time: .76, opening: .76 },
  signalRun: { motion: 'dash', reach: 218, lane: 27, rx: 33, rz: 22, tell: .74, time: .52, opening: .65 },
  skateTrace: { motion: 'skate', reach: 155, lane: 75, rx: 31, rz: 17, tell: .80, time: .89, opening: .93 },
  grillCuts: { motion: 'sweep', reach: 109, lane: 38, rx: 27, rz: 17, tell: .69, time: .82, opening: 1.00 },
} as const;

export const PEPPER_SWEEP = { from: .12, to: .85 } as const;
export const SKATE_TRACE_END = .58;

export function markCrewAttack(move: KitchenMove, m: MeatView, h: HeroView, minX: number, maxX: number): MarkedAttack | undefined {
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const point = (x: number, z: number): KitchenPoint => Object.freeze({ x: clamp(x, minX, maxX), z: clamp(z, 0, 180) });
  const zone = (at: number, from: KitchenPoint, to: KitchenPoint): KitchenZone => Object.freeze({ at, from, to });
  const direction = m.facing;
  const across = h.z < 90 ? 1 : -1;
  let to = point(m.x, m.z);
  let turns: MarkedAttack['turns'];
  let zones: KitchenZone[];

  switch (move) {
    case 'fryVolley': {
      const depth = clamp(h.z, 24, 156);
      const nextDepth = depth + across * 53;
      const lane = (at: number, z: number) => zone(at, point(h.x - 41, z), point(h.x + 41, z));
      zones = [lane(.36, depth), lane(.85, nextDepth)];
      break;
    }
    case 'pepperGap': {
      const depth = clamp(h.z, 36, 144);
      const start = point(h.x - direction * 23, depth - across * 34);
      const end = point(h.x + direction * 31, depth + across * 37);
      zones = [zone(PEPPER_SWEEP.to, start, end)];
      break;
    }
    case 'skateTrace': {
      const start = point(m.x, m.z);
      const bend = point(h.x - direction * 18, clamp(h.z, 28, 152));
      to = point(h.x + direction * 43, bend.z + across * 32);
      turns = Object.freeze([bend]);
      zones = [zone(.87, start, bend), zone(.87, bend, to)];
      break;
    }
    case 'grillCuts': {
      const z = clamp(m.z, 30, 150);
      const tip = m.x + direction * 87;
      zones = [
        zone(.37, point(m.x + direction * 13, z - 27), point(tip, z + 31)),
        zone(.81, point(m.x + direction * 13, z + 27), point(tip, z - 31)),
      ];
      break;
    }
    default:
      return undefined;
  }

  return Object.freeze({
    move, fromX: m.x, fromZ: m.z, toX: to.x, toZ: to.z, turns,
    plan: Object.freeze({ zones: Object.freeze(zones) }),
  });
}

export interface KitchenCrew {
  light: MeatRegularKind;
  names: readonly [string, string, string];
  throw: KitchenMove;
  guard?: KitchenMove;
  heavy: KitchenMove;
  lightCostume: 'cadet' | 'spoon' | 'fryer' | 'runner' | 'lobber' | 'slinger' | 'frost' | 'ember';
  heavyCostume: 'wing' | 'stack' | 'griddle' | 'drive' | 'tumbler' | 'baggage' | 'skater' | 'grill';
  cloth: string;
  shield: string;
  trim: string;
  armor: 'tray' | 'pickle' | 'sheet' | 'bumper' | 'lid' | 'boiler' | 'pane' | 'iron';
}

const CREWS: Record<KitchenStage, KitchenCrew> = {
  'poolside-bbq-ambush': {
    light: 'chicken', names: ['Drumstick Cadets', 'Picnic-Tray Guards', 'Big Wing Bruisers'],
    throw: 'corn', guard: 'tray', heavy: 'wingSlam', lightCostume: 'cadet', heavyCostume: 'wing',
    cloth: '#b95d4d', shield: '#789f99', trim: '#ffe29d', armor: 'tray',
  },
  'sausage-alley': {
    light: 'chop', names: ['Little Pork Chop', 'Burger', 'Double-Stack Bruiser'],
    throw: 'pea', heavy: 'palms', lightCostume: 'spoon', heavyCostume: 'stack',
    cloth: '#a94450', shield: '#527847', trim: '#f5d995', armor: 'pickle',
  },
  'greasy-griddle-diner': {
    light: 'rasher', names: ['Ribbon Rasher Fry-Flingers', 'Tray Cook Guards', 'Double-Stack Bruisers'],
    throw: 'fryVolley', guard: 'tray', heavy: 'palms', lightCostume: 'fryer', heavyCostume: 'griddle',
    cloth: '#4b8985', shield: '#93afb2', trim: '#ffe8c4', armor: 'sheet',
  },
  'drive-thru-burger-pit': {
    light: 'rasher', names: ['Order Runners', 'Queue Guards', 'Double-Stack Bruisers'],
    throw: 'ticket', guard: 'queueJack', heavy: 'driveDrop', lightCostume: 'runner', heavyCostume: 'drive',
    cloth: '#b44d55', shield: '#6f8b91', trim: '#ffd16c', armor: 'bumper',
  },
  'bubbling-stew-cellar': {
    light: 'meatball', names: ['Peppercorn Lobbers', 'Stockpot Guards', 'Big Meatball Tumblers'],
    throw: 'pepperGap', guard: 'tray', heavy: 'tumble', lightCostume: 'lobber', heavyCostume: 'tumbler',
    cloth: '#6f8681', shield: '#b07d61', trim: '#ffcf88', armor: 'lid',
  },
  'smokehouse-express': {
    light: 'rasher', names: ['Ticket Slingers', 'Boiler Guards', 'Baggage Bruisers'],
    throw: 'signalRun', guard: 'tray', heavy: 'baggage', lightCostume: 'slinger', heavyCostume: 'baggage',
    cloth: '#556d91', shield: '#5d6f70', trim: '#f3c576', armor: 'boiler',
  },
  'freezer-loading-dock': {
    light: 'chop', names: ['Frost Chops', 'Ice-Pane Guards', 'Big Hock Bruisers'],
    throw: 'frost', guard: 'tray', heavy: 'skateTrace', lightCostume: 'frost', heavyCostume: 'skater',
    cloth: '#4b7896', shield: '#86b8cb', trim: '#e0f9e9', armor: 'pane',
  },
  'charcoal-volcano-steakhouse': {
    light: 'rasher', names: ['Ember Tossers', 'Cast-Iron Guards', 'Grill Bruisers'],
    throw: 'ember', guard: 'tray', heavy: 'grillCuts', lightCostume: 'ember', heavyCostume: 'grill',
    cloth: '#77474f', shield: '#53505b', trim: '#f9ad62', armor: 'iron',
  },
};

export function kitchenCrew(stage?: string): KitchenCrew | undefined {
  return stage && Object.hasOwn(CREWS, stage) ? CREWS[stage as KitchenStage] : undefined;
}
