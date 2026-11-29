import assert from 'node:assert/strict';
import test from 'node:test';
import { TOOL_ART, TOOL_CENTER, TOOL_SIZE, weaponPose } from '../src/art/weaponPose.ts';
import { WEAPONS } from '../src/data/weapons.ts';

test('every drawn handle sits in the palm through wind-up, impact and recovery', () => {
  // Local handle coordinates in the sprite drawing, including the grip wrap.
  const px = TOOL_ART.originX - TOOL_ART.gripAlong * Math.sin(TOOL_ART.rotation);
  const py = TOOL_ART.originY + TOOL_ART.gripAlong * Math.cos(TOOL_ART.rotation);
  const x = TOOL_CENTER.x + (px / TOOL_ART.pixels - .5) * TOOL_SIZE;
  const y = TOOL_CENTER.y + (.5 - py / TOOL_ART.pixels) * TOOL_SIZE;
  for (const weapon of Object.values(WEAPONS)) {
    for (const attack of ['light', 'heavy']) {
      for (let i = 0; i <= 100; i++) {
        const { hand, elbow, shoulder, angle } = weaponPose(attack, weapon.heavyStyle, i / 100, 2, .3, false, .12);
        assert.ok(Math.abs(Math.hypot(hand.x - elbow.x, hand.y - elbow.y) - .32) < 1e-8);
        assert.ok(Math.abs(Math.hypot(elbow.x - shoulder.x, elbow.y - shoulder.y) - .32) < 1e-8);
        const handleX = hand.x + x * Math.cos(angle) - y * Math.sin(angle);
        const handleY = hand.y + x * Math.sin(angle) + y * Math.cos(angle);
        assert.ok(Math.hypot(handleX - hand.x, handleY - hand.y) < 1e-8);
      }
    }
  }
});
