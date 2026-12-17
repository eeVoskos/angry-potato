import assert from 'node:assert/strict';
import test from 'node:test';
import { createSteamAnimation, heroComicCel, poseHeroRig } from '../src/art/heroPose.ts';
import { HEAVY_RELEASE, SWING } from '../src/game/combatBalance.ts';

function vector() {
  return {
    x: 0, y: 0, z: 0,
    set(x, y, z) { Object.assign(this, { x, y, z }); },
    setScalar(s) { this.set(s, s, s); },
  };
}

const part = () => ({ position: vector(), rotation: vector(), scale: vector() });

test('the moving hero shows anger building, stays aflame while ready, and cools after Explosion', () => {
  const colors = [];
  const puffs = Array.from({ length: 4 }, () => ({
    ...part(), visible: false, material: { color: { set(color) { colors.push(color); } } },
  }));
  const ring = { ...part(), material: {} };
  const geometry = { pose(stride, lean, lift) { this.lastPose = [stride, lean, lift]; } };
  const rig = {
    weaponId: 'bat', bodyMesh: { ...part(), geometry, material: {} }, angerRingMesh: ring,
    group: part(), shadowMesh: part(), shieldMesh: part(),
    legacyArms: { upper: part(), forearm: part() }, weaponPivot: part(),
    setMood(mood) { this.mood = mood; }, updateSteam: createSteamAnimation(puffs),
  };
  const pose = { x: 3, y: 0, z: -2, facing: -1, walkPhase: Math.PI / 2, anger: 0 };
  let time = 0;
  const dt = .02;
  function frame(anger) {
    time += dt;
    pose.anger = anger;
    poseHeroRig(rig, pose, time, dt);
  }

  frame(44);
  assert.equal(rig.mood, 'grumpy');
  assert.deepEqual(geometry.lastPose, [1, .04, 0]); // Stepping and leaning on the live puppet.
  frame(45);
  assert.equal(rig.mood, 'angry');
  assert.equal(ring.material.opacity, 0);
  frame(50);
  assert.equal(ring.material.opacity, 0);
  frame(51);
  assert.ok(ring.material.opacity > 0);
  frame(64);
  assert.deepEqual(colors, []);
  frame(65);
  assert.deepEqual(colors, ['#ff9f1c']);
  assert.ok(puffs.some(p => p.visible && p.position.y > 1.85));
  frame(99);
  assert.equal(rig.mood, 'angry');

  const scales = [];
  for (let i = 0; i < 100; i++) {
    const rotation = ring.rotation.z;
    frame(100); // Hold for two seconds without firing.
    assert.equal(rig.mood, 'furious');
    assert.ok(ring.material.opacity >= .5 && ring.rotation.z > rotation);
    scales.push(ring.scale.x);
  }
  assert.deepEqual([ring.position.x, ring.position.y, ring.position.z], [pose.x, .06, pose.z]);
  assert.ok(Math.max(...scales) - Math.min(...scales) > .35);
  const hotPuffs = colors.slice(1);
  assert.ok(hotPuffs.length >= 10 && hotPuffs.length <= 15);
  assert.ok(hotPuffs.every(color => color === '#ff3b30'));

  const beforeSpend = colors.length;
  pose.attackType = 'explosion';
  frame(0);
  assert.equal(rig.mood, 'grumpy');
  assert.equal(ring.material.opacity, 0);
  for (let i = 0; i < 30; i++) frame(0);
  assert.equal(colors.length, beforeSpend);
  assert.ok(puffs.every(p => !p.visible));
});

test('comic cels step with the gait and switch at the existing attack release', () => {
  const pose = { x: 0, y: 0, z: 0, facing: 1, anger: 0 };
  assert.equal(heroComicCel(pose), undefined);
  assert.deepEqual([.1, 1.1, 2.1, 3.1].map(phase => heroComicCel({
    ...pose, walkPhase: phase * Math.PI / 2,
  })), [1, 2, 3, 2]);
  for (const [attackType, release] of [['light', SWING.lightContact], ['heavy', HEAVY_RELEASE]]) {
    assert.equal(heroComicCel({ ...pose, attackType, attackProgress: release - .01 }), 4);
    assert.equal(heroComicCel({ ...pose, attackType, attackProgress: release }), 5);
    assert.equal(heroComicCel({ ...pose, attackType, attackProgress: .9 }), undefined);
  }
  assert.equal(heroComicCel({ ...pose, blocking: true, walkPhase: 1 }), undefined);
});
