import assert from 'node:assert/strict';
import test from 'node:test';
import { statSync } from 'node:fs';
import { CAMPAIGN_LEVELS, ENDLESS_LEVEL_CONFIG } from '../src/data/levels.ts';
import { stageTrack, musicPath, musicPlaybackRate, sameScore } from '../src/data/audioManifest.ts';

test('each playable stage ships a unique traversal and boss arrangement', () => {
  const tracks = new Set();
  let previous = 'menu_theme';
  for (const { theme } of [...CAMPAIGN_LEVELS, ENDLESS_LEVEL_CONFIG]) {
    const trail = stageTrack(theme), boss = stageTrack(theme, true);
    for (const id of [trail, boss]) {
      assert.ok(!tracks.has(id));
      assert.ok(statSync(new URL(`../public/${musicPath(id)}`, import.meta.url)).size > 100_000);
      tracks.add(id);
    }
    assert.ok(sameScore(trail, boss) && sameScore(boss, trail));
    assert.equal(musicPlaybackRate(trail), 1);
    assert.ok(musicPlaybackRate(boss) > musicPlaybackRate(trail));
    assert.ok(!sameScore(previous, trail) && !sameScore(boss, 'victory_fanfare'));
    previous = boss;
  }
});
