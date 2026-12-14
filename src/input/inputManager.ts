import { alternateButtons, bindingProfile, decodeHat, defaultBindings, detectProfile, formatGamepadButton, gamepadMenuKey, menuFaceButtons, physicalButtons, preferredPad, resolvedBindings } from './gamepadLayout.ts';
import { keyboardMenuAction, readKeyboard } from './keyboard.ts';
import { t } from '../i18n/index.ts';
import type {
  ControlScheme,
  EffectiveControlScheme,
  GamepadBindings,
  GamepadLayoutPreset,
  GamepadMenuSwaps,
  GamepadOverrides,
  GamepadProfile,
  GamepadAction,
  InputState,
  MenuInputEvent,
  ScreenId,
} from '../types';

export interface TouchInputBridge {
  reviveHeld: boolean;
  moveX: number;
  moveZ: number;
  lightPressed: boolean;
  heavyPressed: boolean;
  jumpPressed: boolean;
  blockHeld: boolean;
  dodgePressed: boolean;
  explosionPressed: boolean;
  pausePressed: boolean;
}

const idleTouch: TouchInputBridge = {
  reviveHeld:false,
  moveX: 0, moveZ: 0, lightPressed: false, heavyPressed: false, jumpPressed: false,
  blockHeld: false, dodgePressed: false, explosionPressed: false, pausePressed: false,
};

const idleInput: InputState = {
  moveX: 0, moveZ: 0, lightAttackPressed: false, heavyAttackPressed: false, jumpPressed: false,
  blockHeld: false, dodgePressed: false, explosionPressed: false, pausePressed: false,
};

function buttonDown(gp: Gamepad, index: number): boolean {
  const b = gp.buttons[index];
  return !!b && (b.pressed || b.value > (index === 6 || index === 7 ? 0.22 : 0.4));
}

function padDirection(gp: Gamepad) {
  const deadzone = 0.24;
  let x = Math.abs(gp.axes[0] ?? 0) > deadzone ? gp.axes[0] : 0;
  let y = Math.abs(gp.axes[1] ?? 0) > deadzone ? gp.axes[1] : 0;
  if (gp.buttons[14]?.pressed) x = -1;
  if (gp.buttons[15]?.pressed) x = 1;
  if (gp.buttons[12]?.pressed) y = -1;
  if (gp.buttons[13]?.pressed) y = 1;
  if (!x && !y && gp.mapping !== 'standard') {
    if (gp.axes.length >= 10) {
      [x, y] = decodeHat(gp.axes[9]);
    } else if (gp.axes.length >= 8) {
      if (Math.abs(gp.axes[6]) > 0.5) x = Math.sign(gp.axes[6]);
      if (Math.abs(gp.axes[7]) > 0.5) y = Math.sign(gp.axes[7]);
    }
  }
  return { x, y };
}

export class InputManager {
  private preference: ControlScheme = 'auto';
  private gamepadPreset: GamepadLayoutPreset;
  private overrides: GamepadOverrides;
  private menuSwaps: GamepadMenuSwaps;
  private detectedProfile: GamepadProfile = 'xbox';
  private activeIndex: number | null = null;
  private bindings = defaultBindings('xbox');
  private alternates: Partial<GamepadBindings> = {};

  private detectedTouch = false;
  private connectedGamepadName: string | null = null;
  private connectedGamepadRawId: string | null = null;
  private connectedGamepadMapping: string | null = null;
  private lastActiveScheme: EffectiveControlScheme | null = null;

  private gameplayInputEnabled = true;
  private resumeHolds = new Map<number, {
    id: string; bindings: Set<number>; axisRest: readonly number[]; x: number; y: number;
  }>();
  private keysDown = new Set<string>();
  private keysJustPressed = new Set<string>();

  private prevGamepadButtons: boolean[] = [];
  private prevGamepadAxesDown: boolean[] = [];
  private axisRestValues: number[] = [];
  private prevMenuDir: { x: number; y: number } = { x: 0, y: 0 };
  private menuRepeatTimer = 0;

  private captureCallback: ((buttonIndex: number) => void) | null = null;
  private lastButton: number | null = null;

  private menuListeners = new Set<(ev: MenuInputEvent) => void>();
  private schemeListeners = new Set<() => void>();

  public readonly touch: TouchInputBridge = { ...idleTouch };

