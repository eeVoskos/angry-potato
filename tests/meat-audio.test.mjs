import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { AudioManager } from '../src/audio/audioManager.ts';
import { bossBeatSound, bossSound, crewRecording, heroVoice, isMeatCue, MEAT_CUES, musicPath, PILOT_FOLEY, POOLSIDE_FILM_VOICES, sfxPath, stageTrack, VARIED_REACTIONS } from '../src/data/audioManifest.ts';
import { Brawl } from '../src/meat/brawl.ts';
import { Meat } from '../src/meat/brawlEnemies.ts';
import { Fighter, IDLE_INPUT, meatStrike } from '../src/meat/brawlHeroes.ts';
import { kitchenCrew } from '../src/meat/kitchenCrews.ts';
import { WEAPONS } from '../src/data/weapons.ts';
import { PUBLISHED_LEVELS } from '../src/meat/levels.ts';

const dt = 1 / 60;
const strike = damage => ({ ...meatStrike(WEAPONS.bat, true, 1), damage });

test('each hero has distinct effort, hurt and KO recordings; pilot tells and alternate takes ship', async () => {
  const recordings = new Set();
  for (const hero of ['angry', 'sweet', 'fries', 'crisp']) {
    for (const cue of ['effort', 'hurt', 'ko']) {
      const bytes = await readFile(new URL(`../public/${sfxPath(heroVoice(hero, cue))}`, import.meta.url));
      assert.ok(bytes.length > 1000);
      recordings.add(createHash('sha256').update(bytes).digest('hex'));
    }
  }
  assert.equal(recordings.size, 12);
  for (const cue of [...PILOT_FOLEY, ...VARIED_REACTIONS.flatMap(cue => [`${cue}-2`, `${cue}-3`])]) {
    const bytes = await readFile(new URL(`../public/${sfxPath(cue)}`, import.meta.url));
    assert.ok(bytes.length > 1000, cue);
  }
});

test('each committed attack has one species cue, even when it misses', () => {
  for (const [kind, action] of Object.entries({
    sausage: 'roll', burger: 'attack', baron: 'roll', chicken: 'leap', colonel: 'leap',
  })) {
    const attacker = new Meat(1, kind, 400, 90, 1, 1);
    const hero = new Fighter(1, 450, 90);
    const events = [];
    const tick = () => attacker.tick(dt, 0, [hero], [attacker], true, events);
    for (let i = 0; i < 180 && attacker.view.action !== 'windup'; i++) tick();
    const tell = kind === 'baron' || kind === 'colonel' ? [`${kind}-tell`] : [];
    assert.deepEqual(events, ['windup', ...tell]);
    hero.view.z = 175;
    for (let i = 0; i < 180 && attacker.view.action === 'windup'; i++) tick();
    assert.equal(attacker.view.action, action);
    assert.equal(events.includes('roll'), action === 'roll');
    for (let i = 0; i < 90 && attacker.view.action === action; i++) tick();
    assert.deepEqual(events.filter(isMeatCue), [...tell, `${kind}-strike`]);
    assert.equal(hero.view.hp, hero.view.maxHp);
    attacker.struck(strike(1), 1, false, events);
    attacker.struck(strike(9999), 1, false, events);
    attacker.struck(strike(9999), 1, false, events);
    assert.deepEqual(events.filter(isMeatCue), [...tell, `${kind}-strike`, `${kind}-hurt`, `${kind}-out`]);
  }
});

test('bat, bowling and KO cues belong to the victim; a lethal ball finishes without a second out', () => {
  const events = [], hero = new Fighter(1, 120, 90);
  const ball = new Meat(1, 'sausage', 150, 90, 1, 1);
  const burger = new Meat(2, 'burger', 240, 90, -1, 1);
  const baron = new Meat(3, 'baron', 350, 90, -1, 1);
  const pin = new Meat(4, 'burger', 450, 90, -1, 1);
  pin.view.hp = 1;
  ball.struck(strike(1), 1, false, events, hero);
  ball.struck(strike(ball.view.hp), 1, true, events, hero);
  for (let i = 0; i < 100; i++) ball.tick(dt, 0, [hero], [ball, burger, baron, pin], false, events);
  assert.equal(ball.view.action, 'dying');
  assert.deepEqual(events.filter(isMeatCue), ['sausage-hurt', 'sausage-out', 'burger-hurt', 'baron-hurt', 'burger-out']);
  assert.equal(events.filter(e => e === 'bowl').length, 3);
  assert.equal(events.filter(e => e === 'ko').length, 2);
});

