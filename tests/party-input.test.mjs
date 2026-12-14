import assert from 'node:assert/strict';
import test from 'node:test';
import { gamepadMenuKey } from '../src/input/gamepadLayout.ts';
import { PartyInput } from '../src/meat/partyInput.ts';

function pad(index, id = 'Xbox Controller', mapping = 'standard', count = 17) {
  return {
    index, id, mapping, connected: true, axes: [0, 0],
    buttons: Array.from({ length: count }, () => ({ pressed: false, value: 0 })),
  };
}

function press(controller, ...indices) {
  controller.buttons.forEach((b, i) => { b.pressed = indices.includes(i); });
}

function setup(t, pads = [], menuSwaps) {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true });
  for (const [name, value] of Object.entries({ window: win, document: doc, navigator: { getGamepads: () => pads } })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  }
  const input = new PartyInput([], menuSwaps);
  t.after(() => input.dispose());
  const key = (type, code, properties) => {
    const event = Object.assign(new Event(type, { cancelable: true }), { code }, properties);
    win.dispatchEvent(event);
    return event;
  };
  return {
    input, win, doc, poll: (allowJoin = true) => input.poll(allowJoin),
    down: (code, properties) => key('keydown', code, properties), up: code => key('keyup', code),
  };
}

const neutral = {
  x: 0, z: 0, light: false, heavy: false, jump: false, dodge: false, explosion: false, interact: false, block: false, pause: false,
};

test('keyboard drop-in during travel consumes the first bound key and any held actions', t => {
  const { poll, down, up } = setup(t);
  down('KeyT');
  down('KeyW', { metaKey: true });
  assert.deepEqual(poll().seats, []);
  down('KeyL');
  assert.deepEqual(poll(false).seats, []);
  assert.deepEqual(poll().seats, []);
  down('Enter');
  up('Enter'); // shorter than one poll
  const join = poll();
  assert.deepEqual(join.seats, [{ slot: 1, connected: true, label: 'Keyboard' }]);
  assert.deepEqual(join.inputs[1], neutral);
  assert.equal(join.confirm, false);
  down('KeyL', { repeat: true });
  assert.equal(poll().inputs[1].block, false);
  up('KeyL');
  down('Enter');
  assert.equal(poll().confirm, true);
  assert.equal(poll().confirm, false);
  down('Escape');
  const back = poll();
  assert.equal(back.back, true);
  assert.equal(back.inputs[1].pause, true);
  assert.equal(poll().inputs[1].pause, false);
});

test('explicit keyboard button works solo when gamepads are unavailable; bindings distinguish taps and holds', t => {
  const { input, win, poll, down, up } = setup(t);
  navigator.getGamepads = () => { throw new Error('Gamepad API denied'); };
  win.closest = selector => selector.includes('button') ? win : null;
  assert.equal(down('Enter').defaultPrevented, false); // preserve native keyboard activation of the UI button
  assert.equal(down('Space').defaultPrevented, false);
  assert.deepEqual(poll().seats, []);
  input.addKeyboard();
  input.addKeyboard();
  delete win.closest;
  assert.deepEqual(poll(false).seats.map(s => s.slot), [1]);
  down('KeyD');
  down('ArrowLeft');
  down('KeyW');
  for (const code of ['KeyJ', 'KeyK', 'Space', 'ShiftRight', 'KeyL', 'KeyE', 'KeyF']) down(code);
  const frame = poll(false);
  assert.deepEqual(frame.inputs[1], {
    x: -1 / Math.sqrt(2), z: -1 / Math.sqrt(2), light: true, heavy: true, jump: true, dodge: true,
    explosion: true, block: true, interact: true, pause: false,
  });
  assert.equal(frame.confirm, true);
  assert.equal(frame.back, true);
  up('ArrowLeft');
  up('KeyW');
  assert.deepEqual(poll(false).inputs[1], { ...neutral, x: 1, block: true, interact: true });
  up('KeyL');
  up('KeyE');
  up('KeyF');
  down('ShiftLeft');
  assert.deepEqual(poll(false).inputs[1], { ...neutral, x: 1, dodge: true });
});

