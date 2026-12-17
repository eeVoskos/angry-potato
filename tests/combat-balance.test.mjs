import assert from 'node:assert/strict';
import test from 'node:test';
import { BLAST_RADIUS, blastDamage } from '../src/game/combatBalance.ts';
import { chooseBossMove, REPERTOIRE, TECHNIQUES } from '../src/data/bossMoves.ts';
import { VEGGIES } from '../src/data/levels.ts';
import { WEAPONS } from '../src/data/weapons.ts';

test('a blast breaks up a healthy crowd and finishes a wounded enemy', () => {
  for (const { hp, bossHp } of Object.values(VEGGIES)) {
    const center = blastDamage(hp, false, 0);
    const edge = blastDamage(hp, false, BLAST_RADIUS);
    assert.ok(edge < hp / 2 && center > hp / 2 && center < hp);
    assert.ok(blastDamage(bossHp, true, 0) <= Math.ceil(.26 * bossHp));
  }
  assert.ok(WEAPONS.sword.heavyDamage < VEGGIES.carrot.hp);
  assert.ok(WEAPONS.sword.damage * (2 + 1.35) >= VEGGIES.carrot.hp);
});

test('bosses teach their signature, pick valid alternatives and offer an opening after every sequence', () => {
  // The captain opens with a close cutlass sweep and never jumps or stomps.
  assert.equal(chooseBossMove('turnip', null, 4.2, false, .5), null);
  assert.equal(chooseBossMove('turnip', null, 4, false, .5), 'captainCut');
  assert.ok(Object.values(REPERTOIRE.turnip).every(move => ['sweep', 'rush'].includes(TECHNIQUES[move].family)));
  for (const kind of Object.keys(VEGGIES)) {
    const book = REPERTOIRE[kind];
    assert.equal(chooseBossMove(kind, null, 2, false, .8), book.signature);
    const eligible = new Set();
    for (const phaseTwo of [false, true]) {
      for (const distance of [2, 7]) {
        for (const previous of Object.values(book)) {
          for (let i = 0; i < 20; i++) {
            const move = chooseBossMove(kind, previous, distance, phaseTwo, i / 20);
            assert.ok(Object.values(book).includes(move));
            eligible.add(move);
            assert.ok(TECHNIQUES[move].tell >= .5 && TECHNIQUES[move].recovery >= .85);
          }
        }
      }
    }
    assert.deepEqual(eligible, new Set(Object.values(book)));
  }
});
