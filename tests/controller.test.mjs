import assert from 'node:assert/strict';
import test from 'node:test';
import { InputManager } from '../src/input/inputManager.ts';
import { alternateButtons, resolvedBindings } from '../src/input/gamepadLayout.ts';
import { SaveManager } from '../src/storage/saveManager.ts';

function temporaryGlobal(t, name, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, value });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, name, previous);
    else delete globalThis[name];
  });
}

function pad(mapping, count, index = 0) {
  return {
    id: '8BitDo (Vendor: 2dc8)', index, mapping, connected: true,
    buttons: Array.from({ length: count }, () => ({ pressed: false, value: 0 })),
    axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1.2857],
  };
}

function manager(t, pads) {
  temporaryGlobal(t, 'window', new EventTarget());
  temporaryGlobal(t, 'navigator', { getGamepads: () => pads, maxTouchPoints: 0, userAgent: '' });
  return new InputManager();
}

test('overlapping horizontal keys turn immediately and key repeat does not steal the turn', t => {
  const input = manager(t, []);
  function key(type, code) {
    window.dispatchEvent(Object.assign(new Event(type), { code }));
    return input.pollFrame(1 / 60, false);
  }
  assert.equal(key('keydown', 'KeyD').moveX, 1);
  assert.equal(key('keydown', 'KeyJ').lightAttackPressed, true);
  assert.equal(key('keydown', 'ArrowLeft').moveX, -1);
  assert.equal(key('keydown', 'KeyD').moveX, -1);
  assert.equal(key('keyup', 'ArrowLeft').moveX, 1);
  assert.equal(key('keyup', 'KeyD').moveX, 0);
});

for (const [profile, mapping, count, south, east, west, north, lb] of [
  ['xbox', 'standard', 17, 0, 1, 2, 3, 4],
  ['8bitdo_raw', '', 16, 1, 0, 4, 3, 6],
  ['8bitdo_compact', '', 12, 0, 1, 2, 3, 4],
]) {
  test(`${profile}: face actions, independent menu buttons and bumper edges`, t => {
    const gp = pad(mapping, count);
    const input = manager(t, [gp]);
    const events = [];
    input.onMenuEvent(ev => events.push(ev.type));
    const frame = (button, inMenu) => {
      gp.buttons[button].pressed = true;
      const result = input.pollFrame(.016, inMenu);
      input.pollFrame(.016, inMenu); // A held bumper must not repeat.
      gp.buttons[button].pressed = false;
      input.pollFrame(.016, inMenu);
      return result;
    };
    assert.equal(input.getGamepadProfile(), profile);
    for (const [index, action] of [[south,'jumpPressed'], [east,'heavyAttackPressed'], [west,'lightAttackPressed'], [north,'explosionPressed']]) {
      assert.equal(frame(index, false)[action], true);
    }
    assert.equal(frame(lb + 1, false).blockHeld, true);
    assert.equal(frame(lb, false).dodgePressed, true);
    assert.equal(frame(lb + 3, false).explosionPressed, true);
    input.setGamepadConfig('auto', { [profile]: { jump: north, explosion: south } });
    frame(south, true);
    frame(east, true);
    frame(lb + 1, true);
    frame(lb, true);
    assert.deepEqual(events, ['confirm', 'back', 'nextTab', 'prevTab']);
    let captured;
    input.startButtonCapture(index => { captured = index; });
    frame(lb + 1, true);
    assert.equal(captured, lb + 1);
    assert.equal(events.length, 4);
  });
}

test('a raw shadow cannot double-fire alongside its standard device; raw reconnect picks the right layout', t => {
  const shadow = pad('', 16), standard = pad('standard', 17, 1);
  const input = manager(t, [shadow, standard]);
  shadow.buttons[0].pressed = standard.buttons[0].pressed = true;
  const state = input.pollFrame(.016, false);
  assert.equal(state.jumpPressed, true);
  assert.equal(state.heavyAttackPressed, false);
  standard.connected = false;
  assert.equal(input.pollFrame(.016, false).heavyAttackPressed, false);
  assert.equal(input.getGamepadProfile(), '8bitdo_raw');
  shadow.buttons[0].pressed = false;
  shadow.axes[9] = 0;
  assert.equal(input.pollFrame(.016, false).moveZ, 0);
  shadow.axes[9] = -3 / 7;
  assert.equal(input.pollFrame(.016, false).moveX, 1);
});

