import type { GamepadAction, GamepadBindings, GamepadLayoutPreset, GamepadOverrides, GamepadProfile } from '../types';

// Bind to physical positions. The long D-Input descriptor has C/Z gaps at
// indices 2 and 5; the compact descriptor does not.
const standard = { south: 0, east: 1, west: 2, north: 3, lb: 4, rb: 5, lt: 6, rt: 7, select: 8, start: 9 };
const raw16 = { south: 1, east: 0, west: 4, north: 3, lb: 6, rb: 7, lt: 8, rt: 9, select: 10, start: 11 };

export const PROFILE_NAMES: Record<GamepadProfile, string> = {
  xbox: 'Xbox / Standard',
  nintendo: 'Nintendo / Standard',
  '8bitdo_raw': '8BitDo D-Input',
  '8bitdo_compact': 'Compact HID',
};

export function physicalButtons(profile: GamepadProfile) {
  return profile === '8bitdo_raw' ? raw16 : standard;
}

export function detectProfile(pad: Gamepad): GamepadProfile {
  if (pad.mapping === 'standard') return /nintendo|pro controller|057e/i.test(pad.id) ? 'nintendo' : 'xbox';
  return pad.buttons.length >= 15 ? '8bitdo_raw' : '8bitdo_compact';
}

export function preferredPad(pads: readonly (Gamepad | null)[], activeIndex: number | null, preset: GamepadLayoutPreset): Gamepad | null {
  const connected = pads.filter((p): p is Gamepad => Boolean(p?.connected));
  const rawRequested = preset === '8bitdo_raw' || preset === '8bitdo_compact';
  let eligible = connected;
  const standardPads = connected.filter(p => p.mapping === 'standard');
  if (standardPads.length) eligible = standardPads;
  if (rawRequested) {
    const matching = connected.filter(p => detectProfile(p) === preset);
    if (matching.length) eligible = matching;
  }
  const current = eligible.find(p => p.index === activeIndex);
  const active = (p: Gamepad) => p.buttons.some(b => b.pressed || b.value > .55) ||
    Math.hypot(p.axes[0] ?? 0, p.axes[1] ?? 0) > .3;
  if (current && active(current)) return current;
  return eligible.find(active) ?? current ?? eligible[0] ?? null;
}

export function defaultBindings(profile: GamepadProfile): GamepadBindings {
  const b = physicalButtons(profile);
  // This game also has a dedicated shield, so RB blocks; East still smashes.
  return { jump: b.south, light: b.west, heavy: b.east, explosion: b.north, block: b.rb, dodge: b.lt, pause: b.start };
}

export function resolvedBindings(profile: GamepadProfile, overrides: GamepadOverrides): GamepadBindings {
  return { ...defaultBindings(profile), ...overrides[profile] };
}

export function alternateButtons(profile: GamepadProfile, bindings: GamepadBindings, overrides: GamepadOverrides): Partial<GamepadBindings> {
  const b = physicalButtons(profile);
  const used = Object.values(bindings);
  const alternates: Partial<GamepadBindings> = {};
  const add = (action: GamepadAction, index: number) => {
    if (overrides[profile]?.[action] === undefined && !used.includes(index)) alternates[action] = index;
  };
  add('dodge', b.lb);
  add('explosion', b.rt);
  if (profile === '8bitdo_raw' || profile === '8bitdo_compact') add('pause', b.select);
  return alternates;
}

export function formatGamepadButton(index: number, profile: GamepadProfile): string {
  const b = physicalButtons(profile);
  const xbox = profile === 'xbox';
  const labels: Record<number, string> = {
    [b.south]: `${xbox ? 'A' : 'B'} · Bottom`, [b.east]: `${xbox ? 'B' : 'A'} · Right`,
    [b.west]: `${xbox ? 'X' : 'Y'} · Left`, [b.north]: `${xbox ? 'Y' : 'X'} · Top`,
    [b.lb]: 'LB', [b.rb]: 'RB', [b.lt]: 'LT', [b.rt]: 'RT', [b.select]: 'Select', [b.start]: 'Start',
  };
  if (index >= 100) return `Trigger axis ${index - 100}`;
  if (profile !== '8bitdo_raw' && (index === 10 || index === 11)) return index === 10 ? 'L3' : 'R3';
  return labels[index] ?? `Button ${index}`;
}

export function decodeHat(value: number): [number, number] {
  if (!Number.isFinite(value) || Math.abs(value) < .08 || Math.abs(value) > 1.06) return [0, 0];
  const compass: [number, number][] = [[0,-1], [1,-1], [1,0], [1,1], [0,1], [-1,1], [-1,0], [-1,-1]];
  return compass[Math.round((value + 1) * 3.5)] ?? [0, 0];
}
