import assert from 'node:assert/strict';
import test from 'node:test';
import { CARROT_WAVES } from '../src/data/carrotRaid.ts';
import { CAMPAIGN_LEVELS, VEGGIES } from '../src/data/levels.ts';
import { LANDMARKS } from '../src/data/trail.ts';
import { WEAPONS } from '../src/data/weapons.ts';
import { setLanguage, t } from '../src/i18n/index.ts';
import { BOSS_NAMES, REGULAR_NAMES } from '../src/meat/contracts.ts';
import { PUBLISHED_LEVELS } from '../src/meat/levels.ts';
import { SaveManager } from '../src/storage/saveManager.ts';

test('older saves default to English, and changing language survives a reload and progress reset', context => {
  const oldSave = { completedLevels: [1], completedStoryStages: ['sausage-alley'], unlockedWeapons: ['sword', 'bat'] };
  let stored = JSON.stringify(oldSave);
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => stored, setItem: (_, value) => { stored = value; },
  } });
  context.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  });

  const save = new SaveManager();
  assert.equal(save.getData().language, 'en');
  const before = structuredClone(save.getData());
  save.setLanguage('el');
  const reloaded = new SaveManager();
  assert.deepEqual(reloaded.getData(), { ...before, language: 'el' });
  reloaded.resetProgress();
  assert.equal(new SaveManager().getData().language, 'el');
  stored = JSON.stringify({ ...oldSave, language: 'unsupported' });
  assert.deepEqual(new SaveManager().getData(), before);
});

test('Greek localizes every published route, boss and weapon with English fallback for new text', context => {
  context.after(() => setLanguage('en'));
  assert.equal(t('Beat {stage} to unlock', { stage: 'Carrot Patch' }), 'Beat Carrot Patch to unlock');
  setLanguage('el');
  assert.equal(t('Beat {stage} to unlock', { stage: t('Carrot Patch') }), 'Πέρασε το επίπεδο «Καροτοχώραφο» για να το ξεκλειδώσεις');
  assert.equal(t('Open {place}', { place: 'a new stage' }), 'Open a new stage');
  assert.equal(t('toString'), 'toString');
  const authored = [
    ...CAMPAIGN_LEVELS.map(level => level.name),
    ...Object.values(LANDMARKS).flat(),
    ...Object.values(VEGGIES).flatMap(veggie => [veggie.bossName, veggie.bossSubtitle]),
    ...Object.values(WEAPONS).flatMap(weapon => [weapon.name, weapon.heavyName]),
    ...CARROT_WAVES.flatMap(wave => [wave.title, wave.hint]),
    ...PUBLISHED_LEVELS.flatMap(level => [
      level.name, level.intro, level.exit, ...level.encounters.map(encounter => encounter.landmark),
    ]),
    ...Object.values(BOSS_NAMES), ...Object.values(REGULAR_NAMES),
  ];
  for (const text of authored) assert.match(t(text), /\p{Script=Greek}/u, text);
});
