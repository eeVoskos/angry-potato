import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { CAMERA_Z, FRONT_Z, STAGE_PITCH, StageFloor, fitPainting, fitTrailPlate, floorFrame } from '../src/world/stageFloor.ts';
import { CAMPAIGN_LEVELS, ENDLESS_LEVEL_CONFIG } from '../src/data/levels.ts';
import meat from '../src/meat/level-catalog.json' with { type: 'json' };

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

test('world-locked land paintings keep their scale and cover the walking area in wide and tall shots', () => {
  for (const [width, aspect] of [[100, 8], [40, 3.2]]) {
    const plate = fitTrailPlate(width, aspect);
    assert.equal(plate.height, 12.5);
    const bottom = plate.centerY - plate.height / 2;
    for (const rearDepth of [4.2, 7]) {
      const rearFeet = rearDepth * Math.sin(STAGE_PITCH);
      const rearRow = 1 - (rearFeet - bottom) / plate.height;
      assert.ok(rearRow > .50);
    }
    for (const height of [12, 16, 20]) {
      const frame = floorFrame(height);
      assert.ok(bottom < frame.center - height / 2);
    }
  }
});

test('every playable stage ships its scenery layers with alpha where required', async () => {
  const stages = [
    ...CAMPAIGN_LEVELS.map(level => level.theme), ENDLESS_LEVEL_CONFIG.theme,
    ...meat.levels.filter(level => level.status === 'published').map(level => level.id),
  ];
  await Promise.all(stages.flatMap(stage => ['sky', 'plate'].map(async layer => {
    const name = `${stage}/${layer}.webp`;
    const image = await readFile(new URL(`../public/art/stages/${name}`, import.meta.url));
    assert.equal(image.toString('ascii', 8, 12), 'WEBP', name);
    if (layer === 'plate') {
      assert.equal(image.toString('ascii', 12, 16), 'VP8X', name);
      assert.ok(image[20] & 0x10, `Missing alpha channel: ${name}`);
    }
  })));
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
