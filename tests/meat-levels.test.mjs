import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import source from '../src/meat/level-catalog.json' with { type: 'json' };
import { readLevelCatalog } from '../src/meat/level-format.ts';
import { PUBLISHED_LEVELS, SAUSAGE_ALLEY } from '../src/meat/levels.ts';
import { Brawl } from '../src/meat/brawl.ts';
import { Meat } from '../src/meat/brawlEnemies.ts';
import { Fighter, IDLE_INPUT, meatStrike } from '../src/meat/brawlHeroes.ts';
import { WEAPONS } from '../src/data/weapons.ts';
import { kitchenCrew, SKATE_TRACE_END } from '../src/meat/kitchenCrews.ts';
import { kitchenContact, markKitchenAttack } from '../src/meat/kitchenMoves.ts';

test('Poolside opens Meat Hunt, introduces its light, guard and bruiser in order, and ends at the side gate', () => {
  const meat = PUBLISHED_LEVELS.filter(level => level.area === 'meat-hunt');
  assert.deepEqual(meat.slice(0, 2).map(level => level.id), ['poolside-bbq-ambush', 'sausage-alley']);
  const fights = meat[0].encounters;
  assert.deepEqual(fights.map(fight => fight.stop), [960, 1680, 2480, 3280]);
  assert.deepEqual(fights.map(fight => fight.id), ['poolside-cookout', 'splash-pad', 'grill-line', 'side-gate']);
  assert.equal(new Set(fights.map(fight => fight.landmark)).size, 4);
  assert.deepEqual(fights.map(fight => fight.enemies), [
    [6, 7, 8, 9], [18, 21, 24, 27], [26, 30, 34, 38], [10, 13, 16, 19],
  ]);
  assert.deepEqual(fights[0].roster, ['chicken']);
  assert.equal(fights[1].roster[0], 'burger');
  assert.deepEqual(fights[1].followUp.roster, ['chicken', 'burger', 'chicken']);
  assert.deepEqual([...new Set(fights[2].roster)], ['stacker', 'chicken', 'burger']);
  assert.equal(fights.at(-1).boss, 'colonel');
});

test('Sizzling Sausage Alley opens small, then packs a stampede and a guarded boss dock', () => {
  assert.equal(SAUSAGE_ALLEY, PUBLISHED_LEVELS.find(level => level.id === 'sausage-alley'));
  assert.equal(SAUSAGE_ALLEY.area, 'meat-hunt');
  assert.match(SAUSAGE_ALLEY.intro, /checkered napkins.*sausage links.*loaner bat.*loading crane/i);
  const fights = SAUSAGE_ALLEY.encounters;
  assert.deepEqual(fights.map(fight => [fight.stop, fight.enemies, fight.roster]), [
    [960, [8, 10, 11, 12], ['sausage']],
    [1680, [22, 28, 33, 36], ['sausage', 'burger', 'chop', 'chop', 'sausage', 'burger', 'sausage', 'sausage']],
    [2540, [32, 38, 42, 45], ['sausage']],
    [3360, [13, 17, 20, 23], ['burger', 'sausage', 'chop', 'sausage']],
  ]);
  assert.ok(fights.every(fight => !Object.hasOwn(fight, 'cooler')), 'the alley has no checkpoint-spawned ice box');
  assert.equal(fights[0].stop, 960);
  assert.deepEqual(fights[0].roster, ['sausage']);
  assert.ok(fights[0].enemies.every((n, i) => n < fights[1].enemies[i]));
  const stampede = fights.find(fight => fight.id === 'sausage-stampede');
  assert.deepEqual(stampede.roster, ['sausage']);
  assert.deepEqual(stampede.followUp, {
    enemies: [6, 7, 8, 9], roster: ['stacker', 'sausage', 'burger', 'chop', 'sausage', 'sausage'],
  });
  assert.ok(stampede.enemies[0] > fights[0].enemies[0] * 3);
  assert.ok(stampede.enemies.every((n, i) => n >= [14, 18, 22, 26][i]));
  assert.equal(fights.at(-1).boss, 'baron');
  assert.ok(fights.at(-1).enemies.every(n => n > 0));
  const totals = encounters => [0, 1, 2, 3].map(index =>
    encounters.reduce((n, fight) => n + fight.enemies[index], 0));
  assert.deepEqual(totals(fights.slice(0, -1)), [62, 76, 86, 93]); // A quick boss KO cannot skip these.
  assert.deepEqual(totals(fights), [75, 93, 106, 116]);
});