test('a manual raw preset can select its matching descriptor, and Auto returns to standard', t => {
  const raw = pad('', 16), standard = pad('standard', 17, 1);
  const input = manager(t, [raw, standard]);
  input.setGamepadConfig('8bitdo_raw', {});
  assert.equal(input.getConnectedGamepadDetails().mapping, 'raw');
  raw.buttons[4].pressed = true;
  assert.equal(input.pollFrame(.016, false).lightAttackPressed, true);
  input.setGamepadConfig('auto', {});
  assert.equal(input.getConnectedGamepadDetails().mapping, 'standard');
  assert.equal(input.pollFrame(.016, false).lightAttackPressed, false);
});

test('workshop Yes selects once, even alongside a browse edge or repeat', t => {
  const gp = pad('standard', 17);
  const input = manager(t, [gp]);
  // Jump is on the west face button; the physical bottom button is also Yes.
  input.setGamepadConfig('auto', { xbox: { jump: 2 } });
  const events = [];
  input.onMenuEvent(ev => events.push(ev.type));
  const poll = dt => input.pollFrame(dt, 'weapon-select');
  gp.axes[0] = 1;
  gp.buttons[2].pressed = true;
  poll(.016);
  poll(.4);
  assert.deepEqual(events, ['confirm']);
  gp.buttons[2].pressed = false;
  gp.axes[0] = 0;
  poll(.016);
  gp.axes[0] = -1;
  poll(.016);
  gp.buttons[0].pressed = true;
  poll(.31);
  assert.deepEqual(events, ['confirm', 'left', 'confirm']);
});

test('old stock controls auto-detect; custom keys migrate, swap without collisions, and reset without resetting the game', t => {
  const original = {
    highestUnlockedLevel: 6, completedLevels: [1, 2], selectedControl: 'gamepad', endlessBestKills: 44,
    volumes: { master: .48, music: .63, sfx: .8 }, gamepadPreset: '8bitdo_raw',
    gamepadBindings: { light: 3, heavy: 4, jump: 0, block: 1, dodge: 8, explosion: 9, pause: 11 },
  };
  let stored = JSON.stringify(original);
  temporaryGlobal(t, 'localStorage', { getItem: () => stored, setItem: (_, value) => { stored = value; } });
  assert.equal(new SaveManager().getData().gamepadPreset, 'auto');
  original.gamepadBindings.light = 102;
  stored = JSON.stringify(original);
  const save = new SaveManager();
  assert.deepEqual(resolvedBindings('8bitdo_raw', save.getData().gamepadOverrides), original.gamepadBindings);
  save.resetKeys();
  save.setGamepadBinding('8bitdo_raw', 'heavy', 1);
  const binds = resolvedBindings('8bitdo_raw', new SaveManager().getData().gamepadOverrides);
  assert.equal(binds.heavy, 1);
  assert.equal(binds.jump, 0);
  save.setGamepadBinding('8bitdo_raw', 'light', 9);
  const overrides = save.getData().gamepadOverrides;
  assert.equal(alternateButtons('8bitdo_raw', resolvedBindings('8bitdo_raw', overrides), overrides).explosion, undefined);
  assert.equal(resolvedBindings('xbox', overrides).light, 2);
  save.resetKeys();
  const data = new SaveManager().getData();
  assert.equal(data.gamepadPreset, 'auto');
  assert.deepEqual(data.gamepadOverrides, {});
  for (const key of ['highestUnlockedLevel', 'completedLevels', 'selectedControl', 'endlessBestKills', 'volumes']) {
    assert.deepEqual(data[key], original[key]);
  }
});
