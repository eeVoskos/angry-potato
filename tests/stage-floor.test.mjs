import assert from 'node:assert/strict';
import test from 'node:test';
import { CAMERA_Z, FRONT_Z, STAGE_PITCH, StageFloor, fitPainting, floorFrame } from '../src/world/stageFloor.ts';

test('panoramas and mirrored single panels preserve source pixel proportions on resize', () => {
  for (const [width, w, h, repeats] of [[100, 4096, 810, 1], [96, 1376, 768, 3]]) {
    for (const viewHeight of [12, 15, 20]) {
      const frame = floorFrame(viewHeight);
      const fit = fitPainting(width, w / h, repeats, frame, .68);
      const pixelX = width / (w * fit.repeats);
      const pixelY = fit.height / h;
      assert.ok(Math.abs(pixelX - pixelY) < 1e-9);
      assert.ok(fit.centerY + fit.height / 2 >= frame.top - 1e-9);
      assert.ok(fit.centerY - fit.height / 2 <= frame.bottom + 1e-9);
    }
  }
});

test('pushing down reaches the visible foreground in landscape and portrait', () => {
  for (const height of [12, 15, 20]) {
    const frame = floorFrame(height);
    const up = -frame.cameraY * Math.cos(STAGE_PITCH) - (FRONT_Z - CAMERA_Z) * Math.sin(STAGE_PITCH);
    assert.ok(Math.abs((.5 - up / height) - .96) < 1e-6);
  }
});

test('backmost feet project below the trough, oven, planters, parapet and cellar racks', () => {
  for (const [theme, x, baseOfProp] of [
    ['garden', 34, .62], ['pantry', 66, .66], ['greenhouse', 36, .53], ['castle', 32, .72],
    ['cellar', 32, .49], ['volcano', 32, .64],
  ]) {
    const floor = new StageFloor(theme, 28, 100, true);
    for (const height of [12, 20]) {
      floor.frame = floorFrame(height);
      const seam = floor.seamAt((x + 22) / 100);
      const z = floor.backZ(x);
      const projected = -z * Math.sin(STAGE_PITCH) - floor.frame.center;
      const imageRow = seam + (1 - seam) * (floor.frame.seam - projected) / (floor.frame.seam - floor.frame.bottom);
      assert.ok(imageRow > baseOfProp, `${theme}: feet at ${imageRow} on artwork`);
      assert.ok(FRONT_Z - z > 6, `${theme}: fighting lane too narrow`);
    }
  }
});

test('fallback collision reflects with the repeated entrance painting', () => {
  const floor = new StageFloor('greenhouse', 28, 100, true);
  floor.useEntrancePanel();
  const leftJoin = 28 - 50 + 100 / 3;
  assert.ok(Math.abs(floor.backZ(leftJoin - 3) - floor.backZ(leftJoin + 3)) < 1e-6);
});