function checkBossEvents(kind) {
  const game = new Brawl({ encounters: [{
    stop: 960, roster: ['burger'], enemies: [4, 4, 4, 4], boss: kind,
  }] }, [1]);
  assert.deepEqual(game.drainEvents(), ['checkpoint', `${kind}-entry`]);
  // Put the first hit of a real swing on the boss, with a healthy escort in shot.
  const boss = game.pack.find(actor => actor.view.kind === kind);
  Object.assign(boss.view, { action: 'move', x: 180, z: 92, hp: 1 });
  Object.assign(game.pack.find(actor => actor !== boss).view, { action: 'move', x: 400, z: 30 });
  game.update(.18, { 1: { ...IDLE_INPUT, x: 1, light: true } });
  assert.equal(game.view.phase, 'boss-ko');
  assert.deepEqual(game.drainEvents().filter(isMeatCue), [`${kind}-out`]);
  assert.ok(game.view.enemies.some(m => m.action === 'retreat' && m.hp > 0));
  game.update(3, {});
  assert.equal(game.view.phase, 'won');
  assert.deepEqual(game.drainEvents().filter(isMeatCue), []);
  game.retryCheckpoint([1]);
  game.update(3, {}); // Leave old attack/entrance events undrained.
  game.retryCheckpoint([1]);
  assert.deepEqual(game.drainEvents(), ['checkpoint', `${kind}-entry`]);
}

for (const kind of ['baron', 'colonel']) {
  test(`${kind} entrance and KO are one-shots, separate from the result, retreats and retry`, () => checkBossEvents(kind));
}

function mockSoundOutput(t) {
  const files = new Map(), playing = [];
  // Capture the decoded recording and effective gain that reach the Web Audio output.
  class Context {
    state = 'running';
    currentTime = 1;
    createGain() {
      return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, disconnect() {} };
    }
    createBufferSource() {
      return {
        playbackRate: {}, connect(gain) { this.gain = gain; }, disconnect() {},
        start() { playing.push(this); }, stop() { this.stopped = true; },
      };
    }
    async decodeAudioData(bytes) { return { id: files.get(bytes), duration: .5 }; }
    createOscillator() { assert.fail('meat cues must not synthesize a fallback'); }
  }
  const originalWindow = globalThis.window;
  globalThis.window = { AudioContext: Context };
  t.after(() => {
    if (originalWindow) globalThis.window = originalWindow;
    else delete globalThis.window;
  });
  const requests = [];
  t.mock.method(globalThis, 'fetch', async path => {
    requests.push(path);
    const bytes = new ArrayBuffer(1);
    files.set(bytes, path);
    return { ok: true, arrayBuffer: async () => bytes };
  });
  return { requests, playing };
}

