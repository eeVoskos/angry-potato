import { alternateButtons, decodeHat, defaultBindings, detectProfile, formatGamepadButton, physicalButtons, preferredPad, resolvedBindings } from './gamepadLayout.ts';
import type {
  ControlScheme,
  EffectiveControlScheme,
  GamepadBindings,
  GamepadLayoutPreset,
  GamepadOverrides,
  GamepadProfile,
  GamepadAction,
  InputState,
  MenuInputEvent,
  ScreenId,
} from '../types';

export interface TouchInputBridge {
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

export class InputManager {
  private preference: ControlScheme = 'auto';
  private gamepadPreset: GamepadLayoutPreset;
  private overrides: GamepadOverrides;
  private detectedProfile: GamepadProfile = 'xbox';
  private activeIndex: number | null = null;
  private bindings = defaultBindings('xbox');
  private alternates: Partial<GamepadBindings> = {};

  private detectedTouch = false;
  private connectedGamepadName: string | null = null;
  private connectedGamepadRawId: string | null = null;
  private connectedGamepadMapping: string | null = null;
  private lastActiveScheme: EffectiveControlScheme | null = null;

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

  public readonly touch: TouchInputBridge = {
    moveX: 0,
    moveZ: 0,
    lightPressed: false,
    heavyPressed: false,
    jumpPressed: false,
    blockHeld: false,
    dodgePressed: false,
    explosionPressed: false,
    pausePressed: false,
  };

  constructor(
    initialPreference: ControlScheme = 'auto',
    initialPreset: GamepadLayoutPreset = 'auto',
    overrides: GamepadOverrides = {}
  ) {
    this.preference = initialPreference;
    this.gamepadPreset = initialPreset;
    this.overrides = overrides;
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
      const target = e.target as HTMLElement | null;
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'PageUp', 'PageDown'].includes(e.code) &&
        (target?.tagName !== 'INPUT' || (target as HTMLInputElement).type === 'range')
      ) {
        e.preventDefault();
      }
      if (!this.keysDown.has(e.code)) {
        this.keysJustPressed.add(e.code);
        this.emitKeyboardMenuEvent(e.code);
      }
      this.keysDown.add(e.code);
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

  private emitKeyboardMenuEvent(code: string): void {
    if (code === 'PageUp') this.emitMenu({ type: 'prevTab', source: 'keyboard' });
    else if (code === 'PageDown') this.emitMenu({ type: 'nextTab', source: 'keyboard' });
    else if (code === 'ArrowUp' || code === 'KeyW') this.emitMenu({ type: 'up', source: 'keyboard' });
    else if (code === 'ArrowDown' || code === 'KeyS') this.emitMenu({ type: 'down', source: 'keyboard' });
    else if (code === 'ArrowLeft' || code === 'KeyA') this.emitMenu({ type: 'left', source: 'keyboard' });
    else if (code === 'ArrowRight' || code === 'KeyD') this.emitMenu({ type: 'right', source: 'keyboard' });
    else if (code === 'Enter' || code === 'Space' || code === 'KeyJ') {
      this.emitMenu({ type: 'confirm', source: 'keyboard' });
    } else if (code === 'Escape' || code === 'Backspace' || code === 'KeyK') {
      this.emitMenu({ type: 'back', source: 'keyboard' });
    }
  }

