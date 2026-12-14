import assert from 'node:assert/strict';
import test from 'node:test';
import { InputManager } from '../src/input/inputManager.ts';
import { PartyInput } from '../src/meat/partyInput.ts';
import { alternateButtons, gamepadMenuKey, resolvedBindings } from '../src/input/gamepadLayout.ts';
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

test('legacy hands keyboard events to PartyInput without consuming them or replaying keys on return', t => {
  const gp = pad('standard', 17);
  const legacy = manager(t, [gp]); // Its keydown listener runs first.
  const idle = legacy.pollFrame(.016, false);
  const key = (type, code, repeat = false) => {
    const event = Object.assign(new Event(type, { cancelable: true }), { code, repeat });
    window.dispatchEvent(event);
    return event;
  };
  key('keydown', 'KeyD');
  key('keydown', 'KeyL');
  key('keydown', 'KeyJ');
  const events = [];
  legacy.onMenuEvent(ev => events.push(ev.type));
  legacy.setGameplayInputEnabled(false);
  assert.equal(key('keydown', 'PageDown').defaultPrevented, false);

  const party = new PartyInput();
  t.after(() => party.dispose());
  gp.buttons[9].pressed = true;
  party.poll(true);
  assert.equal(party.keyboardSlot, undefined);
  key('keydown', 'Enter');
  party.poll(true);
  assert.equal(party.keyboardSlot, 2);
  key('keydown', 'ArrowLeft');
  assert.equal(party.poll(false).inputs[party.keyboardSlot].x, -1);
  assert.deepEqual(legacy.pollFrame(.016, false), idle);
  assert.deepEqual(legacy.pollFrame(.016, true), idle);
  assert.deepEqual(events, []);

  party.dispose();
  assert.equal(party.keyboardSlot, undefined);
  legacy.setGameplayInputEnabled(true);
  key('keydown', 'Enter', true);
  key('keydown', 'ArrowLeft', true);
  assert.deepEqual(legacy.pollFrame(.016, false), idle);
  assert.deepEqual(events, []);
  key('keyup', 'Enter');
  key('keydown', 'Enter');
  legacy.setGameplayInputEnabled(true); // Repeated calls must preserve fresh edges.
  assert.deepEqual(events, ['confirm']);
  assert.equal(legacy.pollFrame(.016, false).explosionPressed, true);
});

test('legacy restores against current pad and touch state even if no controller was polled during the handoff', t => {
  const first = pad('standard', 17), second = pad('standard', 17, 1);
  const pads = [];
  const legacy = manager(t, pads);
  legacy.setGamepadConfig('auto', { xbox: { block: 102 } });
  const idle = legacy.pollFrame(.016, false);
  const events = [];
  legacy.onMenuEvent(ev => events.push(ev.type));
  legacy.setGameplayInputEnabled(false);
  pads.push(first, second);
  first.axes[0] = -1;
  first.buttons[0].pressed = first.buttons[5].pressed = first.buttons[9].pressed = true;
  second.buttons[1].pressed = second.buttons[15].pressed = true;
  Object.assign(legacy.touch, { moveX: 1, jumpPressed: true, blockHeld: true });
  second.axes[2] = 1;
  legacy.setGameplayInputEnabled(true);
  assert.deepEqual(legacy.pollFrame(.016, true), idle);
  assert.deepEqual(legacy.pollFrame(.016, false), idle);
  first.buttons[2].pressed = true;
  assert.equal(legacy.pollFrame(.016, false).lightAttackPressed, true);
  first.connected = false; // The second pad also held its buttons before restoration.
  assert.deepEqual(legacy.pollFrame(.32, true), idle);
  assert.deepEqual(legacy.pollFrame(.016, false), idle);
  assert.deepEqual(events, []);
  second.buttons[1].pressed = second.buttons[15].pressed = false;
  legacy.pollFrame(.016, true);
  second.buttons[1].pressed = true;
  legacy.pollFrame(.016, true);
  assert.deepEqual(events, ['back']);
});

