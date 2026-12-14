import { alternateButtons, bindingProfile, decodeHat, detectProfile, formatGamepadButton, menuFaceButtons, physicalButtons, resolvedBindings } from '../input/gamepadLayout.ts';
import type { GamepadAction, GamepadMenuSwaps, SaveData } from '../types';
import { gameplayKeys, hasAnyKey, menuKeys, readKeyboard } from '../input/keyboard.ts';
import type { BrawlInput, PartyFrame, Slot } from './contracts.ts';

const slots: readonly Slot[] = [1, 2, 3, 4];
const reviveKey = 'KeyF';
const boundKeys = new Set([...gameplayKeys, ...menuKeys.confirm, ...menuKeys.back, reviveKey]);
type Direction = 'left' | 'right' | 'up' | 'down';
type GamepadConfig = Pick<SaveData, 'gamepadPreset' | 'gamepadOverrides'>;
const autoGamepadConfig: GamepadConfig = { gamepadPreset: 'auto', gamepadOverrides: {} };

export interface PartyMenuFrame extends PartyFrame {
  confirms: Partial<Record<Slot, boolean>>;
  backs: Partial<Record<Slot, boolean>>;
  directions: Partial<Record<Slot, Direction>>;
  direction?: Direction; // lead, or an unseated device when everyone is disconnected
  keyboardConfirm: boolean;
}

function neutral(): BrawlInput {
  return {
    x: 0, z: 0, light: false, heavy: false, jump: false, dodge: false,
    explosion: false, interact: false, block: false, pause: false,
  };
}

function movement(x: number, z: number) {
  const scale = Math.max(1, Math.hypot(x, z));
  return { x: x / scale, z: z / scale };
}

function modelId(id: string): string {
  const ids = /Vendor:\s*([\da-f]{4})\s+Product:\s*([\da-f]{4})/i.exec(id)
    ?? /^([\da-f]{4})-([\da-f]{4})-/i.exec(id);
  return ids ? `${ids[1]}:${ids[2]}`.toLowerCase() : id.toLowerCase().replace(/\s*\(standard gamepad\)/g, '').trim();
}

class Controller {
  pad: Gamepad;
  readonly layout: ReturnType<typeof physicalButtons>;
  readonly profile: ReturnType<typeof detectProfile>;
  readonly model: string;
  shadowModel?: string;
  private down: boolean[] = [];
  private previous: boolean[] = [];
  private muted: boolean[] = [];
  private readonly axisRest: readonly number[];
  private lastDirection?: Direction;
  direction?: Direction;

  constructor(pad: Gamepad) {
    this.pad = pad;
    this.profile = detectProfile(pad);
    this.layout = physicalButtons(this.profile);
    this.model = modelId(pad.id);
    this.axisRest = Array.from(pad.axes);
  }

  get index() { return this.pad.index; }
  get id() { return this.pad.id; }
  get mapping() { return this.pad.mapping; }

  sample(pad: Gamepad) {
    this.pad = pad;
    this.previous = this.down;
    this.down = pad.buttons.map(b => b.pressed || b.value > 0.5);
    for (let i = 2; i < Math.min(8, pad.axes.length); i++) {
      this.down[100 + i] = pad.axes[i] > (this.axisRest[i] < -.5 ? -.25 : .45);
    }
    this.muted = this.muted.map((mute, i) => mute && this.down[i]);
    const { x, z } = this.movement(true);
    // A stick resting near the threshold must come back to center before
    // triggering another step in the same direction.
    let direction = this.lastDirection;
    if (Math.max(Math.abs(x), Math.abs(z)) < .35) direction = undefined;
    else if (Math.max(Math.abs(x), Math.abs(z)) >= .55) {
      direction = Math.abs(x) >= Math.abs(z) ? (x < 0 ? 'left' : 'right') : (z < 0 ? 'up' : 'down');
    }
    this.direction = direction === this.lastDirection ? undefined : direction;
    this.lastDirection = direction;
  }

  consumeButtons() {
    this.muted = this.down.slice();
    this.direction = undefined;
  }

  get startDown() {
    // Include consumed join presses when comparing raw/standard descriptors.
    return this.down[this.layout.start];
  }

  get firstSample() {
    return this.previous.length === 0;
  }

  held(i: number) {
    return !!this.down[i] && !this.muted[i];
  }

  pressed(i: number) {
    return this.held(i) && !this.previous[i];
  }