  private formatGamepadName(rawId: string): string {
    if (!rawId) return 'Gamepad';
    if (/8bitdo|2dc8/i.test(rawId)) return '8BitDo Controller';
    if (/xbox/i.test(rawId)) return 'Xbox Controller';
    if (/dualsense|dualshock|playstation|wireless controller/i.test(rawId)) return 'PlayStation Controller';
    if (/pro controller|nintendo/i.test(rawId)) return 'Nintendo Controller';
    return rawId.replace(/\s*\([^)]*\)\s*/g, '').slice(0, 26) || 'Gamepad';
  }

  private getPrimaryGamepad(): Gamepad | null {
    try {
      return preferredPad(navigator.getGamepads?.() ?? [], this.activeIndex, this.gamepadPreset);
    } catch {
      return null;
    }
  }

  private scanGamepads(): void {
    const gp = this.getPrimaryGamepad();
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

  clearMenuKeypresses(): void {
    // Escape dismissing the pause menu must not pause the next gameplay frame.
    this.keysJustPressed.clear();
  }

  setGamepadConfig(preset: GamepadLayoutPreset, overrides: GamepadOverrides): void {
    this.gamepadPreset = preset;
    this.overrides = overrides;
    this.scanGamepads();
    this.notifySchemeChange();
  }

  private resolveBindings(): void {
    const profile = this.getGamepadProfile();
    this.bindings = resolvedBindings(profile, this.overrides);
    this.alternates = alternateButtons(profile, this.bindings, this.overrides);
  }

  getGamepadProfile(): GamepadProfile {
    return this.gamepadPreset === 'auto' ? this.detectedProfile : this.gamepadPreset;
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
    if (!gp) return 'No controller detected — press any button on your 8BitDo to wake it.';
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
    return `ID: "${gp.id}" | mapping: "${gp.mapping || 'raw'}" | last: ${last} | buttons pressed: ${
      activeBtns.length ? activeBtns.join(', ') : 'none'
    }${activeAxes.length ? ` | axes: ${activeAxes.join(', ')}` : ''}`;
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

  private isTriggerAxisPressed(gp: Gamepad, axisIdx: number): boolean {
    const val = gp.axes[axisIdx];
    if (typeof val !== 'number') return false;
    const rest = this.axisRestValues[axisIdx] ?? -1;
    // Analog trigger resting near -1 pulls toward +1; resting near 0 pulls past +0.45
    if (rest < -0.5) return val > -0.25;
    return val > 0.45;
  }

  private isBindingDown(gp: Gamepad, idx: number): boolean {
    if (idx >= 100) {
      return this.isTriggerAxisPressed(gp, idx - 100);
    }
    const b = gp.buttons[idx];
    if (!b) return false;
    // Responsive threshold for analog LT/RT (6 & 7) and crisp threshold for digital buttons
    const threshold = idx === 6 || idx === 7 ? 0.22 : 0.4;
    return b.pressed || b.value > threshold;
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
    let moveX = 0;
    let moveZ = 0;
    // Set iteration is in press order. Rolling from D to A should turn left
    // on keydown, even if the right-hand key hasn't been released yet.
    for (const code of this.keysDown) {
      if (code === 'ArrowLeft' || code === 'KeyA') moveX = -1;
      if (code === 'ArrowRight' || code === 'KeyD') moveX = 1;
    }
    if (this.keysDown.has('ArrowUp') || this.keysDown.has('KeyW')) moveZ -= 1;
    if (this.keysDown.has('ArrowDown') || this.keysDown.has('KeyS')) moveZ += 1;

    let lightAttackPressed =
      this.keysJustPressed.has('KeyJ') || this.keysJustPressed.has('KeyZ');
    let heavyAttackPressed =
      this.keysJustPressed.has('KeyK') || this.keysJustPressed.has('KeyX');
    let jumpPressed = this.keysJustPressed.has('Space') || this.keysJustPressed.has('KeyI');
    let blockHeld = this.keysDown.has('KeyL');
    let dodgePressed =
      this.keysJustPressed.has('ShiftLeft') ||
      this.keysJustPressed.has('ShiftRight') ||
      this.keysJustPressed.has('KeyC');
    let explosionPressed =
      this.keysJustPressed.has('KeyE') ||
      this.keysJustPressed.has('KeyQ') ||
      this.keysJustPressed.has('KeyU') ||
      this.keysJustPressed.has('Enter');
    let pausePressed = this.keysJustPressed.has('Escape') || this.keysJustPressed.has('KeyP');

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
          return {
            moveX: 0,
            moveZ: 0,
            lightAttackPressed: false,
            heavyAttackPressed: false,
            jumpPressed: false,
            blockHeld: false,
            dodgePressed: false,
            explosionPressed: false,
            pausePressed: false,
          };
        }
      }

      const deadzone = 0.24;
      let gx = Math.abs(gp.axes[0] ?? 0) > deadzone ? gp.axes[0] : 0;
      let gy = Math.abs(gp.axes[1] ?? 0) > deadzone ? gp.axes[1] : 0;

      // D-Pad standard buttons (12..15)
      if (gp.buttons[14]?.pressed) gx = -1;
      if (gp.buttons[15]?.pressed) gx = 1;
      if (gp.buttons[12]?.pressed) gy = -1;
      if (gp.buttons[13]?.pressed) gy = 1;

      // Non-standard 8BitDo macOS D-Pad POV hat on axes[9] or axes[6]/axes[7]
      if (gx === 0 && gy === 0 && gp.mapping !== 'standard') {
        if (gp.axes.length >= 10) {
          [gx, gy] = decodeHat(gp.axes[9]);
        } else if (gp.axes.length >= 8) {
          const ax6 = gp.axes[6] ?? 0;
          const ax7 = gp.axes[7] ?? 0;
          if (Math.abs(ax6) > 0.5) gx = Math.sign(ax6);
          if (Math.abs(ax7) > 0.5) gy = Math.sign(ax7);
        }
      }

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
        const confirmButtons = workshop ? [menu.south, menu.start, b.jump] : [menu.south, menu.start];
        if (confirmButtons.some(index => this.isBindingJustPressed(gp, index))) {
          this.emitMenu({ type: 'confirm', source: 'gamepad' });
        } else if (this.isBindingJustPressed(gp, menu.lb)) {
          this.emitMenu({ type: 'prevTab', source: 'gamepad' });
        } else if (this.isBindingJustPressed(gp, menu.rb)) {
          this.emitMenu({ type: 'nextTab', source: 'gamepad' });
        } else if (this.isBindingJustPressed(gp, menu.east) || this.isBindingJustPressed(gp, menu.select)) {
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

    // 3. Touch controls merge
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
    this.keysJustPressed.clear();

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
    this.prevGamepadButtons = gp.buttons.map((b, idx) => {
      const threshold = idx === 6 || idx === 7 ? 0.22 : 0.4;
      return b.pressed || b.value > threshold;
    });
    this.prevGamepadAxesDown = gp.axes.map((_, idx) => this.isTriggerAxisPressed(gp, idx));
  }
}
