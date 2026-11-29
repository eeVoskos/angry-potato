import assert from 'node:assert/strict';
import test from 'node:test';
import { Knockout } from '../src/game/knockout.ts';

function vector(x = 0, y = 0, z = 0) {
  return { x, y, z, set(x, y, z) { Object.assign(this, { x, y, z }); }, clone() { return vector(this.x, this.y, this.z); } };
}

function mesh() {
  return { position: vector(), scale: vector(1, 1, 1), rotation: vector(), material: {}, visible: true };
}

function scene() {
  const events = [];
  const actor = { x: 9.8, y: 2, z: 1, facing: -1, group: mesh(), bodyMesh: mesh(), shadowMesh: mesh() };
  actor.group.parent = { attach: () => events.push('disarm') };
  actor.bodyMesh.geometry = { parameters: { height: 4 }, pose() {} };
  const arena = { bounds: { minX: 0, maxX: 10, maxZ: 4 }, backZ: () => -2 };
  const audio = { playSfx: id => events.push(id), playMusic: id => events.push(id) };
  const vfx = {
    spawnShockwaveRing: () => events.push('ring'),
    spawnHitBurst: () => events.push('dust'),
    spawnPaperBurst: () => events.push('paper'),
  };
  return { actor, arena, events, audio, vfx };
}

test('boss lands before bursting; crossed cues fire once at different frame rates', () => {
  for (const dt of [1 / 120, 1 / 30, .17]) {
    const { actor, arena, events, audio, vfx } = scene();
    const ko = new Knockout(actor, { kind: 'boss', rolls: true, color: '#abc', accent: '#def', outSound: 'fighters/onion-out' }, 1, arena);
    let t = 0, done = false;
    while (!done && t < 3) {
      t += dt;
      done = ko.update(dt, vfx, audio);
      if (t < 1.45) assert.equal(actor.group.visible, true);
      assert.ok(actor.y >= 0 && actor.x <= arena.bounds.maxX);
    }
    assert.ok(done && t >= 1.95);
    assert.equal(actor.shadowMesh.visible, false);
    assert.deepEqual(events, ['hit_heavy', 'ring', 'dust', 'fighters/onion-out', 'paper']);
  }
});

test('Potato loses the equipped weapon, attempts to stand, then stays down', () => {
  const { actor, arena, events, audio, vfx } = scene();
  const weapon = mesh();
  weapon.position.set(9, 3, 1);
  const ko = new Knockout(actor, { kind: 'hero', weapon, setMood: mood => events.push(mood) }, -1, arena);
  ko.update(.85, vfx, audio);
  const landedHeight = actor.group.scale.y;
  ko.update(.65, vfx, audio);
  assert.ok(actor.group.scale.y > landedHeight + .3);
  assert.equal(ko.update(.4, vfx, audio), false);
  assert.ok(actor.group.scale.y < .6);
  assert.equal(ko.update(.6, vfx, audio), true);
  assert.equal(weapon.position.y, .08);
  assert.equal(weapon.rotation.x, -Math.PI / 2);
  assert.deepEqual(events, ['disarm', 'hit_bat', 'ring', 'shield_block', 'grumpy', 'dazed', 'ui_back', 'game_over', 'paper']);
});