test('rescue opening waves rehearse the local crew without changing stage budgets', () => {
  const lessons = [
    ['greasy-griddle-diner', 'rasher', 'burger', [59, 72, 85, 98]],
    ['drive-thru-burger-pit', 'rasher', 'burger', [61, 74, 88, 102]],
    ['bubbling-stew-cellar', 'meatball', 'burger', [59, 72, 85, 98]],
    ['smokehouse-express', 'rasher', 'burger', [65, 78, 93, 108]],
    ['freezer-loading-dock', 'chop', 'stacker', [63, 76, 90, 104]],
    ['charcoal-volcano-steakhouse', 'rasher', 'stacker', [70, 86, 102, 118]],
  ];
  for (const [id, light, reinforcement, totals] of lessons) {
    const level = PUBLISHED_LEVELS.find(level => level.id === id);
    const first = level.encounters[0];
    assert.equal(first.roster[0], light, id);
    assert.equal(first.followUp.roster[0], reinforcement, id);
    assert.ok(first.followUp.roster.includes(light), id);
    const crew = kitchenCrew(id);
    for (const fight of level.encounters) {
      for (const kind of [...fight.roster, ...(fight.followUp?.roster ?? [])]) {
        assert.ok([crew.light, 'burger', 'stacker', 'sausage'].includes(kind), `${id}: ${kind}`);
      }
    }
    totals.forEach((total, index) => {
      const seats = [1, 2, 3, 4].slice(0, index + 1);
      const game = new Brawl(level, seats);
      assert.equal(level.encounters.reduce((sum, fight) => sum + fight.enemies[index], 0), total, id);
      assert.equal(game.view.remaining, first.enemies[index], id);
      assert.ok(game.view.enemies.every(enemy => first.roster.includes(enemy.kind)), id);
      assert.equal(game.view.enemies[0].kind, light, id);
    });
  }
});

test('each stage crew commits to its marked attack and can release it', () => {
  for (const level of PUBLISHED_LEVELS) {
    const crew = kitchenCrew(level.id);
    for (const [kind, move] of [[crew.light, crew.throw], ['burger', crew.guard], ['stacker', crew.heavy]]) {
      const hero = new Fighter(1, 430, 90);
      const enemy = new Meat(1, kind, 500, 90, -1, 1, 500, level === SAUSAGE_ALLEY, level.id);
      const { view } = enemy;
      const events = [];
      const tick = () => enemy.tick(1 / 60, 0, [hero], [enemy], true, events);
      for (let frame = 0; frame < 180 && view.action !== 'windup'; frame++) tick();
      assert.equal(view.action, 'windup', `${level.id}: ${kind}`);
      assert.equal(view.special?.move, move, `${level.id}: ${kind}`);
      for (let frame = 0; frame < 120 && view.action === 'windup'; frame++) tick();
      assert.equal(view.action, 'attack', `${level.id}: ${kind}`);
    }
  }
});

test('the regular rehearsals lock successive lanes, a moving sweep, a late frost trace, and two forward cuts', () => {
  const hero = new Fighter(1, 420, 90).view;
  const mark = (move, kind) => markKitchenAttack(move, new Meat(1, kind, 500, 90, -1, 1).view, hero, 42, 918);
  const hits = (position, attack, zone) =>
    kitchenContact(position, zone.from.x, zone.from.z, zone.to.x, zone.to.z, attack.move);

  const fries = mark('fryVolley', 'rasher');
  const [firstLane, nextLane] = fries.plan.zones;
  assert.ok(firstLane.at < nextLane.at);
  assert.ok(hits(hero, fries, firstLane));
  assert.ok(!hits(hero, fries, nextLane));
  assert.ok(hits({ ...hero, z: nextLane.from.z }, fries, nextLane));

  const pepper = mark('pepperGap', 'meatball');
  const [sweep] = pepper.plan.zones;
  assert.ok(hits(hero, pepper, sweep));
  assert.ok(!hits(hero, pepper, { from: sweep.from, to: sweep.from }));
  assert.ok(!hits(hero, pepper, { from: sweep.to, to: sweep.to }));

  const ice = mark('skateTrace', 'stacker');
  assert.deepEqual(ice.plan.zones.map(zone => zone.to), [ice.turns[0], { x: ice.toX, z: ice.toZ }]);
  assert.ok(ice.plan.zones.every(zone => zone.at > .8));

  const grill = mark('grillCuts', 'stacker');
  const [firstCut, secondCut] = grill.plan.zones;
  assert.ok(firstCut.at < secondCut.at);
  assert.ok(firstCut.from.z < secondCut.from.z && firstCut.to.z > secondCut.to.z);
  assert.ok(grill.plan.zones.every(zone => !hits({ x: 544, z: 90 }, grill, zone)));
});

