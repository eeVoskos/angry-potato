import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { COMIC_ATLASES, COMIC_CELL_SIZE, comicEnemyScale } from '../src/art/comicArt.ts';
import { meatWeapon, veggieWeapon } from '../src/data/enemyEquipment.ts';
import { HEROES } from '../src/data/heroes.ts';
import { CAMPAIGN_LEVELS, VEGGIES } from '../src/data/levels.ts';
import { kitchenCrew } from '../src/meat/kitchenCrews.ts';
import { PUBLISHED_LEVELS } from '../src/meat/levels.ts';
import fighterFit from '../src/art/comic-fighter-fit.json' with { type: 'json' };

test('the offline cast includes all four heroes, all stage crews and the special poses', () => {
  const base = [
    ...HEROES.map(hero => `hero-${hero}`),
    ...CAMPAIGN_LEVELS.map(({ enemyKind }) => `veg-${enemyKind}`),
    ...PUBLISHED_LEVELS.map(({ id }) => `meat-${id}`),
  ];
  assert.ok(base.every(atlas => COMIC_ATLASES.includes(atlas)));
  assert.equal(new Set(COMIC_ATLASES).size, COMIC_ATLASES.length);
  assert.deepEqual(Object.keys(fighterFit).sort(), [...COMIC_ATLASES].sort());
  for (const name of COMIC_ATLASES) {
    const bytes = readFileSync(new URL(`../public/art/fighters/${name}.webp`, import.meta.url));
    if (bytes.toString('ascii', 8, 16) === 'WEBPVP8L') {
      const lossless = bytes.readUInt32LE(21);
      assert.equal((lossless & 0x3fff) + 1, COMIC_CELL_SIZE * 4, name);
      assert.equal((lossless >>> 14 & 0x3fff) + 1, COMIC_CELL_SIZE * 2, name);
      assert.ok(lossless & (1 << 28), name);
      continue;
    }
    assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8X', name);
    assert.ok(bytes[20] & 0x10, `Missing alpha: ${name}`);
    assert.equal(bytes.readUIntLE(24, 3) + 1, COMIC_CELL_SIZE * 4, name);
    assert.equal(bytes.readUIntLE(27, 3) + 1, COMIC_CELL_SIZE * 2, name);
    const fit = fighterFit[name];
    assert.ok([1, 4].includes(fit.length) && fit.every(value => Number.isFinite(value) && value > 0), name);
  }
});

test('every scout and shield guard has a visible weapon, while regular bruisers use their fists', () => {
  for (const kind of Object.keys(VEGGIES)) {
    assert.ok(veggieWeapon(kind, false, 'thrower'), kind);
    assert.ok(veggieWeapon(kind, false, 'guard'), kind);
    assert.equal(veggieWeapon(kind, false, 'bruiser'), null, kind);
    if (kind !== 'broccoli') assert.ok(veggieWeapon(kind, true), kind);
  }
  for (const stage of PUBLISHED_LEVELS) {
    assert.ok(meatWeapon(kitchenCrew(stage.id).light, stage.id), stage.id);
    assert.ok(meatWeapon('burger', stage.id), stage.id);
    assert.equal(meatWeapon('stacker', stage.id), null, stage.id);
    assert.ok(meatWeapon(stage.encounters.at(-1).boss, stage.id), stage.id);
  }
});

test('enemy art grows beyond its old fit and preserves the visual weight hierarchy', () => {
  const art = { userData: { displayScale: 1.2, displayHeight: .75 } };
  const big = comicEnemyScale(art, 4, 'regular');
  assert.ok(Math.abs(big - 1.392) < .0001);
  const [scout, bruiser, boss] = ['regular', 'bruiser', 'boss'].map(weight => comicEnemyScale(art, 1, weight));
  assert.ok(boss > bruiser && bruiser > scout);
  assert.ok(scout * art.userData.displayHeight >= 1.95);
});