test('Meat preload follows the selected roster; the mixer limits crowds, interrupts for the boss and drops stale cues', async t => {
  const { requests, playing } = mockSoundOutput(t);
  const audio = new AudioManager();
  audio.unlock();
  requests.length = 0; // Core Waterpark preload is separate.
  const poolside = PUBLISHED_LEVELS.find(level => level.id === 'poolside-bbq-ambush');
  const pathsFor = (...cues) => cues.flatMap(cue => MEAT_CUES[cue].map(({ id }) => sfxPath(id)));
  const poolsidePaths = pathsFor('chicken-strike', 'chicken-hurt', 'chicken-out', 'burger-strike', 'burger-hurt',
    'burger-out', 'stacker-strike', 'stacker-hurt', 'stacker-out', 'colonel-entry', 'colonel-tell', 'colonel-beat', 'colonel-strike', 'colonel-out');
  audio.preloadMeatFighters(poolside.encounters);
  audio.preloadMeatFighters(poolside.encounters);
  audio.playMeatCue('colonel-entry'); // The decode is pending; never replay an old entrance.
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(playing, []);
  assert.deepEqual(requests.sort(), poolsidePaths.sort());
  requests.length = 0;
  audio.preloadMeatFighters();
  audio.preloadMeatFighters();
  audio.playMeatCue('baron-entry');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(playing, []);
  // Burger is in both stages and was already decoded at the splash pad.
  assert.deepEqual(requests.sort(), pathsFor('sausage-strike', 'sausage-hurt', 'sausage-out',
    'baron-entry', 'baron-tell', 'baron-beat', 'baron-strike', 'baron-out').sort());
  const paths = Object.values(MEAT_CUES).flat().map(({ id }) => sfxPath(id));
  assert.equal(new Set(paths).size, 61); // Seven regulars × 3 and eight bosses × 5.
  const recordings = new Set();
  for (const path of paths) {
    const bytes = await readFile(new URL(`../public/${path}`, import.meta.url));
    assert.ok(bytes.length > 1000, `empty recording: ${path}`);
    recordings.add(createHash('sha256').update(bytes).digest('hex'));
  }
  assert.equal(recordings.size, paths.length);
  const output = () => playing.map(s => [s.buffer.id, s.gain.gain.value]);
  for (const [regular, boss] of [['sausage', 'baron'], ['chicken', 'colonel']]) {
    audio.resetMeatSounds();
    playing.length = 0;
    for (const cue of [`${regular}-strike`, `${regular}-strike`, 'burger-strike', `${regular}-hurt`,
      'burger-hurt', `${regular}-out`, `${boss}-entry`]) audio.playMeatCue(cue);
    assert.deepEqual(output(), [
      [sfxPath(`fighters/${regular}-strike`), .78], [sfxPath('fighters/burger-strike'), .78],
      [sfxPath(`vocals/mob-${regular}-hurt`), .58], [sfxPath(`fighters/${regular}-out`), .82],
      [sfxPath(bossSound(boss, 'entrance')), 1.1],
    ]);
    assert.ok(playing[2].stopped, 'the entrance interrupts the crowd');
    audio.pauseMusic();
    assert.ok(playing.every(sound => sound.stopped));
    audio.resetMeatSounds();
    playing.length = 0;
    audio.playMeatCue(`${boss}-entry`);
    assert.equal(playing.length, 1, 'checkpoint retry plays a fresh entrance immediately');
    audio.playMeatCue(`${boss}-out`);
    assert.deepEqual(output().at(-1), [sfxPath(bossSound(boss, 'out')), 1], 'KO is audible during the entrance');
    audio.resetMeatSounds();
    playing.length = 0;
    audio.playMeatCue(`${boss}-tell`);
    audio.playMeatCue(`${boss}-beat`);
    audio.playMeatCue(`${boss}-hurt`);
    audio.playMeatCue(`${boss}-strike`);
    assert.deepEqual(output(), [[sfxPath(bossSound(boss, 'tell')), .85], [sfxPath(bossBeatSound(boss)), .9],
      [sfxPath(bossSound(boss, 'impact')), 1.1]]);
  }
  requests.length = 0;
  const alley = PUBLISHED_LEVELS.find(level => level.id === 'sausage-alley');
  const freshAudio = new AudioManager();
  freshAudio.unlock();
  freshAudio.preloadMeatFighters(alley.encounters);
  audio.preloadMeatFighters(alley.encounters);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(requests.includes(sfxPath('fighters/stacker-strike')), 'preload actors from follow-up waves');
  let lastTake;
  for (let i = 0; i < 6; i++) {
    audio.resetVocals();
    audio.playMeatCue('chop-hurt');
    const take = playing.at(-1).buffer.id;
    assert.match(take, /mob-chop-hurt(?:-[23])?\.mp3$/);
    assert.notEqual(take, lastTake);
    lastTake = take;
  }
});

test('stage-local crew attacks load and play in place of the generic species strike', async t => {
  const { requests, playing } = mockSoundOutput(t);
  const audio = new AudioManager();
  audio.unlock();
  const hashes = new Set();
  for (const level of PUBLISHED_LEVELS) {
    const crew = kitchenCrew(level.id);
    audio.preloadMeatFighters(level.encounters, level.id);
    await new Promise(resolve => setImmediate(resolve));
    for (const kind of [crew.light, 'burger', 'stacker']) {
      const event = `${kind}-strike`;
      const id = crewRecording(level.id, event);
      assert.ok(id);
      const path = sfxPath(id);
      assert.ok(requests.includes(path), path);
      const bytes = await readFile(new URL(`../public/${path}`, import.meta.url));
      assert.ok(bytes.length > 1000, path);
      hashes.add(createHash('sha256').update(bytes).digest('hex'));
      const count = playing.length;
      audio.playMeatCue(event, level.id);
      assert.equal(playing.length, count + 1);
      assert.equal(playing.at(-1).buffer.id, path);
    }
    assert.equal(crewRecording(level.id, `${crew.light}-hurt`), undefined);
  }
  assert.equal(hashes.size, PUBLISHED_LEVELS.length * 3);
});