test('all Waterpark combat aliases work; only block and co-op revive are held actions', t => {
  const { input, poll, down, up } = setup(t);
  input.addKeyboard();
  for (const [action, aliases] of Object.entries({
    light: ['KeyJ', 'KeyZ'], heavy: ['KeyK', 'KeyX'], jump: ['Space', 'KeyI'],
    dodge: ['ShiftLeft', 'ShiftRight', 'KeyC'], explosion: ['KeyE', 'KeyQ', 'KeyU', 'Enter'],
    pause: ['Escape', 'KeyP'], block: ['KeyL'], interact: ['KeyF'],
  })) {
    for (const code of aliases) {
      assert.equal(down(code).defaultPrevented, true, code);
      assert.deepEqual(poll(false).inputs[1], { ...neutral, [action]: true }, code);
      down(code, { repeat: true });
      const held = action === 'block' || action === 'interact';
      assert.deepEqual(poll(false).inputs[1], { ...neutral, [action]: held }, `${code} held`);
      up(code);
      assert.deepEqual(poll(false).inputs[1], neutral, `${code} released`);
    }
  }
});

test('WASD and arrows use the latest horizontal press and cancel opposing vertical keys', t => {
  const { input, poll, down, up } = setup(t);
  input.addKeyboard();
  down('KeyA'); down('ArrowRight'); down('KeyA', { repeat: true });
  assert.deepEqual(poll(false).inputs[1], { ...neutral, x: 1 });
  up('ArrowRight');
  down('KeyS'); down('ArrowDown'); down('ArrowUp');
  assert.deepEqual(poll(false).inputs[1], { ...neutral, x: -1 });
  up('KeyS'); up('ArrowDown');
  assert.deepEqual(poll(false).inputs[1], { ...neutral, x: -1 / Math.sqrt(2), z: -1 / Math.sqrt(2) });
});

test('lead keyboard menus use Waterpark confirm/back edges; controls outside the party menu retain native activation', t => {
  const { input, win, poll, down, up } = setup(t);
  input.addKeyboard();
  for (const [intent, aliases] of Object.entries({ confirm: ['Enter', 'Space', 'KeyJ'], back: ['Escape', 'Backspace', 'KeyK'] })) {
    for (const code of aliases) {
      down(code);
      up(code); // tap between polls
      assert.equal(poll()[intent], true, code);
      assert.equal(poll()[intent], false, code);
    }
  }
  win.closest = selector => selector.includes('summary') ? win : null;
  for (const code of ['Enter', 'Space']) {
    assert.equal(down(code).defaultPrevented, false);
    const frame = poll();
    assert.equal(frame.confirm, false);
    assert.deepEqual(frame.inputs[1], neutral);
  }
});

test('four identical controllers join on Start with independent edges, no phantom keyboard or fifth seat', t => {
  const pads = [pad(5), pad(2), pad(7), pad(0), pad(9)];
  const { poll, input, down } = setup(t, pads);
  assert.deepEqual(poll().seats, []);
  for (const p of pads) press(p, 9, 0, 1, 3, 5, 7);
  const joined = poll();
  assert.deepEqual(joined.seats.map(s => s.slot), [1, 2, 3, 4]);
  assert.equal(joined.confirm, false);
  assert.equal(joined.back, false);
  for (const controls of Object.values(joined.inputs)) assert.deepEqual(controls, neutral);
  input.addKeyboard();
  down('Enter');
  const held = poll();
  assert.equal(held.seats.some(s => s.label === 'Keyboard'), false);
  for (const controls of Object.values(held.inputs)) assert.deepEqual(controls, neutral);

  for (const p of pads) press(p);
  poll();
  const lead = pads[3], second = pads[1];
  press(second, 0, 1, 2, 3, 4, 5, 7, 9, 15);
  const other = poll(false);
  assert.equal(other.confirm, false);
  assert.equal(other.back, false);
  assert.deepEqual(other.inputs[1], neutral);
  assert.deepEqual(other.inputs[2], {
    x: 1, z: 0, light: true, heavy: true, jump: true, dodge: true, explosion: true, interact: true, block: true, pause: true,
  });
  press(lead, 0, 1, 2);
  const both = poll(false);
  assert.equal(both.confirm, true);
  assert.equal(both.back, true);
  assert.equal(both.inputs[1].light, true);
  assert.deepEqual(both.inputs[2], { ...neutral, x: 1, block: true, interact: true });
  assert.equal(poll(false).confirm, false);
});

