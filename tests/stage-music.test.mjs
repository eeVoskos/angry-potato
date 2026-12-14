import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { CAMPAIGN_LEVELS, ENDLESS_LEVEL_CONFIG } from '../src/data/levels.ts';
import { stageTrack, musicPath, sameScore } from '../src/data/audioManifest.ts';
import { PUBLISHED_LEVELS } from '../src/meat/levels.ts';

test('each playable stage ships a unique traversal and boss arrangement', () => {
  const tracks = new Set();
  const recordings = new Set();
  let previous = 'menu_theme';
  const stages = [...CAMPAIGN_LEVELS, ENDLESS_LEVEL_CONFIG].map(level => level.theme);
  for (const theme of [...stages, ...PUBLISHED_LEVELS.map(level => level.id)]) {
    const trail = stageTrack(theme), boss = stageTrack(theme, true);
    for (const id of [trail, boss]) {
      assert.ok(!tracks.has(id));
      const bytes = readFileSync(new URL(`../public/${musicPath(id)}`, import.meta.url));
      assert.ok(bytes.length > 100_000, id);
      const hash = createHash('sha256').update(bytes).digest('hex');
      assert.ok(!recordings.has(hash), `reused recording: ${id}`);
      recordings.add(hash);
      tracks.add(id);
    }
    assert.ok(sameScore(trail, boss) && sameScore(boss, trail));
    assert.ok(!sameScore(previous, trail) && !sameScore(boss, 'victory_fanfare'));
    previous = boss;
  }
});

test('the Poolside sting is a separate recording and cannot phase-match either stage loop', () => {
  const film = 'poolside-kidnap';
  assert.equal(musicPath(film), './audio/music/stages/poolside-bbq-ambush/intro.mp3');
  const sting = readFileSync(new URL(`../public/${musicPath(film)}`, import.meta.url));
  assert.ok(sting.length > 1000);
  for (const boss of [false, true]) {
    const loop = stageTrack('poolside-bbq-ambush', boss);
    assert.equal(sameScore(film, loop), false);
    assert.equal(sameScore(loop, film), false);
    assert.ok(!sting.equals(readFileSync(new URL(`../public/${musicPath(loop)}`, import.meta.url))));
  }
});