test('a Queue Guard braces against a front jab and loses its guard during the pop', () => {
  const guard = new Meat(1, 'burger', 500, 90, -1, 1, 500, false, 'drive-thru-burger-pit');
  const hero = new Fighter(1, 430, 90);
  const jab = meatStrike(WEAPONS.bat, false, 1);
  const events = [];
  guard.struck(jab, 1, false, events, hero);
  const bracedDamage = guard.view.maxHp - guard.view.hp;
  assert.ok(bracedDamage < jab.damage);
  assert.ok(events.includes('guard-clank'));

  for (let frame = 0; frame < 180 && guard.view.action !== 'attack'; frame++) {
    guard.tick(1 / 60, 0, [hero], [guard], true, events);
  }
  assert.equal(guard.view.special?.move, 'queueJack');
  const health = guard.view.hp;
  guard.struck(jab, 1, false, [], hero);
  assert.equal(health - guard.view.hp, jab.damage);
});

test('a Big Hock Bruiser crosses its trace before the ice becomes dangerous', () => {
  const bruiser = new Meat(1, 'stacker', 500, 90, -1, 1, 500, false, 'freezer-loading-dock');
  const hero = new Fighter(1, 430, 90);
  const events = [];
  const tick = () => bruiser.tick(1 / 60, 0, [hero], [bruiser], true, events);
  for (let frame = 0; frame < 180 && bruiser.view.action !== 'attack'; frame++) tick();
  const mark = bruiser.view.special;
  assert.equal(mark?.move, 'skateTrace');
  const bend = mark.turns[0];
  hero.view.x = bend.x;
  hero.view.z = bend.z;
  for (let frame = 0; frame < 120 && bruiser.view.actionProgress < SKATE_TRACE_END + .07; frame++) tick();
  assert.equal(bruiser.view.action, 'attack');
  assert.ok(Math.hypot(bruiser.view.x - bend.x, bruiser.view.z - bend.z) > 35);
  assert.equal(hero.view.hp, hero.view.maxHp);
  for (let frame = 0; frame < 120 && bruiser.view.action === 'attack'; frame++) tick();
  assert.ok(hero.view.hp < hero.view.maxHp);
});

test('the Freezer holds the opening shot until the first skater enters with reinforcements', () => {
  const level = PUBLISHED_LEVELS.find(level => level.id === 'freezer-loading-dock');
  const game = new Brawl(level, [1], () => .99);
  const first = level.encounters[0];
  const openingIds = new Set(game.view.enemies.map(enemy => enemy.id));
  for (let frame = 0; frame < 60 * 25; frame++) {
    const view = game.view;
    const hero = view.heroes[0];
    assert.equal(view.phase, 'fight');
    assert.equal(view.cameraLeft, 0);
    if (game.drainEvents().includes('reinforcements')) {
      assert.equal(view.remaining, first.followUp.enemies[0]);
      assert.equal(view.departures.length, 0);
      assert.ok(view.enemies.every(enemy => !openingIds.has(enemy.id)));
      assert.equal(view.enemies[0].kind, 'stacker');
      return;
    }
    assert.ok(view.enemies.every(enemy => enemy.kind === 'chop'));
    const distance = enemy => Math.hypot(enemy.x - hero.x, (enemy.z - hero.z) * 1.5);
    const target = view.enemies.filter(enemy => enemy.hp > 0 && enemy.x >= 0 && enemy.x <= 960)
      .sort((a, b) => distance(a) - distance(b))[0];
    const input = { ...IDLE_INPUT, explosion: hero.anger >= 100 };
    if (target) {
      const dx = target.x - hero.x, dz = target.z - hero.z;
      input.x = Math.abs(dx) > 56 || dx * hero.facing < 0 ? Math.sign(dx) : 0;
      input.z = Math.abs(dz) > 18 ? Math.sign(dz) : 0;
      const swing = Math.abs(dx) < 103 && Math.abs(dz) < 30 && frame % 8 === 0;
      input.heavy = swing && hero.stamina >= 50;
      input.light = swing && !input.heavy;
    }
    game.update(1 / 60, { 1: input });
  }
  assert.fail('the first wave did not finish');
});