test('keyboard can take a later slot, with three controllers and no non-lead keyboard menu edges', t => {
  const pads = [pad(0), pad(1), pad(2), pad(3)];
  const { poll, down } = setup(t, pads);
  press(pads[0], 9);
  poll();
  down('KeyJ');
  assert.deepEqual(poll().seats.map(s => s.label), ['Xbox Controller', 'Keyboard']);
  for (const p of pads) press(p, 9);
  down('Enter');
  down('Escape');
  const frame = poll();
  assert.equal(frame.confirm, false);
  assert.equal(frame.back, false);
  assert.equal(frame.inputs[2].pause, true);
  assert.deepEqual(frame.seats.map(s => s.label), ['Xbox Controller', 'Keyboard', 'Xbox Controller', 'Xbox Controller']);
});

test('8BitDo shadow Start presses pair one-to-one; a separate same-model raw pad can join independently', t => {
  const id = '8BitDo (Vendor: 2dc8 Product: 6006)';
  const raw = pad(0, id, '', 16), raw2 = pad(1, id, '', 16), extra = pad(2, id, '', 16);
  const std = pad(3, id), std2 = pad(4, id);
  const { poll } = setup(t, [raw, raw2, extra, std, std2]);
  press(raw, 11); press(std, 9);
  press(raw2, 11); press(std2, 9);
  assert.equal(poll().seats.length, 2);
  for (const p of [raw, raw2, std, std2]) press(p);
  poll();
  press(std, 0); press(raw, 0); // raw East must not leak into standard South
  press(extra, 11, 7);
  const joined = poll();
  assert.equal(joined.confirm, true);
  assert.equal(joined.back, false);
  assert.equal(joined.seats.length, 3);
  assert.deepEqual(joined.inputs[3], neutral);
  press(extra, 1, 0, 3, 4, 6, 7, 9);
  extra.axes = [0, 0, 0, 0, 0, 0, 0, 0, 0, -3 / 7];
  const frame = poll(false);
  assert.deepEqual(frame.inputs[3], {
    x: 1, z: 0, light: true, heavy: true, jump: true, dodge: true, explosion: true, interact: true, block: false, pause: false,
  }); // RB held since join is still consumed.
});

test('a delayed standard descriptor does not double-count a seated raw controller holding Start', t => {
  const raw = pad(1, '8BitDo', '', 16);
  const pads = [null, raw];
  const { poll } = setup(t, pads);
  press(raw, 11);
  poll();
  pads[0] = pad(0, 'Xbox 360 Controller (XInput STANDARD GAMEPAD)');
  press(pads[0], 9);
  assert.equal(poll().seats.length, 1);
  press(raw, 1);
  assert.equal(poll().confirm, true);
});

test('a known raw/standard alias can reclaim the same reservation when only one descriptor returns', t => {
  const raw = pad(0, '8BitDo Pro', '', 12);
  const standard = pad(1, 'Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)');
  const pads = [raw, standard];
  const { poll } = setup(t, pads);
  press(raw, 9); press(standard, 9);
  assert.deepEqual(poll().seats, [{ slot: 1, connected: true, label: 'Xbox 360 Controller' }]);
  raw.connected = standard.connected = false;
  assert.equal(poll(false).seats[0].connected, false);
  const compact = pad(3, raw.id, '', 12);
  pads.push(compact);
  press(compact, 0);
  assert.equal(poll(false).seats[0].connected, false);
  press(compact, 9);
  assert.deepEqual(poll(false).seats, [{ slot: 1, connected: true, label: raw.id }]);
  press(compact, 0, 3, 5);
  compact.axes = [0.1, -0.08, 0, 0, 0, 0, -1, 1];
  const frame = poll(false);
  assert.equal(frame.confirm, true);
  assert.deepEqual(frame.inputs[1], {
    ...neutral, jump: true, explosion: true, interact: true, block: true, x: -1 / Math.sqrt(2), z: 1 / Math.sqrt(2),
  });
});

