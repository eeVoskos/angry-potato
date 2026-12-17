import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Vector3 } from 'three';
import { TOOL_ART, TOOL_CENTER, TOOL_SIZE, weaponPose } from '../src/art/weaponPose.ts';
import { EQUIPMENT_CELL_SIZE, EQUIPMENT_COLUMNS, EQUIPMENT_IDS } from '../src/art/equipmentArt.ts';
import { PaperPuppet } from '../src/art/paperPuppet.ts';
import { WEAPONS } from '../src/data/weapons.ts';
import { spawnWeaponTrail } from '../src/game/weaponCombat.ts';
import { COMIC_GRIP } from '../src/art/comicArt.ts';

test('the painted equipment atlas ships all 20 isolated cels for offline play', () => {
  assert.equal(EQUIPMENT_IDS.length, 20);
  assert.equal(new Set(EQUIPMENT_IDS).size, EQUIPMENT_IDS.length);
  const bytes = readFileSync(new URL('../public/art/equipment/weapons.webp', import.meta.url));
  assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8X');
  assert.ok(bytes[20] & 0x10, 'alpha channel is present');
  assert.equal(bytes.readUIntLE(24, 3) + 1, EQUIPMENT_COLUMNS * EQUIPMENT_CELL_SIZE);
  assert.equal(bytes.readUIntLE(27, 3) + 1, EQUIPMENT_IDS.length / EQUIPMENT_COLUMNS * EQUIPMENT_CELL_SIZE);
});

test('the enemy grip follows the bent cel at and between mesh vertices', () => {
  const geometry = new PaperPuppet(2);
  const hand = new Vector3();
  const rest = new Vector3();
  geometry.attachment(.77, .71, rest);
  geometry.pose(.25, -.18, .04);
  geometry.attachment(.77, .71, hand);
  assert.ok(hand.distanceTo(rest) > .005);

  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    geometry.attachment(uv.getX(i), 1 - uv.getY(i), hand);
    assert.ok(hand.distanceTo(new Vector3(position.getX(i), position.getY(i), 0)) < 1e-6);
  }
  geometry.dispose();
});

test('every drawn handle sits in the palm through wind-up, impact and recovery', () => {
  // Local handle coordinates in the sprite drawing, including the grip wrap.
  const px = TOOL_ART.originX - TOOL_ART.gripAlong * Math.sin(TOOL_ART.rotation);
  const py = TOOL_ART.originY + TOOL_ART.gripAlong * Math.cos(TOOL_ART.rotation);
  const x = TOOL_CENTER.x + (px / TOOL_ART.pixels - .5) * TOOL_SIZE;
  const y = TOOL_CENTER.y + (.5 - py / TOOL_ART.pixels) * TOOL_SIZE;
  for (const weapon of Object.values(WEAPONS)) {
    for (const { shoulderU } of Object.values(COMIC_GRIP)) {
      for (const attack of ['light', 'heavy']) {
        for (let i = 0; i <= 100; i++) {
          const { hand, elbow, shoulder, angle } = weaponPose(attack, weapon.heavyStyle,
            i / 100, 2, .3, false, .12, shoulderU);
          assert.ok(Math.abs(Math.hypot(hand.x - elbow.x, hand.y - elbow.y) - .32) < 1e-8);
          assert.ok(Math.abs(Math.hypot(elbow.x - shoulder.x, elbow.y - shoulder.y) - .32) < 1e-8);
          const handleX = hand.x + x * Math.cos(angle) - y * Math.sin(angle);
          const handleY = hand.y + x * Math.sin(angle) + y * Math.cos(angle);
          assert.ok(Math.hypot(handleX - hand.x, handleY - hand.y) < 1e-8);
        }
      }
    }
  }
});

test('weapon trails follow the equipped hand; whirlwinds and quakes release into the world', () => {
  const trails = [];
  const vfx = {
    spawnSlash(...args) { trails.push(['slash', ...args]); },
    spawnShockwaveRing(...args) { trails.push(['ring', ...args]); },
  };
  for (const weapon of Object.values(WEAPONS)) {
    const group = {}, rig = { weaponId: weapon.id, group };
    const color = weapon.accentColor;
    spawnWeaponTrail(vfx, rig, 'light', 3, 1, -2, -1);
    spawnWeaponTrail(vfx, rig, 'heavy', 3, 1, -2, -1);
    const heavy = {
      thrust: ['slash', .5, 0, 0, 1, color, 3.1, false, group],
      whirlwind: ['slash', 3, 1, -2, -1, color, 3.6, true],
      quake: ['ring', 2.1, -2, color, .5, 4.4, .42],
      homerun: ['slash', 0, 0, 0, 1, color, weapon.range * 1.35, false, group],
      stunslam: ['slash', 0, 0, 0, 1, color, weapon.range * 1.35, false, group],
    };
    assert.deepEqual(trails.splice(0), [
      ['slash', 0, 0, 0, 1, color, weapon.range * 1.05, false, group], heavy[weapon.heavyStyle],
    ]);
  }
});
