import assert from 'node:assert/strict';
import test from 'node:test';
import { SaveManager } from '../src/storage/saveManager.ts';
import { nextStoryStage, STORY_BRAWL_AREAS } from '../src/meat/levels.ts';

test('Meat Hunt offers the missing stage by ID when the opener is added ahead of an existing Alley clear', () => {
  const area = STORY_BRAWL_AREAS.find(area => area.id === 'meat-hunt');
  const [opener, alley] = area.levels;
  assert.equal(opener.id, 'poolside-bbq-ambush');
  assert.equal(alley.id, 'sausage-alley');
  assert.equal(nextStoryStage(area, []), opener);
  assert.equal(nextStoryStage(area, [alley.id]), opener);
  assert.equal(nextStoryStage(area, [opener.id]), alley);
  assert.equal(nextStoryStage(area, [opener.id, alley.id]).id, 'greasy-griddle-diner');
  assert.equal(area.levels.at(-1).id, 'charcoal-volcano-steakhouse');
});

test('story stage clears extend existing Waterpark saves, survive reload and reset with progress', t => {
  let stored = JSON.stringify({
    highestUnlockedLevel: 7, completedLevels: [1, 2, 3, 4, 5, 6],
    unlockedWeapons: ['sword', 'bat'], selectedWeapon: 'bat', endlessBestKills: 35,
  });
  let writes = 0;
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => stored, setItem: (_, value) => { stored = value; writes++; },
  } });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  });

  const save = new SaveManager();
  assert.deepEqual(save.getData().completedStoryStages, []);
  const waterpark = structuredClone(save.getData());
  const meat = STORY_BRAWL_AREAS.find(area => area.id === 'meat-hunt');
  const [poolside, alley] = meat.levels;
  assert.deepEqual([poolside.id, alley.id], ['poolside-bbq-ambush', 'sausage-alley']);
  // An Alley clear recorded before Poolside shipped must keep its stage ID.
  save.recordStoryStageVictory(alley.id);
  save.recordStoryStageVictory(alley.id);
  assert.equal(writes, 1);
  const returning = new SaveManager();
  assert.deepEqual(returning.getData(), { ...waterpark, completedStoryStages: [alley.id] });
  returning.recordStoryStageVictory(poolside.id);
  returning.recordStoryStageVictory(poolside.id);
  assert.equal(writes, 2);
  assert.deepEqual(new SaveManager().getData(), { ...waterpark, completedStoryStages: [alley.id, poolside.id] });
  returning.resetProgress();
  assert.deepEqual(new SaveManager().getData().completedStoryStages, []);
});