test('unplug reserves the slot; only Start from the same model can reclaim it, including at a new index mid-fight', t => {
  const a = pad(0, 'A'), b = pad(1, 'B');
  const pads = [a, b];
  const { poll, input } = setup(t, pads);
  press(a, 9); press(b, 9);
  poll();
  pads[0] = pad(0, 'Other');
  press(pads[0], 9);
  press(b, 0);
  const away = poll(false);
  assert.deepEqual(away.seats, [{ slot: 1, label: 'A', connected: false }, { slot: 2, label: 'B', connected: true }]);
  assert.equal(away.inputs[1], undefined);
  assert.equal(away.confirm, true); // lowest connected slot can still use the menus
  assert.deepEqual(poll().seats, away.seats); // holding Start across the lobby transition doesn't join
  pads.push(pad(6, 'A'));
  press(pads[2], 0);
  assert.equal(poll(false).seats[0].connected, false);
  press(pads[2], 0, 9);
  const reclaimed = poll(false);
  assert.equal(reclaimed.seats[0].connected, true);
  assert.equal(reclaimed.confirm, false);
  assert.deepEqual(reclaimed.inputs[1], neutral);
  assert.deepEqual(poll(false).inputs[1], neutral);
  pads[2].connected = false;
  poll(false);
  input.removeDisconnected();
  assert.deepEqual(poll().seats.map(s => s.slot), [2]);
  input.addKeyboard();
  assert.deepEqual(poll().seats.map(s => [s.slot, s.label]), [[1, 'Keyboard'], [2, 'B']]);
});

test('identical returning pads prefer their old index before a changed index takes the remaining reservation', t => {
  const first = pad(3), second = pad(8);
  const pads = [first, second];
  const { poll, win } = setup(t, pads);
  press(first, 9); press(second, 9);
  poll();
  for (const gamepad of pads) win.dispatchEvent(Object.assign(new Event('gamepaddisconnected'), { gamepad }));
  pads[0] = pad(1);
  pads[1] = pad(3); // Same index, same model, unplugged between polls.
  assert.deepEqual(poll(false).seats.map(s => s.connected), [false, false]);
  press(pads[0], 9); press(pads[1], 9);
  assert.deepEqual(poll(false).seats.map(s => s.connected), [true, true]);
  press(pads[1], 2);
  const frame = poll(false);
  assert.equal(frame.inputs[1].light, true);
  assert.equal(frame.inputs[2].light, false);
});

test('Start held across unplug and replug does not automatically reclaim a seat', t => {
  const original = pad(0);
  const pads = [original];
  const { poll } = setup(t, pads);
  press(original, 9);
  poll();
  original.connected = false;
  poll(false);
  const replacement = pad(6);
  pads.push(replacement);
  press(replacement, 9);
  assert.equal(poll(false).seats[0].connected, false);
  assert.equal(poll(false).seats[0].connected, false);
  press(replacement);
  poll(false);
  press(replacement, 9);
  const reclaimed = poll(false);
  assert.equal(reclaimed.seats[0].connected, true);
  assert.deepEqual(reclaimed.inputs[1], neutral);
});

test('blur and hidden tabs clear keyboard state, suppress held pad buttons on return, and dispose detaches listeners', t => {
  const lead = pad(0), other = pad(1);
  const { input, win, doc, poll, down } = setup(t, [lead, other]);
  press(lead, 9);
  poll();
  input.addKeyboard();
  down('KeyD'); down('KeyJ');
  win.dispatchEvent(new Event('blur'));
  press(lead, 0, 3, 5);
  press(other, 9);
  down('Escape');
  assert.deepEqual(poll().inputs, { 1: neutral, 2: neutral });
  win.dispatchEvent(new Event('focus'));
  assert.deepEqual(poll().inputs, { 1: neutral, 2: neutral });
  assert.deepEqual(poll().inputs, { 1: neutral, 2: neutral });
  press(lead); press(other); poll();
  press(lead, 0, 3); press(other, 9);
  const resumed = poll();
  assert.equal(resumed.confirm, true);
  assert.equal(resumed.inputs[1].interact, true);
  assert.equal(resumed.seats.length, 3);
  down('KeyE');
  doc.hidden = true;
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(poll().inputs[2], neutral);
  doc.hidden = false;
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(poll().inputs[1], neutral);
  assert.deepEqual(poll().inputs[2], neutral);
  input.dispose();
  input.addKeyboard();
  assert.equal(down('Space').defaultPrevented, false);
  assert.deepEqual(poll(), { inputs: {}, seats: [], confirm: false, back: false, directions: {}, keyboardConfirm: false, confirms: {}, backs: {} });
});