  private movement(raw = false) {
    const { axes, mapping } = this.pad;
    const stick = (v = 0) => Math.abs(v) > 0.24 ? v : 0;
    let dx = 0, dz = 0;
    if (mapping !== 'standard' && axes.length >= 10) {
      [dx, dz] = decodeHat(axes[9]);
    } else if (mapping !== 'standard' && axes.length >= 8) {
      dx = Math.abs(axes[6]) > 0.5 ? Math.sign(axes[6]) : 0;
      dz = Math.abs(axes[7]) > 0.5 ? Math.sign(axes[7]) : 0;
    } else {
      const held = (index: number) => raw ? !!this.down[index] : this.held(index);
      dx = Number(held(15)) - Number(held(14));
      dz = Number(held(13)) - Number(held(12));
    }
    return dx || dz ? movement(dx, dz) : movement(stick(axes[0]), stick(axes[1]));
  }

  input(config: GamepadConfig): BrawlInput {
    const profile = bindingProfile(this.profile, config.gamepadPreset);
    const bindings = resolvedBindings(profile, config.gamepadOverrides);
    const alt = alternateButtons(profile, bindings, config.gamepadOverrides);
    const edge = (action: GamepadAction) => {
      const alternate = alt[action];
      return this.pressed(bindings[action]) || (alternate !== undefined && this.pressed(alternate));
    };
    return {
      ...this.movement(),
      light: edge('light'), heavy: edge('heavy'), jump: edge('jump'), dodge: edge('dodge'),
      explosion: edge('explosion'), pause: edge('pause'), block: this.held(bindings.block),
      interact: this.held(this.layout.north),
    };
  }
}

function possibleShadow(a: Controller, b: Controller): boolean {
  const [raw, standard] = a.pad.mapping === 'standard' ? [b.pad, a.pad] : [a.pad, b.pad];
  if (raw.mapping === 'standard' || standard.mapping !== 'standard' || !/8bitdo|2dc8/i.test(raw.id)) return false;
  if (a.model === b.model || /\bxinput\b|\bxbox 360\b/i.test(standard.id)) return true;
  // Some browsers expose the product name on one endpoint and its VID/PID
  // on the other. Don't pair two positively identified, different products.
  return /8bitdo|2dc8/i.test(standard.id) && !(a.model.startsWith('2dc8:') && b.model.startsWith('2dc8:'));
}

type PadReservation = Pick<Controller, 'index' | 'id' | 'mapping' | 'model' | 'shadowModel' | 'startDown'>;
export type PartyRoster = { slot: Slot; pad?: PadReservation; connected: boolean }[];

export class PartyInput {
  private readonly roster = new Map<Slot, PadReservation | 'keyboard'>();
  private controllers = new Map<number, Controller>();
  private readonly keys = new Set<string>();
  private readonly keyEdges = new Set<string>();
  private readonly listeners = new AbortController();
  private readonly menuSwaps?: () => GamepadMenuSwaps;
  private focused = !globalThis.document?.hidden && (globalThis.document?.hasFocus?.() ?? true);
  private muteOnResume = !this.focused;

  constructor(roster: PartyRoster = [], menuSwaps?: () => GamepadMenuSwaps) {
    this.menuSwaps = menuSwaps;
    // The map may have opened us while a face button or stick is held.
    if (this.focused) {
      this.sampleControllers();
      for (const controller of this.controllers.values()) controller.consumeButtons();
    }
    for (const { slot, pad, connected } of roster) {
      if (!pad) this.roster.set(slot, 'keyboard');
      else {
        const current = this.controllers.get(pad.index);
        if (connected && current?.id === pad.id && current.mapping === pad.mapping) {
          current.shadowModel = pad.shadowModel;
          this.roster.set(slot, current);
        } else this.roster.set(slot, pad);
      }
    }
    const options = { signal: this.listeners.signal };
    globalThis.window?.addEventListener('keydown', e => this.keydown(e), options);
    globalThis.window?.addEventListener('keyup', e => this.keys.delete(e.code), options);
    globalThis.window?.addEventListener('blur', () => this.setFocus(false), options);
    globalThis.window?.addEventListener('focus', () => this.setFocus(!globalThis.document?.hidden), options);
    globalThis.document?.addEventListener('visibilitychange', () => {
      this.setFocus(!document.hidden && document.hasFocus());
    }, options);
    // Catch unplug/replug between polls, even if the OS reuses the index.
    globalThis.window?.addEventListener('gamepaddisconnected', ({ gamepad }) => {
      const old = this.controllers.get(gamepad.index);
      if (old?.pad.id === gamepad.id && old.pad.mapping === gamepad.mapping) this.controllers.delete(gamepad.index);
    }, options);
  }

  private setFocus(focused: boolean) {
    this.focused = focused;
    if (!focused) {
      this.keys.clear();
      this.keyEdges.clear();
      this.muteOnResume = true;
    }
  }