test('older authored encounters load without spawning their retired checkpoint cooler', () => {
  const old = structuredClone(source);
  old.levels = old.levels.filter(level => level.id !== 'poolside-bbq-ambush');
  const encounters = old.levels.find(level => level.id === 'sausage-alley').encounters;
  for (const [index, enemies] of [[6, 7, 8, 9], [20, 24, 28, 32], [30, 35, 40, 45], [12, 15, 18, 21]].entries()) {
    encounters[index].enemies = enemies;
  }
  encounters[1].roster = ['sausage', 'burger'];
  encounters[1].cooler = true;
  delete encounters[2].followUp;
  encounters[3].roster = ['burger', 'sausage'];
  const { sausageAlley } = readLevelCatalog(old);
  delete encounters[1].cooler;
  assert.deepEqual(sausageAlley.encounters, encounters);
});

test('invalid scripts are rejected at the offending field', () => {
  const invalid = (change, error) => {
    const catalog = structuredClone(source);
    const stage = catalog.levels.find(level => level.id === 'sausage-alley');
    change(stage, stage.encounters, catalog);
    assert.throws(() => readLevelCatalog(catalog), error);
  };
  invalid((stage, _, catalog) => catalog.levels.push(stage), /duplicate id/);
  invalid((_, fights) => fights[1].id = fights[0].id, /duplicate id/);
  invalid((_, fights) => fights[0].stop = 0, /first stop/);
  invalid((_, fights) => fights[1].stop = 960, /advance 650/);
  invalid((_, fights) => fights[1].stop = 1911, /advance 650/);
  invalid((_, fights) => fights[0].roster = [], /roster/);
  invalid((_, fights) => fights[0].roster = ['baron'], /roster/);
  invalid((_, fights) => fights[0].roster = ['colonel'], /roster/);
  invalid((_, fights) => fights[0].enemies = [2, 3, 4], /counts for 1, 2, 3 and 4/);
  invalid((_, fights) => fights[0].enemies[0] = -1, /1–45 regulars/);
  invalid((_, fights) => fights[0].enemies[0] = 1.5, /1–45 regulars/);
  invalid((_, fights) => fights[0].enemies[3] = 46, /1–45 regulars/);
  invalid((_, fights) => fights[0].enemies[0] = fights[0].enemies[1] + 1, /must not decrease/);
  invalid((_, fights) => fights.at(-1).enemies[0] = 0, /1–45 regulars/);
  for (const index of [0, 1, 2, 3]) {
    invalid((_, fights) => {
      const counts = [20, 25, 30, 35];
      counts[index]--;
      fights.find(fight => fight.id === 'sausage-stampede').enemies = counts;
    }, /expected enough regulars for peak crowds/);
  }
  invalid((_, fights) => delete fights.at(-1).boss, /expected one final boss/);
  invalid((_, fights) => fights[0].boss = 'baron', /only in the last fight/);
  invalid((_, fights) => fights.at(-1).boss = 'unknown-chef', /expected a Meat Hunt boss/);
  invalid((_, fights) => fights.at(-1).boss = 'chicken', /expected a Meat Hunt boss/);
  invalid((_, fights) => fights.at(-1).boss = 'steak', /expected Baron at the dock/);
  invalid((_, fights) => fights.at(-1).boss = 'colonel', /expected Baron at the dock/);
  invalid((_, __, catalog) => catalog.levels.find(level => level.id === 'poolside-bbq-ambush')
    .encounters.at(-1).boss = 'baron', /expected Colonel at the side gate/);
  invalid((_, fights) => fights[0].cooler = 'required', /optional boolean/);
  invalid((_, fights) => fights[0].waves = [], /waves: unsupported field/);
  invalid((_, fights) => fights.at(-1).followUp = fights[2].followUp, /follow-up waves require a regular encounter/);
  invalid((_, fights) => fights[2].followUp.enemies[3] = 45, /positive, nondecreasing opening count/);
  invalid((_, fights) => fights[0].puzzle = { mandatory: true }, /no soloFallback/);
  invalid((_, fights) => fights[0].puzzles = [{ mandatory: true, soloFallback: 'lever' }], /custom puzzles are unsupported/);
  invalid(stage => stage.status = 'draft', /missing published/);
});