test('unseated workshop navigation works without joining, including Back and a focused Join button', t => {
  const controller = pad(0);
  const { input, down, up, win } = setup(t, [controller]);
  const workshop = () => input.poll(true, true);
  press(controller, 1);
  assert.equal(workshop().back, true);
  assert.equal(workshop().back, false);
  down('ArrowUp'); up('ArrowUp');
  let frame = workshop();
  assert.equal(frame.direction, 'up');
  assert.deepEqual(frame.seats, []);
  down('Escape'); up('Escape');
  assert.equal(workshop().back, true);
  win.closest = selector => selector === '[data-choice]' || selector.includes('button') ? win : null;
  assert.equal(down('Enter').defaultPrevented, true);
  frame = workshop();
  assert.equal(frame.keyboardConfirm, true);
  assert.deepEqual(frame.seats, []);
  input.addKeyboard(); // activating the Join button
  down('Enter', { repeat: true });
  assert.equal(workshop().confirm, false);
  up('Enter'); down('Enter');
  assert.equal(workshop().confirm, true);
  assert.equal(workshop().confirm, false);
});

test('a swapped raw controller uses its own Confirm and Back in the party menus', t => {
  const ultimate = pad(0, '8BitDo Ultimate 3C+', '', 16);
  const pro = pad(1, '8BitDo Pro 3');
  const { input } = setup(t, [ultimate, pro], () => ({ [gamepadMenuKey(ultimate)]: true }));
  press(ultimate, 1);
  assert.equal(input.poll(true, true).back, true);
  assert.deepEqual(input.snapshot(), []);
  press(ultimate, 0); // Raw right face button now joins. Consume the press.
  assert.equal(input.poll(true, true).confirm, false);
  assert.equal(input.snapshot()[0].pad.id, ultimate.id);
  press(ultimate);
  press(pro, 0);
  assert.deepEqual(input.poll(true, true).confirms, { 1: false, 2: false });
  press(pro);
  input.poll(true, true);

  press(ultimate, 0);
  press(pro, 1);
  let frame = input.poll(true, true);
  assert.deepEqual(frame.confirms, { 1: true, 2: false });
  assert.deepEqual(frame.backs, { 1: false, 2: true });
  assert.equal(frame.inputs[1].jump, true);
  press(ultimate, 1);
  press(pro, 0);
  frame = input.poll(false); // The same mapping is used in Meat Hunt's camp menus.
  assert.equal(frame.back, true);
  assert.equal(frame.confirms[2], true);
  assert.equal(frame.inputs[1].heavy, true);
});

test('a mixed party uses the selected raw controller’s combat remaps and keeps the standard controller’s layout', t => {
  const raw = pad(0, '8BitDo Ultimate 3C+ (Vendor: 2dc8 Product: 6002)', '', 16);
  const standard = pad(1, '8BitDo Pro 3 (Vendor: 2dc8 Product: 6001)');
  const { input } = setup(t, [raw, standard]);
  input.claimLead(0);
  const config = { gamepadPreset: '8bitdo_raw', gamepadOverrides: { '8bitdo_raw': { explosion: 6, dodge: 4 } } };
  press(standard, 9);
  input.poll(true, false, config);
  press(raw, 3, 0);
  press(standard, 2, 0);
  const frame = input.poll(false, false, config);
  assert.deepEqual(frame.inputs, { 1: { ...neutral, light: true, jump: true, interact: true }, 2: { ...neutral, light: true, jump: true } });
  assert.equal(frame.backs[1], true);
  assert.equal(frame.confirms[2], true);

  press(raw, 6);
  press(standard, 3);
  const next = input.poll(false, false, config);
  assert.equal(next.inputs[1].explosion, true);
  assert.equal(next.inputs[2].explosion, true);
  assert.equal(input.buttonLabel(1, 'explosion', config), 'LB');
  assert.equal(input.buttonLabel(2, 'explosion', config), 'Y · Top');
});