  constructor(
    initialPreference: ControlScheme = 'auto',
    initialPreset: GamepadLayoutPreset = 'auto',
    overrides: GamepadOverrides = {},
    menuSwaps: GamepadMenuSwaps = {},
  ) {
    this.preference = initialPreference;
    this.gamepadPreset = initialPreset;
    this.overrides = overrides;
    this.menuSwaps = menuSwaps;
    this.detectedTouch = this.detectTouchCapability();
    this.scanGamepads();
    this.bindEvents();
  }

  private detectTouchCapability(): boolean {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const touchPoints = navigator.maxTouchPoints ?? 0;
    const isMobileUA = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent);
    return coarse || (touchPoints > 0 && isMobileUA);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      if (!this.gameplayInputEnabled) return;
      const target = e.target as HTMLElement | null;
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'PageUp', 'PageDown'].includes(e.code) &&
        (target?.tagName !== 'INPUT' || (target as HTMLInputElement).type === 'range')
      ) {
        e.preventDefault();
      }
      if (!this.keysDown.has(e.code)) {
        if (e.repeat) return;
        this.keysDown.add(e.code);
        this.keysJustPressed.add(e.code);
        const type = keyboardMenuAction(e.code);
        if (type) this.emitMenu({ type, source: 'keyboard' });
      }
      if (this.lastActiveScheme !== 'keyboard') {
        this.lastActiveScheme = 'keyboard';
        this.notifySchemeChange();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keysDown.clear();
      this.keysJustPressed.clear();
    });

    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        this.detectedTouch = true;
        if (this.lastActiveScheme !== 'touch') {
          this.lastActiveScheme = 'touch';
          this.notifySchemeChange();
        }
      }
    });

    window.addEventListener('gamepadconnected', () => {
      this.scanGamepads();
      this.lastActiveScheme = 'gamepad';
      this.notifySchemeChange();
    });

    window.addEventListener('gamepaddisconnected', () => {
      this.scanGamepads();
      this.notifySchemeChange();
    });
  }

  private registerGamepadInfo(gp: Gamepad): void {
    if (this.isCurrentPad(gp)) return;
    const changingDescriptor = this.activeIndex !== null &&
      (gp.mapping === 'standard') !== (this.connectedGamepadMapping === 'standard');
    this.activeIndex = gp.index;
    this.detectedProfile = detectProfile(gp);
    this.lastButton = null;
    this.connectedGamepadName = this.formatGamepadName(gp.id);
    this.connectedGamepadRawId = gp.id;
    this.connectedGamepadMapping = gp.mapping || 'raw';
    this.axisRestValues = Array.from(gp.axes);
    this.prevGamepadButtons = [];
    this.prevGamepadAxesDown = [];
    this.prevMenuDir = { x: 0, y: 0 };
    if (changingDescriptor) this.snapshotGamepadPrev(gp);
  }

  private isCurrentPad(gp: Gamepad): boolean {
    return gp.index === this.activeIndex && gp.id === this.connectedGamepadRawId &&
      (gp.mapping || 'raw') === this.connectedGamepadMapping;
  }

  private formatGamepadName(rawId: string): string {
    if (!rawId) return 'Gamepad';
    if (/8bitdo|2dc8/i.test(rawId)) return '8BitDo Controller';
    if (/xbox/i.test(rawId)) return 'Xbox Controller';
    if (/dualsense|dualshock|playstation|wireless controller/i.test(rawId)) return 'PlayStation Controller';
    if (/pro controller|nintendo/i.test(rawId)) return 'Nintendo Controller';
    return rawId.replace(/\s*\([^)]*\)\s*/g, '').slice(0, 26) || 'Gamepad';
  }

  private getPrimaryGamepad(resuming = false): Gamepad | null {
    try {
      const pads = navigator.getGamepads?.() ?? [];
      // Any couch pad can become the legacy primary later. Release its old
      // inputs independently so a fresh button still works alongside a hold.
      if (resuming) {
        for (const gp of pads) {
          if (!gp?.connected) continue;
          const bindings = new Set<number>();
          gp.buttons.forEach((_, i) => { if (buttonDown(gp, i)) bindings.add(i); });
          const axisRest = this.isCurrentPad(gp) ? this.axisRestValues : Array.from(gp.axes);
          for (let i = 2; i < Math.min(8, gp.axes.length); i++) {
            if (this.isTriggerAxisPressed(gp, i, axisRest)) bindings.add(100 + i);
          }
          this.resumeHolds.set(gp.index, { id: gp.id, bindings, axisRest, ...padDirection(gp) });
        }
      }
      for (const [index, held] of this.resumeHolds) {
        const gp = pads.find(p => p?.index === index);
        if (gp?.connected && gp.id === held.id) {
          for (const i of held.bindings) {
            const down = i >= 100 ? this.isTriggerAxisPressed(gp, i - 100, held.axisRest) : buttonDown(gp, i);
            if (!down) held.bindings.delete(i);
          }
          const dir = padDirection(gp);
          if (Math.sign(dir.x) !== Math.sign(held.x)) held.x = 0;
          if (Math.sign(dir.y) !== Math.sign(held.y)) held.y = 0;
          if (held.bindings.size || held.x || held.y) continue;
        }
        this.resumeHolds.delete(index);
      }
      // A held input from the party workshop cannot claim the map's primary
      // controller any more than it can move the cursor or confirm a level.
      return preferredPad(pads, this.activeIndex, this.gamepadPreset, gp => {
        const held = this.resumeHolds.get(gp.index);
        const { x, y } = padDirection(gp);
        return Math.hypot(held?.x ? 0 : x, held?.y ? 0 : y) > .3 ||
          gp.buttons.some((b, i) => !held?.bindings.has(i) && (b.pressed || b.value > .55));
      });
    } catch {
      return null;
    }
  }

  private scanGamepads(gp = this.getPrimaryGamepad()): void {
    if (gp) {
      this.registerGamepadInfo(gp);
    } else {
      this.connectedGamepadName = null;
      this.connectedGamepadRawId = null;
      this.connectedGamepadMapping = null;
      this.axisRestValues = [];
      this.activeIndex = null;
      this.detectedProfile = 'xbox';
    }
    this.resolveBindings();
  }

  setPreference(pref: ControlScheme): void {
    this.preference = pref;
    this.notifySchemeChange();
  }

  getPreference(): ControlScheme {
    return this.preference;
  }

  get primaryPadIndex(): number | undefined { return this.activeIndex ?? undefined; }

  clearMenuKeypresses(): void {
    // Escape dismissing the pause menu must not pause the next gameplay frame.
    this.keysJustPressed.clear();
  }

  setGameplayInputEnabled(enabled: boolean): void {
    if (enabled === this.gameplayInputEnabled) return;
    this.gameplayInputEnabled = enabled;
    this.keysDown.clear();
    this.keysJustPressed.clear();
    Object.assign(this.touch, idleTouch);
    this.prevMenuDir = { x: 0, y: 0 };
    this.menuRepeatTimer = 0;
    this.resumeHolds.clear();
    if (enabled) {
      const gp = this.getPrimaryGamepad(true);
      this.scanGamepads(gp);
      if (gp) this.snapshotGamepadPrev(gp);
    }
  }

  setGamepadConfig(preset: GamepadLayoutPreset, overrides: GamepadOverrides, menuSwaps = this.menuSwaps): void {
    this.gamepadPreset = preset;
    this.overrides = overrides;
    this.menuSwaps = menuSwaps;
    this.scanGamepads();
    this.notifySchemeChange();
  }

  private resolveBindings(): void {
    const profile = this.getGamepadProfile();
    this.bindings = resolvedBindings(profile, this.overrides);
    this.alternates = alternateButtons(profile, this.bindings, this.overrides);
  }

  getGamepadProfile(): GamepadProfile {
    if (this.activeIndex === null && this.gamepadPreset !== 'auto') return this.gamepadPreset;
    return bindingProfile(this.detectedProfile, this.gamepadPreset);
  }

  buttonLabel(action: GamepadAction, includeAlternate = true): string {
    const profile = this.getGamepadProfile();
    const label = formatGamepadButton(this.bindings[action], profile);
    const alternate = this.alternates[action];
    return includeAlternate && alternate !== undefined ? `${label} / ${formatGamepadButton(alternate, profile)}` : label;
  }

  getConnectedGamepadName(): string | null {
    return this.connectedGamepadName;
  }

  menuControllers(): { key: string; name: string; index: number; profile: GamepadProfile }[] {
    try {
      const controllers = [];
      const seen = new Set<string>();
      for (const pad of navigator.getGamepads?.() ?? []) {
        if (!pad?.connected) continue;
        const key = gamepadMenuKey(pad);
        if (seen.has(key)) continue;
        seen.add(key);
        const name = pad.id.split(' (')[0].trim() || this.formatGamepadName(pad.id);
        controllers.push({ key, name, index: pad.index, profile: detectProfile(pad) });
      }
      return controllers;
    } catch {
      return [];
    }
  }

  getConnectedGamepadDetails(): {
    name: string | null;
    rawId: string | null;
    mapping: string | null;
    buttonCount: number;
    axisCount: number;
  } {
    const gp = this.getPrimaryGamepad();
    return {
      name: this.connectedGamepadName,
      rawId: this.connectedGamepadRawId,
      mapping: this.connectedGamepadMapping,
      buttonCount: gp?.buttons.length ?? 0,
      axisCount: gp?.axes.length ?? 0,
    };
  }

  /** Returns live active button indices and non-resting axis readings for diagnostics */
  getLiveGamepadDebug(): string {
    const gp = this.getPrimaryGamepad();
    if (!gp) return t('No controller detected — press any button on your 8BitDo to wake it.');
    const activeBtns: string[] = [];
    for (let i = 0; i < gp.buttons.length; i++) {
      const b = gp.buttons[i];
      if (b && (b.pressed || b.value > 0.15)) {
        activeBtns.push(`#${i}(${b.value.toFixed(2)})`);
      }
    }
    const activeAxes: string[] = [];
    for (let a = 0; a < gp.axes.length; a++) {
      const val = gp.axes[a];
      const rest = this.axisRestValues[a] ?? 0;
      if (Math.abs(val - rest) > 0.2) {
        activeAxes.push(`ax${a}=${val.toFixed(2)}`);
      }
    }
    const last = this.lastButton === null ? '—' : `#${this.lastButton} (${formatGamepadButton(this.lastButton, this.getGamepadProfile())})`;
    const report = t('ID: "{id}" | mapping: "{mapping}" | last: {last} | buttons pressed: {buttons}', {
      id: gp.id, mapping: gp.mapping || 'raw', last, buttons: activeBtns.length ? activeBtns.join(', ') : t('none'),
    });
    return report + (activeAxes.length ? t(' | axes: {axes}', { axes: activeAxes.join(', ') }) : '');
  }

  /** Capture the very next gamepad button/trigger press for interactive rebinding */
  startButtonCapture(cb: ((buttonIndex: number) => void) | null): void {
    this.captureCallback = cb;
  }

  isTouchDevice(): boolean {
    return this.detectedTouch;
  }

  getAutoDetectedScheme(): EffectiveControlScheme {
    if (this.connectedGamepadName) return 'gamepad';
    if (this.detectedTouch) return 'touch';
    return 'keyboard';
  }

  getEffectiveScheme(): EffectiveControlScheme {
    if (this.preference !== 'auto') return this.preference;
    if (this.connectedGamepadName) {
      return this.lastActiveScheme === 'touch' ? 'touch' : 'gamepad';
    }
    if (this.detectedTouch) {
      return this.lastActiveScheme === 'keyboard' ? 'keyboard' : 'touch';
    }
    return 'keyboard';
  }

  onMenuEvent(cb: (ev: MenuInputEvent) => void): () => void {
    this.menuListeners.add(cb);
    return () => this.menuListeners.delete(cb);
  }

  onSchemeChange(cb: () => void): () => void {
    this.schemeListeners.add(cb);
    return () => this.schemeListeners.delete(cb);
  }

  private emitMenu(ev: MenuInputEvent): void {
    for (const cb of this.menuListeners) cb(ev);
  }

  private notifySchemeChange(): void {
    for (const cb of this.schemeListeners) cb();
  }

  private isTriggerAxisPressed(gp: Gamepad, axisIdx: number, restValues: readonly number[] = this.axisRestValues): boolean {
    const val = gp.axes[axisIdx];
    if (typeof val !== 'number') return false;
    const rest = restValues[axisIdx] ?? -1;
    // Analog trigger resting near -1 pulls toward +1; resting near 0 pulls past +0.45
    if (rest < -0.5) return val > -0.25;
    return val > 0.45;
  }

  private isBindingDown(gp: Gamepad, idx: number): boolean {
    if (this.resumeHolds.get(gp.index)?.bindings.has(idx)) return false;
    if (idx >= 100) {
      return this.isTriggerAxisPressed(gp, idx - 100);
    }
    return buttonDown(gp, idx);
  }

  private isBindingJustPressed(gp: Gamepad, idx: number): boolean {
    const cur = this.isBindingDown(gp, idx);
    if (idx >= 100) {
      const axIdx = idx - 100;
      return cur && !(this.prevGamepadAxesDown[axIdx] ?? false);
    }
    return cur && !(this.prevGamepadButtons[idx] ?? false);
  }

  pollFrame(dt: number, inMenu: boolean | ScreenId): InputState {
    if (!this.gameplayInputEnabled) return { ...idleInput };
    const gp = this.getPrimaryGamepad();
    if (gp && !this.isCurrentPad(gp)) {
      this.registerGamepadInfo(gp);
      this.resolveBindings();
      this.notifySchemeChange();
    } else if (!gp && this.connectedGamepadName) {
      this.scanGamepads();
      this.notifySchemeChange();
    }

    // 1. Keyboard movement & actions
    let {
      moveX, moveZ, lightAttackPressed, heavyAttackPressed, jumpPressed,
      blockHeld, dodgePressed, explosionPressed, pausePressed,
    } = readKeyboard(this.keysDown, this.keysJustPressed);

    // 2. Gamepad (8BitDo USB/BT — Standard Xbox & Nintendo presets + Rebindable!)
    if (gp) {
      if (this.axisRestValues.length !== gp.axes.length) {
        this.axisRestValues = Array.from(gp.axes);
      }

      // Detect any newly pressed button or trigger axis (for Settings inspector & rebinding)
      let newlyPressedId: number | null = null;
      for (let i = 0; i < gp.buttons.length; i++) {
        if (i >= 12 && i <= 15) continue; // Skip D-Pad during button capture
        if (this.isBindingJustPressed(gp, i)) {
          newlyPressedId = i;
          break;
        }
      }
      if (newlyPressedId === null) {
        for (let a = 2; a < Math.min(8, gp.axes.length); a++) {
          if (gp.mapping !== 'standard' && gp.axes.length >= 8 && gp.axes.length < 10 && a >= 6) continue;
          if (this.isBindingJustPressed(gp, 100 + a)) {
            newlyPressedId = 100 + a;
            break;
          }
        }
      }

      if (newlyPressedId !== null) {
        this.lastButton = newlyPressedId;
        if (this.captureCallback) {
          const cb = this.captureCallback;
          this.captureCallback = null;
          cb(newlyPressedId);
          // Snapshot state & skip normal actions this frame so rebind press doesn't navigate away!
          this.snapshotGamepadPrev(gp);
          this.keysJustPressed.clear();
          return { ...idleInput };
        }
      }

      const direction = padDirection(gp);
      const held = this.resumeHolds.get(gp.index);
      const gx = held?.x ? 0 : direction.x;
      const gy = held?.y ? 0 : direction.y;

      if (Math.abs(gx) > 0.1 || Math.abs(gy) > 0.1) {
        moveX = gx;
        moveZ = gy;
        if (this.lastActiveScheme !== 'gamepad') {
          this.lastActiveScheme = 'gamepad';
          this.notifySchemeChange();
        }
      }

      const anyPressed = gp.buttons.some((b) => b.pressed || b.value > 0.35);
      if (anyPressed && this.lastActiveScheme !== 'gamepad') {
        this.lastActiveScheme = 'gamepad';
        this.notifySchemeChange();
      }

      const b = this.bindings;
      if (inMenu) {
        const dirX = gx > 0.5 ? 1 : gx < -0.5 ? -1 : 0;
        const dirY = gy > 0.5 ? 1 : gy < -0.5 ? -1 : 0;
        const changedDirection = dirX !== this.prevMenuDir.x || dirY !== this.prevMenuDir.y;
        this.prevMenuDir = { x: dirX, y: dirY };
        this.menuRepeatTimer = changedDirection ? .28 : this.menuRepeatTimer - dt;

        // Dispatch only one intent per poll. In particular, a stick edge (or
        // autorepeat) alongside Yes must not browse before confirming.
        const workshop = inMenu === 'weapon-select';
        const menu = physicalButtons(this.detectedProfile);
        const { confirm, back } = menuFaceButtons(gp, this.menuSwaps);
        const confirmButtons = [confirm, menu.start];
        if (workshop && b.jump !== back && b.jump !== menu.select) confirmButtons.push(b.jump);
        if (confirmButtons.some(index => this.isBindingJustPressed(gp, index))) {
          this.emitMenu({ type: 'confirm', source: 'gamepad' });
        } else if (this.isBindingJustPressed(gp, menu.lb)) {
          this.emitMenu({ type: 'prevTab', source: 'gamepad' });
        } else if (this.isBindingJustPressed(gp, menu.rb)) {
          this.emitMenu({ type: 'nextTab', source: 'gamepad' });
        } else if (this.isBindingJustPressed(gp, back) || this.isBindingJustPressed(gp, menu.select)) {
          this.emitMenu({ type: 'back', source: 'gamepad' });
        } else if (workshop && confirmButtons.some(index => this.isBindingDown(gp, index))) {
          this.menuRepeatTimer = .28;
        } else if ((dirX || dirY) && (changedDirection || this.menuRepeatTimer <= 0)) {
          const type = dirY < 0 ? 'up' : dirY > 0 ? 'down' : dirX < 0 ? 'left' : 'right';
          if (!changedDirection) this.menuRepeatTimer = .15;
          this.emitMenu({ type, source: 'gamepad' });
        }
      } else {
        this.prevMenuDir = { x: 0, y: 0 };
        if (this.isBindingJustPressed(gp, b.light)) lightAttackPressed = true;
        if (this.isBindingJustPressed(gp, b.heavy)) heavyAttackPressed = true;
        if (this.isBindingJustPressed(gp, b.jump)) jumpPressed = true;
        if (this.isBindingDown(gp, b.block)) blockHeld = true;
        const pressed = (action: GamepadAction) => {
          const alt = this.alternates[action];
          return this.isBindingJustPressed(gp, b[action]) || (alt !== undefined && this.isBindingJustPressed(gp, alt));
        };
        if (pressed('dodge')) dodgePressed = true;
        if (pressed('explosion')) explosionPressed = true;
        if (pressed('pause')) pausePressed = true;
      }

      this.snapshotGamepadPrev(gp);
    } else {
      this.prevGamepadButtons = [];
      this.prevGamepadAxesDown = [];
      this.prevMenuDir = { x: 0, y: 0 };
    }

    const touch = this.takeTouch();
    if (touch.moveX || touch.moveZ) {
      moveX = touch.moveX;
      moveZ = touch.moveZ;
    }
    this.keysJustPressed.clear();
    const len = Math.max(1, Math.hypot(moveX, moveZ));
    return { moveX: moveX / len, moveZ: moveZ / len, lightAttackPressed:lightAttackPressed || touch.lightAttackPressed,
      heavyAttackPressed:heavyAttackPressed || touch.heavyAttackPressed, jumpPressed:jumpPressed || touch.jumpPressed,
      blockHeld:blockHeld || touch.blockHeld, dodgePressed:dodgePressed || touch.dodgePressed,
      explosionPressed:explosionPressed || touch.explosionPressed, pausePressed:pausePressed || touch.pausePressed };
  }

  takeTouch(): InputState {
    let { moveX, moveZ, lightAttackPressed, heavyAttackPressed, jumpPressed, blockHeld, dodgePressed,
      explosionPressed, pausePressed } = idleInput;
    if (Math.hypot(this.touch.moveX, this.touch.moveZ) > 0.08) {
      moveX = this.touch.moveX;
      moveZ = this.touch.moveZ;
    }
    if (this.touch.lightPressed) lightAttackPressed = true;
    if (this.touch.heavyPressed) heavyAttackPressed = true;
    if (this.touch.jumpPressed) jumpPressed = true;
    if (this.touch.blockHeld) blockHeld = true;
    if (this.touch.dodgePressed) dodgePressed = true;
    if (this.touch.explosionPressed) explosionPressed = true;
    if (this.touch.pausePressed) pausePressed = true;

    this.touch.lightPressed = false;
    this.touch.heavyPressed = false;
    this.touch.jumpPressed = false;
    this.touch.dodgePressed = false;
    this.touch.explosionPressed = false;
    this.touch.pausePressed = false;

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    return {
      moveX,
      moveZ,
      lightAttackPressed,
      heavyAttackPressed,
      jumpPressed,
      blockHeld,
      dodgePressed,
      explosionPressed,
      pausePressed,
    };
  }

  private snapshotGamepadPrev(gp: Gamepad): void {
    this.prevGamepadButtons = gp.buttons.map((_, i) => buttonDown(gp, i));
    this.prevGamepadAxesDown = gp.axes.map((_, idx) => this.isTriggerAxisPressed(gp, idx));
  }
}
