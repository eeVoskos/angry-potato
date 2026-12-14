import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { MOB, hitSegment, lockAim, mobStrike, mobTravel, ranged } from '../src/game/mobCombat.ts';
import { BOSS_FOLEY, bossSound, fighterCue, sfxPath } from '../src/data/audioManifest.ts';
import { VEGGIES } from '../src/data/levels.ts';

test('committed melee reaches the original mark, misses a sidestep, and never hits a jumper', () => {
  for (const kind of Object.keys(VEGGIES)) {
    const from = { x: 1, z: 1 }, target = { x: 1 + MOB[kind].stance, z: 1, y: 0 };
    const aim = lockAim(from, target, 1);
    for (const frames of [12, 37]) {
      let hits = 0, previous = from;
      for (let i = 1; i <= frames; i++) {
        const before = (i - 1) / frames, t = i / frames;
        const now = { x: from.x + mobTravel(kind, t, aim.distance), z: from.z };
        const strike = p => mobStrike(kind, aim, previous, now, p, before, t);
        hits += Number(strike(target));
        assert.ok(!strike({ ...target, z: 4 }), kind);
        assert.ok(!strike({ ...target, y: 2 }), kind);
        previous = now;
      }
      assert.equal(hits > 0, !ranged(kind), kind);
    }
  }
  assert.ok(hitSegment({ x: 3, z: .2 }, { x: 1, z: 0 }, { x: 5, z: 0 }, .53));
  assert.ok(!hitSegment({ x: 3, z: 1 }, { x: 1, z: 0 }, { x: 5, z: 0 }, .53));
});

test('every species ships separate strike, knockout and boss recordings', () => {
  const recordings = new Set();
  for (const kind of Object.keys(VEGGIES)) for (const cue of ['strike','out','boss']) {
    const file = new URL(`../public/${sfxPath(fighterCue(kind, cue))}`, import.meta.url);
    const audio = readFileSync(file);
    assert.ok(audio.length > 4000);
    const hash = createHash('sha256').update(audio).digest('hex');
    assert.ok(!recordings.has(hash), file.pathname);
    recordings.add(hash);
  }
});

test('boss entrances, tells, impacts and knockouts are different from the character vocals', () => {
  const ids = ['vocals/potato-effort', 'vocals/potato-hurt', 'vocals/potato-ko'];
  for (const kind of Object.keys(VEGGIES)) {
    ids.push(...BOSS_FOLEY.map(cue => bossSound(kind, cue)), `vocals/mob-${kind}-hurt`);
  }
  const hashes = ids.map(id => {
    const clip = readFileSync(new URL(`../public/${sfxPath(id)}`, import.meta.url));
    assert.ok(clip.length > 1500, id);
    return createHash('sha256').update(clip).digest('hex');
  });
  assert.equal(new Set(hashes).size, ids.length);
});