  private keydown(e: KeyboardEvent) {
    if (!this.focused || e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || !boundKeys.has(e.code)) return;
    const target = e.target as HTMLElement | null;
    if (target?.isContentEditable || target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    // Outside the party menu, leave native buttons (film skip, etc.) alone.
    // Inside it, the same physical press must never produce a second DOM click.
    if ((e.code === 'Enter' || e.code === 'Space') && !target?.closest?.('[data-choice]')
      && target?.closest?.('button, summary, a[href], [role="button"]')) return;
    e.preventDefault();
    if (!e.repeat && !this.keys.has(e.code)) {
      this.keys.add(e.code);
      this.keyEdges.add(e.code);
    }
  }

  get keyboardSlot(): Slot | undefined {
    return slots.find(slot => this.roster.get(slot) === 'keyboard');
  }

  buttonLabel(slot: Slot, action: GamepadAction, config: GamepadConfig): string | undefined {
    const member = this.roster.get(slot);
    if (!member || member === 'keyboard' || !this.connected(member)) return undefined;
    const profile = bindingProfile(member.profile, config.gamepadPreset);
    return formatGamepadButton(resolvedBindings(profile, config.gamepadOverrides)[action], profile);
  }

  claimLead(padIndex?: number): void {
    if (this.roster.size) return;
    const pad = padIndex === undefined ? undefined : this.controllers.get(padIndex);
    if (pad) this.roster.set(1, pad);
    else this.addKeyboard();
  }

  leave(slot: Slot): void { this.roster.delete(slot); }

  addKeyboard(takeDisconnected = false, requested?: Slot): void {
    if (this.listeners.signal.aborted || this.keyboardSlot !== undefined) return;
    const existing = requested && this.roster.get(requested);
    const slot = (requested && (!existing || (takeDisconnected && !this.connected(existing))) ? requested : undefined)
      ?? slots.find(s => !this.roster.has(s))
      ?? (takeDisconnected ? slots.find(s => !this.connected(this.roster.get(s)!)) : undefined);
    if (!slot) return;
    this.roster.set(slot, 'keyboard');
    this.keys.clear();
    this.keyEdges.clear();
  }

  private connected(member: PadReservation | 'keyboard'): member is Controller | 'keyboard' {
    return member === 'keyboard' || this.controllers.get(member.index) === member;
  }

  snapshot(): PartyRoster {
    return [...this.roster].sort(([a],[b]) => a-b).map(([slot, member]) => {
      if (member === 'keyboard') return { slot, connected: true };
      const { index, id, mapping, model, shadowModel, startDown } = member;
      return { slot, connected: this.connected(member), pad: { index, id, mapping, model, shadowModel, startDown } };
    });
  }

  removeDisconnected(): void {
    for (const [slot, member] of this.roster) {
      if (!this.connected(member)) this.roster.delete(slot);
    }
  }

  private sampleControllers() {
    let pads: (Gamepad | null)[];
    try {
      pads = globalThis.navigator?.getGamepads?.() ?? [];
    } catch {
      // Gamepad access can be denied by the embedding page.
      pads = [];
    }
    const next = new Map<number, Controller>();
    for (const pad of pads) {
      if (!pad?.connected) continue;
      const old = this.controllers.get(pad.index);
      const controller = old && old.pad.id === pad.id && old.pad.mapping === pad.mapping ? old : new Controller(pad);
      controller.sample(pad);
      if (this.muteOnResume) controller.consumeButtons();
      next.set(pad.index, controller);
    }
    this.controllers = next;
    this.muteOnResume = false;
  }

  private reservation(controller: Controller): Slot | undefined {
    let first: Slot | undefined;
    for (const slot of slots) {
      const member = this.roster.get(slot);
      if (!member || member === 'keyboard' || this.connected(member)) continue;
      if (member.model !== controller.model && member.shadowModel !== controller.model) continue;
      if (member.index === controller.index) return slot;
      first ??= slot;
    }
    return first;
  }

  private joinControllers(allowJoin: boolean, workshop: boolean, swaps?: GamepadMenuSwaps) {
    const joined = new Set<Controller>();
    const confirm = (c: Controller) => menuFaceButtons(c.pad, swaps).confirm;
    const starts = (c: Controller) => c.pressed(c.layout.start) || (workshop && c.pressed(confirm(c)));
    const starting = [...this.controllers.values()].filter(c => c.startDown || (workshop && c.held(confirm(c))));
    if (!starting.some(starts)) return joined;
    const members = new Set(this.roster.values());
    const priority = (c: Controller) => {
      if (members.has(c)) return 0;
      const seat = this.reservation(c);
      const old = seat && this.roster.get(seat);
      if (old && old !== 'keyboard') return old.index === c.index ? 1 : 2;
      return 3;
    };
    // Prefer an already occupied descriptor, then a reservation, then standard.
    // Pair one-to-one on an overlapping physical Start press, never just by ID:
    // identical pads at separate indices can join and play independently.
    starting.sort((a, b) => priority(a) - priority(b)
      || Number(b.pad.mapping === 'standard') - Number(a.pad.mapping === 'standard') || a.pad.index - b.pad.index);
    const paired = new Set<Controller>();
    for (const c of starting) {
      if (paired.has(c)) continue;
      const shadows = starting.filter(p => !paired.has(p) && !members.has(p) && possibleShadow(c, p));
      const shadow = shadows.find(p => p.model === c.model) ?? shadows[0];
      if (shadow) {
        paired.add(c);
        paired.add(shadow);
        c.shadowModel = shadow.model;
      }
      if (members.has(c) || !starts(c)) continue;
      const slot = this.reservation(c) ?? (allowJoin ? slots.find(s => !this.roster.has(s)) : undefined);
      if (!slot) continue;
      const old = this.roster.get(slot);
      // A Start held on both sides of a disconnect is not proof of a new press.
      if (old && old !== 'keyboard' && old.startDown && c.firstSample) continue;
      if (!shadow && old && old !== 'keyboard') {
        c.shadowModel = old.model === c.model ? old.shadowModel : old.model;
      }
      this.roster.set(slot, c);
      c.consumeButtons();
      joined.add(c);
    }
    return joined;
  }

  private keyboardInput(): BrawlInput {
    const keyboard = readKeyboard(this.keys, this.keyEdges);
    return {
      ...movement(keyboard.moveX, keyboard.moveZ),
      light: keyboard.lightAttackPressed, heavy: keyboard.heavyAttackPressed, jump: keyboard.jumpPressed,
      dodge: keyboard.dodgePressed, explosion: keyboard.explosionPressed, block: keyboard.blockHeld,
      pause: keyboard.pausePressed, interact: this.keys.has(reviveKey),
    };
  }

  poll(allowJoin: boolean, workshop = false, config = autoGamepadConfig): PartyMenuFrame {
    const frame: PartyMenuFrame = { seats: [], inputs: {}, confirm: false, back: false, keyboardConfirm: false, directions: {}, confirms: {}, backs: {} };
    if (this.listeners.signal.aborted) return frame;
    const swaps = this.menuSwaps?.();
    let joined: Set<Controller> | undefined;
    if (this.focused) {
      this.sampleControllers();
      if (allowJoin && !workshop && this.keyEdges.size) this.addKeyboard();
      joined = this.joinControllers(allowJoin, workshop, swaps);
    }
    const keyboardDirection = (['left', 'right', 'up', 'down'] as const).find(dir => hasAnyKey(this.keyEdges, menuKeys[dir]));
    frame.keyboardConfirm = hasAnyKey(this.keyEdges, menuKeys.confirm);
    const keyboardBack = hasAnyKey(this.keyEdges, menuKeys.back);
    let lead = true;
    for (const slot of slots) {
      const member = this.roster.get(slot);
      if (!member) continue;
      const connected = this.connected(member);
      const label = member === 'keyboard' ? 'Keyboard' : member.id.split(' (')[0].slice(0, 32) || 'Controller';
      frame.seats.push({ slot, label, connected });
      if (!connected) continue;
      let input = neutral();
      if (this.focused) {
        if (member === 'keyboard') input = this.keyboardInput();
        else if (!joined?.has(member)) input = member.input(config);
        const direction = member === 'keyboard' ? keyboardDirection : member.direction;
        if (direction) frame.directions[slot] = direction;
        if (member === 'keyboard') {
          frame.confirms[slot] = frame.keyboardConfirm;
          frame.backs[slot] = keyboardBack;
        } else {
          const { confirm, back } = menuFaceButtons(member.pad, swaps);
          frame.confirms[slot] = member.pressed(confirm);
          frame.backs[slot] = member.pressed(back);
        }
        if (lead) {
          frame.direction = direction;
          frame.confirm = frame.confirms[slot];
          frame.back = frame.backs[slot];
        }
      }
      frame.inputs[slot] = input;
      lead = false;
    }
    if (lead && this.focused) {
      // Back works before anyone joins; a fully unplugged party can still
      // operate the camp menu without claiming somebody else's fighter.
      frame.direction = keyboardDirection;
      frame.confirm = frame.keyboardConfirm;
      frame.back = keyboardBack;
      for (const controller of this.controllers.values()) {
        const { confirm, back } = menuFaceButtons(controller.pad, swaps);
        frame.direction ??= controller.direction;
        frame.confirm ||= controller.pressed(confirm);
        frame.back ||= controller.pressed(back);
      }
    }
    this.keyEdges.clear();
    return frame;
  }

  dispose(): void {
    this.listeners.abort();
    this.setFocus(false);
    this.controllers.clear();
    this.roster.clear();
  }
}
