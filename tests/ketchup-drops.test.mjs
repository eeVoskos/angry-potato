import test from 'node:test';
import assert from 'node:assert/strict';
import { KetchupDrops } from '../src/game/ketchupDrops.ts';

function hero(hp, maxHp = 100, x = 0, z = 0) {
  return { x, z, hp, maxHp };
}

test('regular KO rolls use the lowest living HP ratio and the Waterpark odds', () => {
  for (const [hp, chance] of [[100, .05], [80, .05], [79, .11], [55, .11], [54, .25]]) {
    const party = [hero(0), hero(50, 50), hero(hp)];
    for (const [roll, shouldDrop] of [[chance - .001, true], [chance, false]]) {
      const drops = new KetchupDrops(1, 1, () => roll);
      drops.roll(7, -2, party);
      assert.equal(drops.items.length, Number(shouldDrop), `HP ${hp}, roll ${roll}`);
      if (shouldDrop) {
        const [drop] = drops.items;
        assert.deepEqual([drop.x, drop.z, drop.age], [7, -2, 0]);
      }
    }
  }
  const drops = new KetchupDrops(1, 1, () => 0);
  drops.roll(0, 0, [hero(0)]);
  assert.equal(drops.items.length, 0);
});

test('guaranteed ketchup lands before healing and reports only restored HP', () => {
  const drops = new KetchupDrops(1, 1, () => assert.fail('guaranteed drops need no roll'));
  const party = [hero(89)];
  drops.spawn(0, 0);
  const [bottle] = drops.items;
  drops.update(.125, party, assert.fail);
  assert.equal(party[0].hp, 89);
  drops.update(0, party, assert.fail);
  assert.equal(bottle.age, .125);

  const collections = [];
  drops.update(.125, party, (drop, healed) => collections.push([drop.id, healed]));
  assert.deepEqual(collections, [[bottle.id, 11]]);
  assert.equal(party[0].hp, 100);
  assert.equal(drops.items.length, 0);
  drops.update(1, party, assert.fail);
});

test('a bottle stays for a wounded hero arriving after full and downed heroes pass over it', () => {
  const drops = new KetchupDrops();
  const traveler = hero(20, 120, 2, 0);
  const party = [hero(100), hero(0), traveler];
  drops.spawn(0, 0);
  drops.update(10, party, assert.fail);
  assert.equal(drops.items.length, 1);
  traveler.x = 1;
  const amounts = [];
  drops.update(.05, party, (_, healed) => amounts.push(healed));
  assert.deepEqual(amounts, [35]);
  assert.deepEqual(party.map(p => p.hp), [100, 0, 55]);
});

test('co-op uses world distances on both native axes and seat order for equal distances', () => {
  const drops = new KetchupDrops(40, 10);
  const party = [hero(20, 100, 0, 10), hero(90, 100, 20, 0), hero(30, 100, 20, 0)];
  drops.spawn(0, 0);
  const amounts = [];
  drops.update(.25, party, (_, healed) => amounts.push(healed));
  assert.deepEqual(amounts, [10]);
  assert.deepEqual(party.map(p => p.hp), [20, 100, 30]);
  assert.equal(drops.items.length, 0);
});

test('stacked bottles stop being consumed as soon as the fighter is full', () => {
  const drops = new KetchupDrops();
  const party = [hero(77)];
  drops.spawn(0, 0);
  drops.spawn(0, 0);
  const amounts = [];
  drops.update(.3, party, (_, healed) => amounts.push(healed));
  assert.deepEqual(amounts, [23]);
  assert.equal(party[0].hp, 100);
  assert.equal(drops.items.length, 1);
});

test('collection checks a 1.35 world-unit circle during travel', () => {
  const drops = new KetchupDrops(40, 10);
  const traveler = hero(1, 100, 40, 10); // (1, 1) world units: outside the circle.
  drops.spawn(0, 0);
  drops.update(.5, [traveler], assert.fail);
  traveler.x = 0;
  traveler.z = 13.51;
  drops.update(.01, [traveler], assert.fail);
  traveler.z = 13.5;
  drops.update(.01, [traveler], (_, amount) => assert.equal(amount, 35));
  assert.equal(traveler.hp, 36);
});

test('expiry at 14 seconds and clearing a level remove bottles without healing', () => {
  const drops = new KetchupDrops();
  drops.spawn(0, 0);
  drops.update(13.75, [], assert.fail);
  assert.equal(drops.items.length, 1);
  const party = [hero(10)];
  drops.update(.25, party, assert.fail);
  assert.equal(drops.items.length, 0);

  drops.spawn(0, 0);
  drops.spawn(1, 0);
  const ids = drops.items.map(drop => drop.id);
  assert.notEqual(ids[0], ids[1]);
  drops.clear();
  drops.update(1, party, assert.fail);
  assert.equal(party[0].hp, 10);
  assert.equal(drops.items.length, 0);
});