test('a secondary stick and held button cannot claim the level map after the workshop', t => {
  const lead = pad('standard', 17), partner = pad('standard', 17, 2);
  const input = manager(t, [lead, partner]);
  const events = [];
  input.onMenuEvent(ev => events.push(ev.type));
  const poll = () => input.pollFrame(.016, 'level-select');
  input.setGameplayInputEnabled(false);
  partner.axes[1] = -1;
  partner.buttons[0].pressed = true;
  lead.buttons[1].pressed = true; // Back to the level map
  input.setGameplayInputEnabled(true);
  poll();
  lead.buttons[1].pressed = false;
  poll();
  lead.buttons[14].pressed = true;
  poll();
  lead.buttons[14].pressed = false;
  poll();
  lead.buttons[0].pressed = true;
  poll();
  assert.deepEqual(events, ['left', 'confirm']);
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
    const faceActions = profile === '8bitdo_raw'
      ? [[0, 'jumpPressed'], [1, 'heavyAttackPressed'], [3, 'lightAttackPressed'], [4, 'explosionPressed']]
      : [[south, 'jumpPressed'], [east, 'heavyAttackPressed'], [west, 'lightAttackPressed'], [north, 'explosionPressed']];
    for (const [index, action] of faceActions) {
      const result = frame(index, false);
      for (const [, other] of faceActions) assert.equal(result[other], action === other);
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

    input.setGamepadConfig('auto', {});
    frame(south, 'weapon-select');
    frame(east, 'weapon-select');
    input.setGamepadConfig('auto', {}, { [gamepadMenuKey(gp)]: true });
    frame(east, true);
    frame(south, true);
    frame(east, 'weapon-select');
    frame(south, 'weapon-select'); // Jump on the old Confirm button must not override Back.
    assert.deepEqual(events.slice(4), ['confirm', 'back', 'confirm', 'back', 'confirm', 'back']);
    for (const [index, action] of faceActions) assert.equal(frame(index, false)[action], true);
  });
}

test('menu swaps follow the controller model across reconnects and leave another model on the same layout alone', t => {
  const pro = Object.assign(pad('standard', 17), { id: '8BitDo Pro 3' });
  const ultimate = Object.assign(pad('standard', 17, 1), { id: '8BitDo Ultimate 3C+' });
  let stored = null;
  temporaryGlobal(t, 'localStorage', { getItem: () => stored, setItem: (_, value) => { stored = value; } });
  const save = new SaveManager();
  assert.deepEqual(save.getData().gamepadMenuSwaps, {});
  save.setGamepadMenuSwap(gamepadMenuKey(ultimate), true);
  save.resetProgress();
  const restored = new SaveManager();
  const swaps = restored.getData().gamepadMenuSwaps;
  const pads = [pro, null, { ...ultimate, index: 2 }];
  const input = manager(t, pads);
  input.setGamepadConfig('auto', {}, swaps);
  assert.deepEqual(input.menuControllers().map(pad => pad.name), [pro.id, ultimate.id]);
  const events = [];
  input.onMenuEvent(event => events.push(event.type));
  for (const [controller, button] of [[pads[2], 1], [pro, 0], [pads[2], 0], [pro, 1]]) {
    controller.buttons[button].pressed = true;
    input.pollFrame(.016, true);
    controller.buttons[button].pressed = false;
    input.pollFrame(.016, true);
  }
  assert.deepEqual(events, ['confirm', 'confirm', 'back', 'back']);
  restored.resetKeys();
  assert.deepEqual(new SaveManager().getData().gamepadMenuSwaps, {});
});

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
  raw.buttons[3].pressed = true;
  assert.equal(input.pollFrame(.016, false).lightAttackPressed, true);
  input.setGamepadConfig('auto', {});
  assert.equal(input.getConnectedGamepadDetails().mapping, 'standard');
  assert.equal(input.pollFrame(.016, false).lightAttackPressed, false);
});

test('a manual raw preset falls back to standard indices when only a standard controller is present', t => {
  const gp = pad('standard', 17);
  const input = manager(t, [gp]);
  input.setGamepadConfig('8bitdo_raw', {});
  gp.buttons[2].pressed = true;
  assert.equal(input.getGamepadProfile(), 'xbox');
  assert.equal(input.pollFrame(.016, false).lightAttackPressed, true);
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
  save.setGamepadBinding('8bitdo_raw', 'heavy', 0);
  const binds = resolvedBindings('8bitdo_raw', new SaveManager().getData().gamepadOverrides);
  assert.equal(binds.heavy, 0);
  assert.equal(binds.jump, 1);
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

test('switching raw defaults preserves explicit old remaps without two actions sharing a button', t => {
  let stored = JSON.stringify({ gamepadOverrides: { '8bitdo_raw': { light: 0, heavy: 4 } } });
  temporaryGlobal(t, 'localStorage', { getItem: () => stored, setItem: (_, value) => { stored = value; } });
  const save = new SaveManager();
  const binds = resolvedBindings('8bitdo_raw', save.getData().gamepadOverrides);
  assert.equal(binds.light, 0);
  assert.equal(binds.heavy, 4);
  assert.equal(new Set(Object.values(binds)).size, Object.keys(binds).length);
  save.setGamepadBinding('8bitdo_raw', 'light', binds.jump);
  const updated = resolvedBindings('8bitdo_raw', new SaveManager().getData().gamepadOverrides);
  assert.equal(updated.jump, 0);
  assert.equal(updated.light, binds.jump);
  assert.equal(updated.explosion, binds.explosion);
});
