import type { HeavyStyle } from '../types';
import { HEAVY_RELEASE } from '../game/combatBalance.ts';

// These are also the transforms used to draw every weapon on its sprite sheet.
export const TOOL_ART = { pixels: 256, originX: 76, originY: 192, rotation: .24 * Math.PI, gripAlong: 12 };
export const TOOL_SIZE = 1.85;
export const GRIP_U = (TOOL_ART.originX - Math.sin(TOOL_ART.rotation) * TOOL_ART.gripAlong) / TOOL_ART.pixels;
export const GRIP_V = (TOOL_ART.originY + Math.cos(TOOL_ART.rotation) * TOOL_ART.gripAlong) / TOOL_ART.pixels;
export const TOOL_CENTER = { x: (.5 - GRIP_U) * TOOL_SIZE, y: (GRIP_V - .5) * TOOL_SIZE };
export type AttackPose = 'none' | 'light' | 'heavy' | 'explosion';
export interface Point { x: number; y: number }
interface Wrist extends Point { angle: number }
const rest: Wrist = { x: .21, y: -.12, angle: -.18 };

function blend(a: Wrist, b: Wrist, t: number): Wrist {
  t = Math.max(0, Math.min(1, t));
  t = t * t * (3 - 2 * t);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: a.angle + (b.angle - a.angle) * t };
}

function wristPose(attack: AttackPose, style: HeavyStyle, t: number, combo: number, sway: number, block: boolean): Wrist {
  if (block) return { x: .12, y: .06, angle: .72 };
  if (attack !== 'light' && attack !== 'heavy') return { x: rest.x, y: rest.y + .025 * sway, angle: rest.angle + .07 * sway };
  const heavy = attack === 'heavy';
  // Start moving before damage is applied: hit-stop should freeze the tool
  // out in front of Potato, not still pulled back above the shoulder.
  const contact = heavy ? HEAVY_RELEASE : .28;
  const windup = heavy ? contact - .22 : .10;
  let wind: Wrist = { x: -.07, y: .32, angle: 1.26 };
  let hit: Wrist = { x: .52, y: -.18, angle: -1.34 };
  if (!heavy && combo === 2) {
    wind = { x: .12, y: -.32, angle: -1.42 };
    hit = { x: .39, y: .28, angle: .50 };
  } else if (heavy && style === 'thrust') {
    wind = { x: .09, y: -.17, angle: -.60 };
    hit = { x: .61, y: .02, angle: -.81 };
  } else if (heavy && style === 'homerun') {
    wind = { x: .10, y: -.29, angle: -2.18 };
    hit = { x: .51, y: .21, angle: -.05 };
  } else if (heavy && (style === 'quake' || style === 'stunslam')) {
    wind = { x: -.06, y: .48, angle: 1.40 };
    hit = { x: .45, y: -.38, angle: -1.65 };
  } else if (heavy && style === 'whirlwind' && t >= windup) {
    const cycle = (t - windup) / (1 - windup);
    const spin = blend(wind, { ...rest, angle: rest.angle - Math.PI * 2 }, cycle);
    spin.x += .32 * Math.sin(Math.PI * cycle);
    return spin;
  }
  if (t < windup) return blend(rest, wind, t / windup);
  if (t < contact) return blend(wind, hit, (t - windup) / (contact - windup));
  return blend(hit, rest, (t - contact) / (1 - contact));
}

export function weaponPose(attack: AttackPose, style: HeavyStyle, progress: number, combo: number,
  sway = 0, blocking = false, lean = 0, shoulderU = .20) {
  // The shoulder is on the right flank of the potato drawing. This point is
  // in the torso band of PaperPuppet: lean affects it, foot/crown flex do not.
  const u = shoulderU, v = .40;
  const shoulder = { x: 2.2 * (u + lean * v * v), y: 2.2 * (v - .5 - lean * u * v * .34) };
  const wrist = wristPose(attack, style, progress, combo, sway, blocking);
  const hand = { x: shoulder.x + wrist.x, y: shoulder.y + wrist.y };
  const distance = Math.hypot(wrist.x, wrist.y);
  const bend = Math.sqrt(Math.max(0, .32 ** 2 - (distance / 2) ** 2));
  const elbow = {
    x: shoulder.x + wrist.x / 2 + wrist.y / distance * bend,
    y: shoulder.y + wrist.y / 2 - wrist.x / distance * bend,
  };
  return { shoulder, elbow, hand, angle: wrist.angle };
}