test('the map controller owns P1; a joining confirm is consumed and other seats can undo on the same frame', t => {
  const a = pad(0), b = pad(1);
  const {input, down} = setup(t, [a, b]);
  input.claimLead(1);
  const frame = () => input.poll(true, true);
  assert.equal(frame().seats.length, 1);
  press(a, 0);
  assert.deepEqual(frame().confirms, {1:false, 2:false});
  press(a);
  frame();
  press(b, 1); press(a, 0);
  const mixed = frame();
  assert.deepEqual(mixed.confirms, {1:false, 2:true});
  assert.deepEqual(mixed.backs, {1:true, 2:false});
  assert.deepEqual(frame().backs, {1:false, 2:false});
  input.addKeyboard();
  down('Enter');
  assert.deepEqual(frame().confirms, {1:false, 2:false, 3:true});
  assert.equal(input.snapshot()[0].pad.index, 1);
});

test('four workshop stations get independent stick, D-pad and keyboard edges; held controls do not repeat', t => {
  const pads = [pad(0), pad(1), pad(2)];
  const { input, down, up } = setup(t, pads);
  input.addKeyboard();
  for (const p of pads) press(p, 9, 0, 15);
  pads[1].axes = [0, 1];
  const workshop = () => input.poll(true, true);
  assert.deepEqual(workshop().directions, {});
  assert.equal(workshop().confirm, false);
  for (const p of pads) press(p);
  pads[1].axes = [0, 0];
  workshop();
  down('ArrowLeft'); up('ArrowLeft'); // faster than the RAF
  press(pads[0], 15); pads[1].axes = [0, -1]; press(pads[2], 13);
  assert.deepEqual(workshop().directions, { 1: 'left', 2: 'right', 3: 'up', 4: 'down' });
  assert.deepEqual(workshop().directions, {});
  pads[1].axes = [0, -.47]; workshop(); pads[1].axes = [0, -.57];
  assert.deepEqual(workshop().directions, {});
  pads[1].axes = [0, 0]; workshop(); pads[1].axes = [0, -.57];
  assert.deepEqual(workshop().directions, { 3: 'up' });
});

test('level-map round trip restores seats and reservations, without replaying map confirm or held directions', t => {
  const first = pad(0, 'A'), second = pad(3, 'B');
  const pads = [first, second];
  const { input, down, up } = setup(t, pads);
  press(first, 9); press(second, 9); input.poll(true, true);
  input.addKeyboard();
  press(first); press(second);
  input.poll(false);
  second.connected = false;
  input.poll(false);
  const draft = structuredClone(input.snapshot());
  input.dispose();
  assert.equal(down('Enter').defaultPrevented, false);
  press(first, 0); first.axes = [-1, 0];
  const restored = new PartyInput(draft);
  t.after(() => restored.dispose());
  const workshop = () => restored.poll(true, true);
  const original = workshop();
  assert.deepEqual(original.seats.map(s => [s.slot, s.connected]), [[1, true], [2, false], [3, true]]);
  assert.equal(restored.keyboardSlot, 3);
  down('Enter', { repeat: true });
  const held = workshop();
  assert.equal(held.confirm, false);
  assert.equal(held.keyboardConfirm, false);
  assert.deepEqual(held.directions, {});
  up('Enter');
  const replacement = pad(7, 'B');
  pads.push(replacement);
  press(replacement, 9, 0);
  const rejoined = workshop();
  assert.deepEqual(rejoined.seats.map(s => [s.slot, s.connected]), [[1, true], [2, true], [3, true]]);
  assert.deepEqual(rejoined.inputs[2], neutral);
  press(first); first.axes = [0, 0]; workshop();
  press(first, 0); first.axes = [-1, 0];
  const fresh = workshop();
  assert.equal(fresh.confirm, true);
  assert.deepEqual(fresh.directions, { 1: 'left' });
});

test('a full reserved workshop can explicitly hand one unplugged seat to the keyboard', t => {
  const pads = [pad(0), pad(1), pad(2), pad(3)];
  const { input } = setup(t, pads);
  for (const p of pads) press(p, 9);
  input.poll(true, true);
  pads[1].connected = false;
  input.poll(true, true);
  input.addKeyboard();
  assert.equal(input.keyboardSlot, undefined);
  input.addKeyboard(true);
  assert.equal(input.keyboardSlot, 2);
  assert.deepEqual(input.poll(false).seats.map(s => s.label), ['Xbox Controller', 'Keyboard', 'Xbox Controller', 'Xbox Controller']);
});