test('film voices can overlap, stop with the picture and never replay after a late decode', async t => {
  const { requests, playing } = mockSoundOutput(t);
  const tracks = [];
  class Track {
    paused = true;
    ended = false;
    currentTime = 0;
    constructor(src) { this.src = src; tracks.push(this); }
    async play() { this.paused = false; }
    pause() { this.paused = true; }
    removeAttribute(key) { if (key === 'src') this.src = ''; }
    load() {}
  }
  globalThis.Audio = Track;
  globalThis.requestAnimationFrame = () => 0;
  t.after(() => { delete globalThis.Audio; delete globalThis.requestAnimationFrame; });

  const audio = new AudioManager();
  const film = 'poolside-kidnap', trail = stageTrack('poolside-bbq-ambush');
  const [steak, mama] = POOLSIDE_FILM_VOICES;
  audio.preloadPoolsideFilm(); // The lobby can be drawn before the first gesture.
  audio.unlock();
  audio.preloadPoolsideFilm();
  audio.playMusic(film, false);
  assert.equal(tracks.length, 1, 'play the preloaded recording');
  assert.equal(tracks[0].src, musicPath(film));
  assert.equal(tracks[0].loop, false);
  audio.playSfx(steak);
  audio.playMusic(trail);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(playing, [], 'skipping before decode must stay quiet');
  audio.playSfx(mama);
  assert.deepEqual(playing, [], 'an old film beat cannot sound during the trail');
  assert.equal(tracks[0].src, '', 'the skipped sting no longer has a source');
  for (const id of [steak, mama]) assert.equal(requests.filter(url => url === sfxPath(id)).length, 1);

  audio.playMusic(film);
  audio.playSfx(steak, { gain: 2 });
  audio.playSfx(steak);
  audio.playSfx(mama);
  assert.deepEqual(playing.map(s => s.buffer.id), [sfxPath(steak), sfxPath(mama)]);
  assert.ok(playing.every(s => !s.stopped && s.gain.gain.value > 0 && s.gain.gain.value <= 1));
  tracks[2].currentTime = 3.5;
  audio.pauseMusic();
  audio.playSfx(mama);
  assert.ok(playing.every(s => s.stopped));
  audio.resumeMusic();
  assert.equal(tracks[2].currentTime, 3.5);
  assert.equal(playing.length, 2, 'resume does not replay the cry');
  audio.playSfx(mama);
  playing[1].onended(); // Tail of the retired voice cannot remove the new take.
  audio.playSfx(mama);
  assert.equal(playing.length, 3);
  audio.stopFilmVoices();
  assert.ok(playing[2].stopped);
  audio.playSfx(steak);
  audio.playMusic(trail);
  assert.ok(playing[3].stopped, 'handoff also cleans up active film voices');
  assert.equal(tracks[2].paused, true);
  assert.equal(tracks[3].currentTime, 0, 'the chase starts on its own downbeat');
  await new Promise(resolve => setImmediate(resolve));
});

test('the boss reprise starts on its own downbeat after loading, and resumes without restarting', async t => {
  mockSoundOutput(t);
  const trail = stageTrack('cellar'), boss = stageTrack('cellar', true);
  const tracks = [];
  const requests = [];
  const sfxFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async path => {
    if (path !== musicPath(boss)) return sfxFetch(path);
    requests.push(path);
    return { ok: true, blob: async () => new Blob(['reprise'], { type: 'audio/mpeg' }) };
  });
  class Track extends EventTarget {
    paused = true;
    currentTime = 0;
    duration = 24;
    readyState = 0;
    playbackRate = 1;
    constructor(src = '') { super(); this.src = src; tracks.push(this); }
    async play() { this.paused = false; }
    pause() { this.paused = true; }
  }
  const globals = {
    Audio: Track, HTMLMediaElement: { HAVE_CURRENT_DATA: 2 }, requestAnimationFrame: () => 0,
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const audio = new AudioManager();
  audio.unlock();
  audio.playMusic(trail);
  audio.prepareMix(boss);
  tracks[0].currentTime = 15.25;
  audio.playMusic(boss);
  const incoming = tracks[1];
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(requests, [musicPath(boss)]);
  assert.equal(tracks[0].paused, false);
  assert.equal(incoming.paused, true);
  incoming.readyState = 2;
  incoming.dispatchEvent(new Event('canplay'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(incoming.paused, false);
  assert.equal(incoming.currentTime, 0);
  assert.equal(incoming.playbackRate, 1);
  incoming.currentTime = 6.75;
  audio.pauseMusic();
  audio.resumeMusic();
  assert.equal(incoming.paused, false);
  assert.equal(incoming.currentTime, 6.75);
  URL.revokeObjectURL(incoming.src);
});