function sandbox(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'meat-levels-test-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const file = join(cwd, 'src/meat/level-catalog.json');
  mkdirSync(join(cwd, 'src/meat'), { recursive: true });
  mkdirSync(join(cwd, 'public'), { recursive: true });
  const save = data => writeFileSync(file, JSON.stringify(data));
  save(source);
  const script = fileURLToPath(new URL('../scripts/meat-levels.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
  return { cwd, file, run, save, load: () => JSON.parse(readFileSync(file, 'utf8')) };
}

test('level:new inserts after the requested level, and publication requires replacing placeholders', t => {
  const { run, save, load } = sandbox(t);
  const add = id => run('new', '--area', 'meat-hunt', '--id', id, '--after', 'sausage-alley');
  assert.equal(add('cold-store').status, 0);
  assert.equal(add('pickle-shed').status, 0);
  assert.equal(run('check').status, 0);
  const data = load();
  const start = data.levels.findIndex(level => level.id === 'sausage-alley');
  assert.deepEqual(data.levels.slice(start + 1, start + 3).map(level => level.id), ['pickle-shed', 'cold-store']);
  const draft = data.levels[start + 1];
  assert.equal(draft.status, 'draft');
  assert.ok(!readLevelCatalog(data).published.some(level => level.id === draft.id));
  draft.status = 'published';
  save(data);
  assert.match(run('check').stderr, /replace placeholder before publishing/);
  for (const field of ['name', 'intro', 'exit']) draft[field] = `Pickle Shed ${field}`;
  draft.encounters.forEach(fight => { fight.landmark = fight.id; });
  save(data);
  assert.equal(run('check').status, 0);
  const stage = readLevelCatalog(load()).published.find(level => level.id === draft.id);
  assert.ok(stage);
  const party = new Brawl(stage, [1, 2, 3]);
  assert.equal(party.view.landmark, stage.encounters[0].landmark);
  assert.equal(party.view.remaining, stage.encounters[0].enemies[2]);
});

test('failed creation leaves the catalog intact and will not take another writer’s reservation', t => {
  const { file, run } = sandbox(t);
  const before = readFileSync(file, 'utf8');
  const add = (...args) => run('new', '--area', 'meat-hunt', ...args);
  assert.match(add('--id', 'sausage-alley').stderr, /duplicate id/);
  assert.match(add('--id', '../oops').stderr, /lowercase slugs/);
  assert.match(add('--id', 'pickle-shed', '--after', 'absent').stderr, /no --after level/);
  writeFileSync(`${file}.new`, 'other writer');
  assert.match(add('--id', 'pickle-shed').stderr, /another writer/);
  assert.equal(readFileSync(file, 'utf8'), before);
  assert.equal(readFileSync(`${file}.new`, 'utf8'), 'other writer');
});

test('CLI diagnoses missing asset paths and explicitly rejects even existing custom assets', t => {
  const { cwd, run, load, save } = sandbox(t);
  const data = load();
  data.levels.find(level => level.id === 'sausage-alley').assets = ['/dock.jpg'];
  save(data);
  const missing = run('check');
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /missing or invalid public asset "\/dock.jpg"/);
  writeFileSync(join(cwd, 'public/dock.jpg'), '');
  const existing = run('check');
  assert.equal(existing.status, 1);
  assert.match(existing.stderr, /custom assets are unsupported/);
  assert.doesNotMatch(existing.stderr, /missing/);
});
