import assert from 'node:assert/strict';
import test from 'node:test';
import { TRAIL, trailCameraFrame } from '../src/data/trail.ts';

test('a held encounter keeps its original stop at the screen edge until the last KO', () => {
  for (const halfWidth of [4.6, 10.67, 22]) {
    for (const [leg, stop] of TRAIL.gates.entries()) {
      const limit = stop - TRAIL.edgeInset;
      const frame = trailCameraFrame(limit, halfWidth, leg, leg, false);
      assert.ok(frame.held);
      assert.ok(Math.abs(frame.focusX + halfWidth - stop) < 1e-9);
      const left = Math.max(TRAIL.minX, frame.focusX - halfWidth + TRAIL.edgeInset);
      assert.deepEqual(trailCameraFrame(left, halfWidth, leg, leg, true), frame);
      const cleared = trailCameraFrame(limit, halfWidth, leg, leg + 1, true);
      assert.ok(!cleared.held && cleared.focusX > frame.focusX);
    }
  }
});

test('a narrower viewport can approach the same encounter without losing the player', () => {
  const narrow = 4.5;
  const playerX = 17; // Arrived at the second encounter.
  const wide = trailCameraFrame(playerX, 12, 1, 1, false);
  assert.ok(wide.held);
  const resized = trailCameraFrame(playerX, narrow, 1, 1, true);
  assert.ok(!resized.held && Math.abs(resized.focusX - playerX) < narrow);
  assert.ok(trailCameraFrame(30, narrow, 1, 1, false).held);
  assert.ok(!trailCameraFrame(30, narrow, 1, 2, true).held);
});
