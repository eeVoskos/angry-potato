import assert from 'node:assert/strict';
import test from 'node:test';
import { Brawl } from '../src/meat/brawl.ts';
import { Fighter, IDLE_INPUT, meatStrike } from '../src/meat/brawlHeroes.ts';
import { Meat } from '../src/meat/brawlEnemies.ts';
import { noise } from '../src/meat/ink.ts';
import { DODGE, HEAVY_COST, HEAVY_RELEASE, MAX_STAMINA, PLAYER_MAX_HP, STAMINA_PER_SECOND, SWING } from '../src/game/combatBalance.ts';
import { WEAPONS } from '../src/data/weapons.ts';
import { BOSS_KO, MOB_FALL_SECONDS } from '../src/game/koTiming.ts';
import { GRAVITY, HERO_MOTION, PLAYER_JUMP_VY, PLAYER_SPEED } from '../src/game/heroMotion.ts';
import { HEIGHT_PIXELS, LANE_PIXELS, PIXELS } from '../src/meat/chapterProjection.ts';
import { CHICKEN_KICK, COLONEL_SLAM, EXPLOSION_RADIUS_X, EXPLOSION_RADIUS_Z } from '../src/meat/contracts.ts';
import { betweenKitchenPoints, dockBumpers, kitchenContact, MOVES, SPLIT_EXPOSURE, SPOON_SWEEP } from '../src/meat/kitchenMoves.ts';
import catalog from '../src/meat/level-catalog.json' with { type: 'json' };

const dt = 1 / 60;
const seats = [1, 2, 3, 4];
const alley = catalog.levels.find(level => level.id === 'sausage-alley');
const poolside = catalog.levels.find(level => level.id === 'poolside-bbq-ambush');
const input = values => ({ ...IDLE_INPUT, ...values });
const batStrike = (damage, heavy = true) => ({ ...meatStrike(WEAPONS.bat, heavy, 1), damage });
const weaponHit = event => event === 'hit_bat' || event === 'hit_heavy' || event === 'hit_slice';
const encounter = (options = {}) => ({
  id: 'shop', landmark: 'Shop', stop: 960, enemies: [1, 1, 1, 1], roster: ['burger'], ...options,
});
const level = (...encounters) => ({ ...alley, id: 'test-brawl', encounters });

function play(view, frame) {
  const inputs = {};
  for (const h of view.heroes) {
    const distance = m => Math.hypot(m.x - h.x, 1.6 * (m.z - h.z));
    const [m] = view.enemies.filter(m => m.hp > 0 && m.action !== 'launched').sort((a, b) => distance(a) - distance(b));
    const cmd = input({ x: 1 });
    if (m) {
      const dx = m.x - h.x, dz = m.z - h.z;
      cmd.x = Math.abs(dx) > 45 || h.facing !== Math.sign(dx) ? Math.sign(dx) : 0;
      cmd.z = Math.abs(dz) > 8 ? Math.sign(dz) : 0;
      if (Math.abs(dx) < 100 && Math.abs(dz) < 35 && frame % 8 === 0) {
        if (m.kind === 'sausage' && h.stamina >= HEAVY_COST) cmd.heavy = true;
        else cmd.light = true;
      }
      cmd.jump = (m.action === 'roll' || (m.action === 'windup' && m.actionProgress > 0.7)) && Math.abs(dx) < 160;
    }
    inputs[h.slot] = cmd;
  }
  return inputs;
}

function until(game, done, controls = () => ({}), limit = 60 * 60) {
  for (let frame = 0; frame < limit; frame++) {
    const view = game.view;
    if (done(view)) return view;
    game.update(dt, controls(view, frame));
  }
  assert.fail(`condition not reached: ${JSON.stringify(game.view)}`);
}

test('coarse solo steering reaches both finales without drops and can finish with seeded ketchup', t => {
  for (const [stage, reactionFrames, drops] of [
    [alley, 15, false], [alley, 20, false], [alley, 30, false], [alley, 15, true], [alley, 20, true], [alley, 30, true],
    [poolside, 15, false], [poolside, 15, true], [poolside, 30, true],
  ]) {
    const game = new Brawl(stage, [1], drops ? noise(1) : () => .99);
    let x = 1, z = 0, swings = 0, blasts = 0, frame = 0;
    const clearHp = [];
    for (; frame < 60 * 240; frame++) {
      const view = game.view, h = view.heroes[0];
      const events = game.drainEvents();
      if (events.includes('clear')) clearHp.push(h.hp);
      if (!drops && events.includes('checkpoint') && clearHp.length) assert.equal(h.hp, clearHp.at(-1));
      if (events.includes('explosion')) blasts++;
      if (view.phase === 'won' || view.phase === 'lost') break;
      const buttons = {};
      // Reconsider movement and tap an attack only 2–4 times per second.
      // No telegraph reads, stamina checks or pin selection.
      if (frame % reactionFrames === 0) {
        const distance = m => Math.hypot(m.x - h.x, (m.z - h.z) * 1.5);
        const target = view.enemies.filter(m => m.hp && m.action !== 'launched' &&
          m.x >= view.cameraLeft && m.x <= view.cameraLeft + 960).sort((a, b) => distance(a) - distance(b))[0];
        x = view.phase === 'travel' ? 1 : 0;
        z = 0;
        if (target) {
          const dx = target.x - h.x, dz = target.z - h.z;
          x = Math.abs(dx) > 52 || dx * h.facing < 0 ? Math.sign(dx) : 0;
          z = Math.abs(dz) > 20 ? Math.sign(dz) : 0;
          if (Math.abs(dx) < 110 && Math.abs(dz) < 45) {
            buttons.heavy = ++swings % 3 === 0;
            buttons.light = !buttons.heavy;
            buttons.explosion = h.anger >= 100;
          }
        }
      }
      game.update(dt, { 1: input({ x, z, ...buttons }) });
    }
    const v = game.view;
    t.diagnostic(`${Math.round(reactionFrames / 60 * 1000)}ms decisions (${drops ? 'seed 1' : 'no drops'}): ` +
      `${v.phase} at ${v.landmark}, ${(frame * dt).toFixed(1)}s; ` +
      `${v.remaining} remaining; HP on clears ${clearHp.join('/')}; ${blasts} blasts.`);
    assert.ok(v.phase === 'won' || v.phase === 'lost');
    if (drops || reactionFrames === 15) {
      assert.equal(v.encounterIndex, stage.encounters.length - 1);
      assert.equal(v.phase, 'won');
    }
    if (stage === alley && drops && reactionFrames === 30) assert.ok(frame * dt >= 90, 'half-second solo decisions still get a full fight');
  }
});

test('all party sizes can clear the route with continuous side entrances and the authored threat budget', t => {
  for (const size of seats) {
    const game = new Brawl(alley, seats.slice(0, size), noise(size));
    const kinds = new Map(), events = [], fell = new Set(), fled = new Set();
    const sides = new Set();
    let previous = new Map();
    let regularBudget = 0, queuedAtLastFightFrame = 0;
    const crowdLimit = [14, 18, 22, 26][size - 1];
    const mixedLimit = [6, 8, 10, 12][size - 1];
    let bossHp, peak = 0, visiblePeak = 0, mixedPeak = 0, frames = 0, fightFrames = 0, firstHit, friendlyBowls = 0;
    until(game, v => v.phase === 'won', (v, frame) => {
      assert.notEqual(v.phase, 'lost');
      const effects = game.drainEvents();
      if (firstHit === undefined && effects.some(weaponHit)) firstHit = frame * dt;
      if (effects.includes('bowl') && ![...previous.values()].some(m => m.action === 'roll')) {
        friendlyBowls += effects.filter(e => e === 'bowl').length;
      }
      events.push(...effects);
      frames++;
      const atDock = v.encounterIndex === alley.encounters.length - 1;
      if (effects.includes('checkpoint')) {
        regularBudget += v.remaining - Number(atDock);
        if (atDock) {
          assert.equal(v.enemies.length, size + 2);
          assert.equal(fell.size, [62, 76, 86, 93][size - 1], 'pre-dock fights guarantee the bulk of the crowd');
        }
      }
      if (v.phase === 'fight') {
        fightFrames++;
        queuedAtLastFightFrame = v.remaining - v.enemies.filter(m => m.hp > 0).length;
      }
      peak = Math.max(peak, v.enemies.length);
      const inside = m => m.x >= v.cameraLeft && m.x <= v.cameraLeft + 960;
      const visible = v.enemies.filter(m => m.hp > 0 && inside(m)).length;
      visiblePeak = Math.max(visiblePeak, visible);
      assert.ok(v.enemies.length + v.departures.length <= crowdLimit);
      if (v.encounterIndex === 1) {
        mixedPeak = Math.max(mixedPeak, visible);
        assert.ok(v.enemies.length + v.departures.length <= mixedLimit);
      }
      const threats = v.enemies.filter(m => ['roll', 'attack', 'windup'].includes(m.action));
      const hasBoss = threats.some(m => m.kind === 'baron');
      assert.ok(threats.length <= (hasBoss ? 2 : [2, 2, 3, 3][size - 1]));
      if (atDock) assert.ok(v.enemies.length + v.departures.length <= size + 2);
      for (const h of v.heroes) {
        assert.ok(h.x - v.cameraLeft >= 32 && h.x - v.cameraLeft <= 928);
        assert.ok(h.z >= 0 && h.z <= 180);
      }
      for (const m of v.enemies) {
        if (!kinds.has(m.id)) {
          assert.equal(m.action, 'entry');
          assert.ok(m.x <= v.cameraLeft - 90 || m.x >= v.cameraLeft + 1050);
          sides.add(m.x < v.cameraLeft ? 'left' : 'right');
          assert.ok(v.heroes.every(h => !h.hp || Math.hypot(h.x - m.x, h.z - m.z) > 120));
          kinds.set(m.id, m.kind);
        }
        const last = previous.get(m.id);
        if (last?.action === 'entry') {
          assert.ok(Math.abs(last.x - m.x) < 12, 'no teleport on ingress, including a bat interrupt');
        }
        if (m.action === 'retreat') {
          assert.equal(v.phase, 'boss-ko');
          assert.ok(m.hp > 0);
          fled.add(m.id);
        } else if (!inside(m)) assert.equal(m.action, 'entry');
        if (m.action === 'windup') {
          const inset = { sausage: 42, burger: 54, baron: 78, chop: 42, stacker: 72 }[m.kind];
          assert.ok(m.x >= v.cameraLeft + inset && m.x <= v.cameraLeft + 960 - inset);
        }
        if (m.kind === 'baron') bossHp = m.maxHp;
        else assert.equal(m.maxHp, { burger: 100, sausage: 86, chop: 82, stacker: 190 }[m.kind]);
      }
      const current = new Map([...v.enemies, ...v.departures].map(m => [m.id, m]));
      for (const m of v.departures) {
        const last = previous.get(m.id);
        assert.equal(m.hp, 0);
        assert.equal(m.action, 'dying');
        assert.ok(v.phase === 'fight' || v.phase === 'boss-ko');
        assert.ok(m.actionProgress >= 0 && m.actionProgress <= 1);
        assert.ok(!v.enemies.some(enemy => enemy.id === m.id));
        if (!fell.has(m.id)) {
          assert.equal(m.actionProgress, 0);
          fell.add(m.id);
        } else {
          assert.ok(m.actionProgress > last.actionProgress);
          assert.equal(m.facing, last.facing);
          assert.equal(m.z, last.z);
        }
      }
      for (const [id, last] of previous) {
        if (current.has(id)) continue;
        if (last.action === 'retreat') {
          assert.ok(last.x < v.cameraLeft || last.x > v.cameraLeft + 960);
          continue;
        }
        assert.equal(last.action, 'dying', 'each defeat went through the visible fall');
        const duration = last.kind === 'baron' ? BOSS_KO.end : MOB_FALL_SECONDS;
        assert.ok(last.actionProgress * duration + dt >= duration - 1e-9);
      }
      previous = current;
      return play(v, frame);
    }, 60 * 240);
    events.push(...game.drainEvents());
    const expected = [75, 93, 106, 116][size - 1];
    assert.equal(regularBudget, expected);
    assert.equal(kinds.size, expected + 1 - queuedAtLastFightFrame);
    assert.equal(fell.size + fled.size, kinds.size);
    assert.equal(peak, crowdLimit);
    assert.equal(mixedPeak, mixedLimit);
    assert.ok(visiblePeak >= peak - 1);
    assert.ok(friendlyBowls > 0, 'at least one enemy was bowled by a player-launched sausage');
    assert.equal(sides.size, 2);
    assert.ok(firstHit < 1.5);
    assert.equal(bossHp, [525, 760, 920, 1050][size - 1]);
    assert.equal(events.filter(e => e === 'ko').length, fell.size);
    assert.equal(events.filter(e => e === 'clear').length, alley.encounters.length);
    assert.ok(events.includes('launch') && events.includes('bowl') && events.includes('won'));
    assert.equal(events.filter(e => e === 'reinforcements').length, 1);
    assert.ok([...kinds.values()].includes('chop') && [...kinds.values()].includes('stacker'));
    t.diagnostic(`${size}P: ${(frames * dt).toFixed(1)}s to exit; ${(fightFrames * dt).toFixed(1)}s in combat; ` +
      `${firstHit.toFixed(2)}s to opening hit; ${visiblePeak} peak onscreen; ${game.view.bowled} bowls.`);
    assert.deepEqual(game.drainEvents(), []);
  }
});

test('time a guard-and-counter run that reads visible telegraphs and lines up bat shots', t => {
  for (const size of seats) {
    const game = new Brawl(alley, seats.slice(0, size), noise(size));
    let frames = 0;
    until(game, v => v.phase === 'won', (v, frame) => {
      assert.notEqual(v.phase, 'lost');
      frames++;
      const inputs = {};
      for (const h of v.heroes) {
        const distance = m => Math.hypot(m.x - h.x, 1.5 * (m.z - h.z));
        const foes = v.enemies.filter(m => m.hp > 0 && m.action !== 'launched' && m.x >= v.cameraLeft && m.x <= v.cameraLeft + 960)
          .sort((a, b) => distance(a) - distance(b));
        const target = foes[0];
        const cmd = input({ x: 1 });
        if (target) {
          const dx = target.x - h.x, dz = target.z - h.z;
          const threat = foes.find(m => (m.action === 'roll' || m.action === 'attack' ||
            (m.action === 'windup' && m.actionProgress > .58)) &&
            (h.x - m.x) * m.facing > 0 && Math.abs(m.z - h.z) < 32 && distance(m) < (m.kind === 'burger' ? 90 : 153));
          if (threat && h.stamina > 16) {
            cmd.block = true;
            cmd.x = h.facing === -threat.facing ? 0 : -threat.facing;
          } else {
            cmd.x = Math.abs(dx) > 52 || h.facing !== Math.sign(dx) ? Math.sign(dx) : 0;
            cmd.z = Math.abs(dz) > 12 ? Math.sign(dz) : 0;
            if (frame % 12 === 0 && Math.abs(dx) < 80 && Math.abs(dz) < 32) {
              const pins = foes.some(m => (m.x - target.x) * Math.sign(dx) > 0 &&
                Math.abs(m.x - target.x) < 530 && Math.abs(m.z - target.z) <= 32);
              cmd.explosion = h.anger >= 100;
              cmd.heavy = !cmd.explosion && (target.kind === 'burger' || (target.kind === 'sausage' && pins)) && h.stamina >= HEAVY_COST;
              cmd.light = !cmd.heavy;
            }
          }
        }
        inputs[h.slot] = cmd;
      }
      return inputs;
    }, 60 * 240);
    assert.ok(game.drainEvents().includes('block'));
    t.diagnostic(`${size}P guard-and-counter: ${(frames * dt).toFixed(1)}s to exit.`);
  }
});

test('the full Poolside route clears with one to four players, mixed crews and immediate reinforcements', t => {
  for (const size of seats) {
    const game = new Brawl(poolside, seats.slice(0, size), noise(size));
    const seen = new Set(), effects = [], peaks = [0, 0, 0, 0];
    const regularCaps = [2, 2, 3, 3], crowdCaps = [14, 18, 22, 26];
    let frames = 0, firstHit, checkpoint = 0;
    until(game, v => v.phase === 'won', (v, frame) => {
      const events = game.drainEvents();
      effects.push(...events);
      if (events.some(weaponHit)) firstHit ??= frame * dt;
      assert.notEqual(v.phase, 'lost', `${size}P at ${v.landmark}`);
      if (events.includes('checkpoint')) {
        assert.equal(v.encounterIndex, checkpoint++);
        const authored = poolside.encounters[v.encounterIndex];
        assert.equal(v.remaining, authored.enemies[size - 1] + Number(Boolean(authored.boss)));
        assert.equal(v.revives, [0, 1, 2, 2][size - 1]);
      }
      const inside = v.enemies.filter(m => m.x >= v.cameraLeft && m.x <= v.cameraLeft + 960).length;
      peaks[v.encounterIndex] = Math.max(peaks[v.encounterIndex], inside);
      const threats = v.enemies.filter(m => ['windup', 'leap', 'attack'].includes(m.action));
      assert.ok(threats.length <= (threats.some(m => m.kind === 'colonel') ? 2 : regularCaps[size - 1]));
      assert.ok(v.enemies.length + v.departures.length <= (v.encounterIndex === 3 ? size + 2 : crowdCaps[size - 1]));
      for (const m of v.enemies) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        assert.equal(m.action, 'entry');
        assert.ok(m.x <= v.cameraLeft - 96 || m.x >= v.cameraLeft + 1056);
        if (!v.encounterIndex) assert.equal(m.kind, 'chicken');
        assert.equal(m.maxHp, { chicken: 66, burger: 110, stacker: 148, colonel: [400, 580, 700, 800][size - 1] }[m.kind]);
      }
      frames++;
      if (v.phase === 'boss-ko') return {};
      const inputs = play(v, frame);
      for (const h of v.heroes) {
        // Spend the meter earned by this seat and mix a heavy into its close-range jabs.
        const cmd = inputs[h.slot];
        cmd.explosion = h.anger === 100;
        if (cmd.light && frame % 32 === 0 && h.stamina >= HEAVY_COST) {
          cmd.light = false;
          cmd.heavy = true;
        }
      }
      return inputs;
    }, 60 * 240);
    effects.push(...game.drainEvents());
    assert.ok(peaks[2] >= size + 2 && peaks[2] <= [6, 8, 10, 12][size - 1]);
    assert.equal(peaks[3], size + 2);
    assert.ok(firstHit < 1.5);
    assert.equal(checkpoint, 4);
    assert.ok(effects.includes('chicken-strike') && effects.includes('colonel-strike'));
    for (const event of ['colonel-entry', 'colonel-out', 'won']) assert.equal(effects.filter(e => e === event).length, 1);
    assert.equal(effects.filter(e => e === 'clear').length, 4);
    t.diagnostic(`${size}P: ${(frames * dt).toFixed(1)}s to victory; ` +
      `${firstHit.toFixed(2)}s to first hit; visible crowds ${peaks.join('/')}.`);
  }
});

test('the crowd fights release simultaneous attacks and each boss can commit alongside one aide', () => {
  for (const size of seats) {
    const slots = seats.slice(0, size);
    const guard = Object.fromEntries(slots.map(s => [s, input({ block: true })]));
    for (const stop of [...alley.encounters.slice(-2), ...poolside.encounters.slice(-2)]) {
      const game = new Brawl(level(stop), slots);
      const expected = stop.boss ? 2 : [2, 2, 3, 3][size - 1];
      until(game, v => {
        const attacks = v.enemies.filter(m => ['roll', 'attack', 'leap'].includes(m.action));
        return attacks.length === expected && (!stop.boss || attacks.some(m => m.kind === stop.boss));
      }, () => guard);
    }
  }
});

test('a full arena uses the party cap, reserves budget by checkpoint, and never repeats a held button', () => {
  const crowd = level(encounter({ enemies: [40, 40, 40, 40] }));
  for (const size of seats) {
    const game = new Brawl(crowd, seats.slice(0, size));
    assert.equal(game.view.revives, [0, 1, 2, 2][size - 1]);
    assert.equal(game.view.enemies.length, [14, 18, 22, 26][size - 1]);
    assert.equal(game.view.remaining, 40);
  }
  const a = new Brawl(alley, [2, 4], noise(1)), b = new Brawl(alley, [2, 4], noise(1));
  const inputs = { 2: input({ light: true, x: -1 }), 4: input({ heavy: true, x: 1, z: 1 }) };
  a.update(0.5, inputs);
  for (let i = 0; i < 60; i++) b.update(dt / 2, inputs);
  assert.deepEqual(a.view, b.view);
  const events = a.drainEvents();
  assert.deepEqual(events, b.drainEvents());
  assert.equal(events.filter(e => e === 'light').length, 1);
  assert.equal(events.filter(e => e === 'heavy').length, 1);
  assert.equal(a.view.heroes[0].facing, -1);
  assert.equal(a.view.heroes[1].facing, 1);
  b.update(dt / 2, { 2: input({ jump: true }) });
  b.update(dt / 2, {});
  assert.ok(b.drainEvents().includes('jump'), 'a sub-tick press survives release');
});

test('each fighter owns its light combo; jump, guard and dodge defend independently', () => {
  const a = new Fighter(1, 60, 90), b = new Fighter(2, 60, 90);
  const strikes = [[], []], events = [];
  for (let i = 0; i < 60; i++) {
    a.sample(input({ light: i === 0 || i === 16 || i === 33 }));
    b.sample(input({ light: i === 32 }));
    for (const [n, hero] of [a, b].entries()) {
      const strike = hero.tick(dt, events);
      if (strike && strikes[n].length < hero.view.comboStep) strikes[n].push(strike.damage);
    }
  }
  const jab = WEAPONS.bat.damage;
  assert.deepEqual(strikes, [[jab, jab, Math.round(jab * 1.35)], [jab]]);
  a.sample(input({ block: true }));
  a.tick(dt, events);
  assert.ok(a.hit(12, -1, events));
  assert.equal(a.view.hp, PLAYER_MAX_HP - 3);
  assert.equal(a.view.stamina, MAX_STAMINA);
  assert.equal(a.view.anger, 12);
  b.sample(input({ jump: true }));
  for (let n = 0; n < 12; n++) b.tick(dt, events);
  assert.ok(b.view.height > 23);
  assert.equal(b.hit(12, 1, events), false);
  b.sample(input({}));
  for (let n = 0; n < 40; n++) b.tick(dt, events);
  const beforeDodge = b.view.x;
  b.sample(input({ dodge: true, x: -1 }));
  b.tick(dt, events);
  assert.equal(b.view.action, 'dodge');
  assert.equal(b.hit(12, 1, events), false);
  assert.ok(b.view.x < beforeDodge);
  assert.equal(b.view.stamina, MAX_STAMINA);
  assert.equal(b.view.anger, 0);
});

test('walk and jump use the pitched shot’s world scale and Waterpark’s gravity-first integration', () => {
  const hero = new Fighter(1, 200, 25), events = [];
  hero.sample(input({ x: .6, z: .8, jump: true }));
  let land = 0;
  for (let frame = 1; frame <= 60; frame++) {
    hero.tick(dt, events);
    const t = frame * dt;
    const y = Math.max(0, PLAYER_JUMP_VY * t - GRAVITY * dt * dt * frame * (frame + 1) / 2);
    assert.ok(Math.abs(hero.view.height - HEIGHT_PIXELS * y) < 1e-8);
    assert.ok(Math.abs(hero.view.x - (200 + PIXELS * PLAYER_SPEED * .6 * t)) < 1e-8);
    assert.ok(Math.abs(hero.view.z - (25 + LANE_PIXELS * PLAYER_SPEED * HERO_MOTION.depthRatio * .8 * t)) < 1e-8);
    if (!hero.view.height && !land) land = frame;
  }
  assert.equal(land, 48);
  assert.deepEqual(events, ['jump']);
});

test('a directed dodge ignores steering during its roll and carries the original decaying velocity afterward', () => {
  const hero = new Fighter(1, 320, 20), events = [];
  hero.sample(input({ x: -.3, z: .4, dodge: true }));
  const rollTicks = Math.ceil(DODGE.duration / dt);
  const stepX = -.6 * HERO_MOTION.dodgeSpeedX * dt * PIXELS;
  const stepZ = .8 * HERO_MOTION.dodgeSpeedZ * dt * LANE_PIXELS;
  let x = 320, z = 20;
  for (let frame = 0; frame < rollTicks + 12; frame++) {
    hero.tick(dt, events);
    const carry = Math.pow(HERO_MOTION.velocityAfterOneSecond, Math.max(0, frame - rollTicks) * dt);
    x += stepX * carry;
    z += stepZ * carry;
    assert.ok(Math.abs(hero.view.x - x) < 1e-8 && Math.abs(hero.view.z - z) < 1e-8);
    hero.sample(input(frame < rollTicks - 1 ? { x: 1, z: -1 } : {}));
  }
  assert.deepEqual(events, ['dodge']);
});

test('a held shield guards either side with nonlethal chip, protection and anger but no stamina cost', () => {
  const hero = new Fighter(1, 200, 90, 8), events = [];
  hero.sample(input({ block: true }));
  hero.tick(dt, events);
  for (const [damage, direction, hp] of [[1, -1, 6], [12, 1, 3], [80, 1, 1]]) {
    assert.equal(hero.hit(damage, direction, events), true);
    assert.equal(hero.view.hp, hp);
    assert.equal(hero.view.stamina, MAX_STAMINA);
    assert.equal(hero.view.invulnRemaining, .32);
    assert.equal(hero.hit(damage, -direction, events), false);
    for (let i = 0; i < 20; i++) hero.tick(dt, events);
  }
  assert.equal(hero.view.anger, 36);
  assert.deepEqual(events, ['block', 'block', 'block']);
});

test('a light swing hits both opponents once; a heavy still selects one sausage as the bowling ball', () => {
  for (const button of ['light', 'heavy']) {
    const game = new Brawl(level(encounter({ enemies: [2, 2, 2, 2], roster: ['sausage'] })), [1]);
    until(game, v => v.enemies.every(m => m.x >= 65));
    game.update(dt, { 1: input({ [button]: true }) });
    game.update(.4, {});
    const events = game.drainEvents();
    if (button === 'light') {
      assert.deepEqual(game.view.enemies.map(m => m.maxHp - m.hp), [WEAPONS.bat.damage, WEAPONS.bat.damage]);
      assert.equal(game.view.heroes[0].anger, 2);
    } else {
      assert.equal(events.filter(e => e === 'launch').length, 1);
      assert.ok(events.includes('bowl'));
    }
  }
});

test('reversing during a swing turns the hitbox before contact; only a landed swing builds anger', () => {
  for (const button of ['light', 'heavy']) {
    const game = new Brawl(level(encounter()), [2]);
    until(game, v => v.heroes[0].x - v.enemies[0].x < 62);
    game.update(dt, { 2: input({ x: 1, [button]: true }) });
    assert.equal(game.view.heroes[0].facing, 1);
    assert.equal(game.view.heroes[0].anger, 0);
    game.update(0.24, { 2: input({ x: -1 }) });
    const h = game.view.heroes[0], m = game.view.enemies[0];
    assert.equal(h.facing, -1);
    assert.equal(m.maxHp - m.hp, button === 'heavy' ? WEAPONS.bat.heavyDamage : WEAPONS.bat.damage);
    assert.equal(h.anger, button === 'heavy' ? 2 : 1);
  }
});

test('Waterpark bat spends two bolts, releases at contact, and keeps jabs available through delayed recharge', () => {
  const fighter = new Fighter(1, 300, 90);
  const events = [];
  const tick = keys => {
    fighter.sample(input(keys));
    return fighter.tick(dt, events);
  };
  const duration = SWING.heavyDuration / WEAPONS.bat.speed;
  const frames = Math.ceil(duration / dt);
  for (let swing = 1; swing <= 2; swing++) {
    for (let i = 1; i <= frames; i++) {
      const strike = tick({ heavy: i === 1 });
      const progress = i * dt / duration;
      assert.equal(Boolean(strike), progress >= HEAVY_RELEASE && progress <= SWING.heavyEnd);
      assert.equal(events.filter(e => e === 'heavy').length, progress >= HEAVY_RELEASE ? swing : swing - 1);
      assert.equal(fighter.view.stamina, MAX_STAMINA - swing * HEAVY_COST);
    }
  }
  tick({ heavy: true });
  assert.equal(fighter.view.action, 'idle');
  tick({ light: true, x: -1 });
  assert.equal(fighter.view.action, 'light');
  assert.equal(fighter.view.comboStep, 1);
  assert.equal(fighter.view.walkPhase, 15 * dt);
  for (let i = 2; i < 60; i++) tick({});
  const rechargeSeconds = (frames - 1) * dt + 1 - duration - SWING.rechargeDelay;
  assert.ok(Math.abs(fighter.view.stamina - STAMINA_PER_SECOND * rechargeSeconds) < 1e-8);
  assert.equal(fighter.view.walkPhase, 0);
});

test('a turn and dodge can cancel a winding bat with empty stamina; dodge locks direction until it ends', () => {
  const fighter = new Fighter(2, 300, 90), events = [];
  fighter.sample(input({ heavy: true }));
  fighter.tick(dt, events);
  fighter.sample(input({}));
  while (fighter.view.action === 'heavy') fighter.tick(dt, events);
  events.length = 0;
  fighter.sample(input({ heavy: true }));
  fighter.tick(dt, events);
  fighter.sample(input({ dodge: true, x: -1 }));
  fighter.tick(dt, events);
  assert.equal(fighter.view.action, 'dodge');
  assert.equal(fighter.view.stamina, 0);
  assert.equal(fighter.view.invulnRemaining, DODGE.invuln);
  const start = fighter.view.x;
  for (let i = 1; i < Math.ceil(DODGE.cooldown / dt); i++) {
    fighter.sample(input({ x: 1, dodge: i === 20 }));
    assert.equal(fighter.tick(dt, events), null);
    if (i * dt < DODGE.duration) assert.equal(fighter.view.facing, -1);
    if (i === 5) assert.ok(fighter.view.x < start);
  }
  fighter.sample(input({ dodge: true, x: 1 }));
  fighter.tick(dt, events);
  assert.equal(fighter.view.action, 'dodge');
  assert.equal(fighter.view.facing, 1);
  assert.deepEqual(events, ['dodge', 'dodge']);
});

test('a freshly pressed full meter blasts nearby enemies once and leaves a close partner and their charge intact', () => {
  const game = new Brawl(level(encounter({ enemies: [6, 6, 6, 6] })), [1, 2]);
  const held = { 1: input({ explosion: true }) };
  const firstHit = until(game, v => v.heroes[0].hp < PLAYER_MAX_HP, () => held);
  assert.equal(firstHit.heroes[0].anger, 33); // One 12-damage burger check.
  until(game, v => v.heroes.every(h => h.anger === 100), () => held);
  game.update(dt, held);
  const charging = game.drainEvents();
  assert.equal(charging.filter(e => e === 'anger-full').length, 2);
  assert.ok(!charging.includes('explosion'));
  game.update(dt, {});
  const before = game.view, [caster, partner] = before.heroes;
  assert.ok(Math.hypot(partner.x - caster.x, partner.z - caster.z) < 50);
  game.update(dt / 2, held);
  game.update(dt / 2, {});
  const after = game.view;
  assert.deepEqual(game.drainEvents(), ['explosion']);
  assert.deepEqual(after.heroes.map(h => h.hp), before.heroes.map(h => h.hp));
  assert.deepEqual(after.heroes.map(h => h.anger), [0, 100]);
  assert.deepEqual(after.heroes.map(h => h.blastProgress), [1, 0]);
  const victims = before.enemies.filter(m => Math.hypot((m.x - caster.x) / EXPLOSION_RADIUS_X,
    (m.z - caster.z) / EXPLOSION_RADIUS_Z) <= 1);
  assert.ok(victims.some(m => m.x < caster.x) && victims.some(m => m.x > caster.x));
  for (const m of victims) {
    const pushed = after.enemies.find(other => other.id === m.id);
    assert.ok(pushed.hp < m.hp && pushed.hp > 0);
    assert.ok((pushed.x - m.x) * (m.x - caster.x) > 0);
    assert.ok((pushed.z - m.z) * (m.z - caster.z) > 0);
    assert.equal(pushed.action, 'stunned');
  }
  game.update(0.25, {});
  assert.ok(game.view.heroes[0].blastProgress > 0 && game.view.heroes[0].blastProgress < 1);
  game.update(0.35, {});
  assert.equal(game.view.heroes[0].blastProgress, 0);
  assert.deepEqual(game.view.enemies.map(m => m.hp), after.enemies.map(m => m.hp));
  assert.ok(!game.drainEvents().includes('explosion'));
  game.retryCheckpoint([1, 2]);
  assert.ok(game.view.heroes.every(h => h.anger === 0 && h.blastProgress === 0));
});

test('blast center, rim, boss armor and out-of-range lanes use the Waterpark damage falloff', () => {
  const hero = new Fighter(1, 350, 15), events = [];
  const center = new Meat(1, 'burger', 350, 15, 1, 1);
  const rim = new Meat(2, 'burger', 350 - EXPLOSION_RADIUS_X, 15, 1, 1);
  const wide = new Meat(3, 'burger', 350 + EXPLOSION_RADIUS_X + 1, 15, 1, 1);
  const deep = new Meat(4, 'burger', 350, 16 + EXPLOSION_RADIUS_Z, 1, 1);
  const boss = new Meat(5, 'baron', 350, 15, -1, 1);
  const wounded = new Meat(6, 'sausage', 358, 20, -1, 1);
  wounded.view.hp = 15;
  for (const m of [center, rim, wide, deep, boss, wounded]) m.blasted(hero.view, events);
  assert.deepEqual([center, rim, wide, deep, boss].map(m => m.view.maxHp - m.view.hp), [90, 43, 0, 0, 120]);
  assert.equal(boss.view.action, 'stunned');
  boss.tick(dt, 0, [hero], [boss], true, events);
  assert.ok(boss.view.x > hero.view.x);
  assert.equal(wounded.view.hp, 0);
  assert.equal(events.filter(e => e === 'ko').length, 1);
});

test('one lethal bat launch can hit a whole pack once apiece without clipping its owner or another lane', () => {
  const slug = new Meat(1, 'sausage', 120, 90, -1, 1);
  const hero = new Fighter(1, 220, 90);
  const pins = [170, 235, 295, 350].map((x, i) => new Meat(i + 2, 'burger', x, 90, -1, 1));
  const outside = new Meat(9, 'burger', 270, 131, -1, 1);
  const pack = [slug, ...pins, outside], events = [];
  slug.struck(batStrike(slug.view.hp), 1, true, events, hero);
  for (let i = 0; i < 70; i++) slug.tick(dt, 0, [hero], pack, false, events);
  assert.equal(slug.view.hp, 0);
  assert.equal(slug.view.action, 'dying');
  assert.equal(slug.canBeHit(0), false);
  assert.equal(slug.threatening, false);
  slug.struck(batStrike(99), -1, true, events, hero);
  slug.blasted(hero.view, events);
  assert.equal(slug.view.action, 'dying');
  assert.equal(events.filter(e => e === 'ko').length, 1);
  assert.equal(hero.view.hp, PLAYER_MAX_HP);
  assert.equal(hero.view.anger, 10); // Bat contact and four player-launched pins.
  assert.deepEqual(pins.map(m => m.view.maxHp - m.view.hp), [30, 30, 30, 30]);
  assert.equal(outside.view.hp, outside.view.maxHp);
  assert.equal(events.filter(e => e === 'bowl').length, 4);
});

test('the last lethal ball flies to rest and gets a fresh regular fall before the gate opens', () => {
  let rolls = 0;
  const game = new Brawl(level(encounter({ roster: ['sausage'] })), [1], () => { rolls++; return 0; });
  const kill = until(game, v => v.remaining === 0, (v, i) => {
    const h = v.heroes[0], m = v.enemies[0], dx = m.x - h.x, dz = m.z - h.z;
    const swing = Math.abs(dx) < 90 && Math.abs(dz) < 32 && i % 9 === 0;
    return { 1: input({ x: Math.abs(dx) > 55 || h.facing !== Math.sign(dx) ? Math.sign(dx) : 0,
      z: Math.abs(dz) > 12 ? Math.sign(dz) : 0, heavy: swing && m.hp <= WEAPONS.bat.heavyDamage,
      light: swing && m.hp > WEAPONS.bat.heavyDamage }) };
  });
  assert.equal(kill.enemies[0].action, 'launched');
  assert.deepEqual(kill.departures, []);
  assert.equal(rolls, 0);
  const lastBall = kill.enemies[0];
  const fall = until(game, v => v.departures.length, v => {
    assert.equal(v.phase, 'fight');
    assert.equal(v.enemies[0].action, 'launched');
    assert.equal(v.enemies[0].hp, 0);
    return {};
  });
  const body = fall.departures[0];
  assert.deepEqual(fall.enemies, []);
  assert.equal(body.id, lastBall.id);
  assert.equal(body.facing, lastBall.facing);
  assert.equal(body.z, lastBall.z);
  assert.ok((body.x - lastBall.x) * body.facing > 40);
  assert.equal(body.actionProgress, 0);
  assert.equal(fall.pickups.length, 1);
  assert.deepEqual([fall.pickups[0].x, fall.pickups[0].z], [body.x, body.z]);
  game.update(Math.floor(MOB_FALL_SECONDS / dt) * dt, {});
  assert.equal(game.view.phase, 'fight');
  assert.ok(game.view.departures[0].actionProgress > .95);
  game.update(dt, {});
  assert.equal(game.view.phase, 'travel');
  assert.deepEqual(game.view.departures, []);
  assert.equal(game.drainEvents().filter(e => e === 'ko').length, 1);
  assert.equal(rolls, 1, 'one roll at the visible start of the fall');
});

test('a support between stationary partners holds its mark; crossing enemies pass in different lanes', () => {
  const a = new Fighter(1, 330, 90), b = new Fighter(2, 490, 90);
  const support = new Meat(2, 'sausage', 377.5, 90, 1, 2);
  let turns = 0;
  for (let i = 0; i < 240; i++) {
    const facing = support.view.facing;
    support.tick(dt, 0, [a, b], [support], false, []);
    if (support.view.facing !== facing) turns++;
  }
  assert.ok(turns <= 1, `stationary co-op target caused ${turns} reversals`);

  a.view.x = 400;
  b.view.x = 550;
  const pack = [new Meat(1, 'burger', 390, 90, 1, 2), new Meat(2, 'burger', 560, 90, -1, 2)];
  const walk = () => {
    for (const m of pack) {
      const { x, z } = m.view;
      m.tick(dt, 0, [a, b], pack, true, []);
      assert.ok(Math.abs(m.view.x - x) < 3.1 && Math.abs(m.view.z - z) < 2.3);
    }
  };
  walk();
  a.view.x = 630;
  b.view.x = 320;
  for (let i = 0; i < 90 && pack[0].view.x <= pack[1].view.x; i++) walk();
  assert.ok(pack[0].view.x > pack[1].view.x);
  assert.ok(Math.abs(pack[0].view.z - pack[1].view.z) > 16);
});

test('hostile rollers lock their lane; Baron exposes a sustained punish window on a gang collision or miss', () => {
  for (const kind of ['sausage', 'baron']) {
    for (const collide of [true, false]) {
      const roller = new Meat(1, kind, 285, 90, -1, 1);
      const pin = new Meat(2, 'burger', 180, 90, 1, 1);
      const pack = collide ? [roller, pin] : [roller];
      const target = new Fighter(1, 95, 90);
      const events = [];
      for (let n = 0; n < 240 && roller.view.action !== 'windup'; n++) roller.tick(dt, 0, [target], pack, true, events);
      assert.equal(roller.view.action, 'windup');
      const { z, facing } = roller.view;
      target.view.x = 420;
      target.view.z = 155;
      for (let n = 0; n < 240 && roller.view.action !== 'stunned'; n++) {
        roller.tick(dt, 0, [target], pack, true, events);
        assert.equal(roller.view.facing, facing);
        assert.equal(roller.view.z, z);
      }
      assert.equal(roller.view.action, 'stunned');
      assert.equal(pin.view.hp < pin.view.maxHp, collide);
      assert.equal(target.view.hp, target.view.maxHp);
      if (kind === 'baron') {
        assert.ok(events.includes('stun'));
        const hp = roller.view.hp;
        roller.struck(batStrike(24), 1, false, events);
        for (let i = 0; i < 110; i++) roller.tick(dt, 0, [target], pack, true, events);
        assert.equal(roller.view.hp, hp - 24);
        assert.equal(roller.view.action, 'stunned');
        roller.tick(1.85 - dt * 110 + 1e-9, 0, [target], pack, true, events);
        assert.equal(roller.view.action, 'move');
      }
    }
  }
});

test('a chicken crouches before its hop; the forward kick hits only on descent and a sidestep leaves a punish', () => {
  for (const defense of ['stand', 'sidestep', 'shield']) {
    const bird = new Meat(1, 'chicken', 300, 90, 1, 1);
    const hero = new Fighter(1, 410, 90), events = [];
    const tick = () => {
      hero.tick(dt, events);
      bird.tick(dt, 0, [hero], [bird], true, events);
    };
    for (let i = 0; i < 120 && bird.view.action !== 'windup'; i++) tick();
    const m = bird.view;
    assert.equal(m.action, 'windup');
    const { x, z, facing, landingX, landingZ } = m;
    assert.equal(landingZ, z);
    assert.ok(landingX > x && landingX < hero.view.x);
    hero.sample(input({ z: Number(defense === 'sidestep'), block: defense === 'shield' }));
    let crouch = 0;
    while (m.action === 'windup' && crouch++ < 60) {
      assert.deepEqual([m.x, m.z, m.landingX, m.landingZ], [x, z, landingX, landingZ]);
      tick();
      assert.equal(hero.view.hp, hero.view.maxHp);
    }
    assert.equal(crouch, Math.ceil(.46 / dt));
    assert.equal(m.action, 'leap');
    assert.deepEqual(events, ['windup', 'chicken-strike']);
    for (let i = 0; i < 60 && m.action === 'leap'; i++) {
      assert.equal(m.facing, facing);
      assert.equal(m.z, z);
      assert.equal(m.landingX, landingX);
      if (m.actionProgress < CHICKEN_KICK.fromProgress) assert.equal(hero.view.hp, hero.view.maxHp);
      tick();
    }
    assert.equal(m.action, 'stunned');
    assert.equal(m.x, landingX);
    assert.equal(m.landingX, undefined);
    const loss = { stand: 10, sidestep: 0, shield: 3 }[defense];
    assert.equal(hero.view.maxHp - hero.view.hp, loss);
    assert.equal(events.filter(e => e === 'hurt' || e === 'block').length, Number(loss > 0));
    // The bird stays grounded and punishable whether the kick connected or missed.
    for (let i = 0; i < 29; i++) tick();
    assert.equal(m.action, 'stunned');
    bird.struck(batStrike(20, false), -1, false, events);
    assert.equal(m.hp, m.maxHp - 20);
    assert.equal(m.action, 'hurt');
    assert.equal(events.at(-1), 'chicken-hurt');
  }
});

test('Colonel marks one spot, clears the lane in flight, then slams once and stays exposed on hit or miss', () => {
  for (const sidestep of [false, true]) {
    const boss = new Meat(1, 'colonel', 300, 60, 1, 2);
    const target = new Fighter(1, 550, 110), heroes = [target], events = [];
    const tick = () => {
      for (const hero of heroes) hero.tick(dt, events);
      boss.tick(dt, 0, heroes, [boss], true, events);
    };
    const m = boss.view;
    for (let i = 0; i < 180 && m.action !== 'windup'; i++) tick();
    assert.equal(m.action, 'windup');
    const { x, z, landingX, landingZ } = m;
    assert.deepEqual([landingX, landingZ], [target.view.x, target.view.z]);
    const jab = batStrike(20, false);
    boss.struck(jab, -1, false, events);
    assert.ok(m.maxHp - m.hp < jab.damage, 'the boss is braced before takeoff');
    target.sample(input({ x: Number(sidestep) }));
    // These seats stand under the flight and just outside a corner of the marked ellipse.
    const under = new Fighter(2, x + .15 * (landingX - x), z + .15 * (landingZ - z));
    const corner = new Fighter(3, landingX + COLONEL_SLAM.radiusX * .8, landingZ - COLONEL_SLAM.radiusZ * .8);
    heroes.push(under, corner);
    let crouch = 0;
    while (m.action === 'windup' && crouch++ < 90) {
      assert.deepEqual([m.x, m.z, m.landingX, m.landingZ], [x, z, landingX, landingZ]);
      tick();
    }
    assert.equal(crouch, Math.ceil(.82 / dt));
    assert.equal(m.action, 'leap');
    assert.deepEqual(events, ['windup', 'colonel-tell', 'colonel-hurt']);
    let flight = 0;
    while (m.action === 'leap' && flight++ < 90) {
      assert.ok(heroes.every(h => h.view.hp === h.view.maxHp), 'no contact before touchdown');
      assert.deepEqual([m.landingX, m.landingZ], [landingX, landingZ]);
      if (m.actionProgress > .25 && m.actionProgress < .75) assert.equal(boss.canBeHit(0), false);
      tick();
    }
    assert.equal(flight, Math.ceil(.64 / dt));
    assert.equal(events.at(-1), 'colonel-strike');
    assert.equal(m.action, 'stunned');
    assert.deepEqual([m.x, m.z, m.landingX, m.landingZ], [landingX, landingZ, undefined, undefined]);
    assert.equal(target.view.hp, target.view.maxHp - (sidestep ? 0 : 17));
    assert.ok([under, corner].every(h => h.view.hp === h.view.maxHp));
    assert.equal(events.filter(e => e === 'hurt').length, Number(!sidestep));
    assert.equal(events.includes('roll'), false);
    const hp = m.hp;
    boss.struck(jab, -1, false, events);
    assert.equal(m.hp, hp - jab.damage);
    for (let i = 0; i < 95; i++) tick();
    assert.equal(m.action, 'stunned');
    assert.equal(events.filter(e => e === 'hurt').length, Number(!sidestep));
    for (let i = 0; i < 3; i++) tick();
    assert.equal(m.action, 'move');
  }
});

test('Baron passes a braced shield once and crashes into a fresh pin farther down the locked lane', () => {
  const guard = new Fighter(1, 345, 90);
  guard.sample(input({ x: -1, block: true }));
  guard.tick(dt, []);
  guard.sample(input({ block: true }));
  const boss = new Meat(1, 'baron', 180, 90, 1, 1);
  const overlapping = new Meat(2, 'burger', 180, 90, 1, 1);
  const pin = new Meat(3, 'burger', 472, 90, -1, 1);
  const pack = [boss, overlapping, pin], events = [];
  for (let i = 0; i < 240 && boss.view.action !== 'stunned'; i++) {
    if (boss.view.action === 'move') overlapping.view.x = boss.view.x + 2;
    guard.tick(dt, events);
    boss.tick(dt, 0, [guard], pack, true, events);
  }
  assert.equal(guard.view.hp, guard.view.maxHp - 5);
  assert.equal(events.filter(e => e === 'block').length, 1);
  assert.equal(overlapping.view.hp, overlapping.view.maxHp);
  assert.ok(boss.view.x > guard.view.x && pin.view.hp < pin.view.maxHp);
  assert.equal(boss.view.action, 'stunned');
});

test('a blocked burger check skids away and cuts to a different depth before its next tell', () => {
  const guard = new Fighter(1, 250, 90);
  guard.sample(input({ block: true }));
  const burger = new Meat(7, 'burger', 325, 90, -1, 1), events = [];
  const step = () => {
    guard.tick(dt, events);
    burger.tick(dt, 0, [guard], [burger], true, events);
  };
  for (let i = 0; i < 180 && !events.includes('block'); i++) step();
  const contactX = burger.view.x, contactZ = burger.view.z;
  assert.ok(events.includes('block'));
  for (let i = 0; i < 22; i++) step();
  assert.ok(burger.view.x - contactX > 45);
  let cut = 0;
  for (let i = 0; i < 180 && burger.view.action !== 'windup'; i++) {
    step();
    cut = Math.max(cut, Math.abs(burger.view.z - contactZ));
  }
  assert.ok(cut > 32);
  assert.equal(burger.view.action, 'windup');
});

test('waitingFor identifies the missing seats after three seconds; retry rescales only the current stop', () => {
  const game = new Brawl(level(encounter(), encounter({ stop: 1910, enemies: [3, 5, 7, 9], boss: 'baron' })), [1, 3]);
  until(game, v => v.phase === 'travel', play);
  const forward = { 1: input({ x: 1 }) };
  until(game, v => v.heroes[0].x >= Math.min(1032, v.cameraLeft + 927), () => forward);
  game.update(2.8, {});
  assert.deepEqual(game.view.waitingFor, []);
  game.update(0.3, {});
  assert.deepEqual(game.view.waitingFor, [3]);
  until(game, v => v.encounterIndex === 1, v => {
    for (const h of v.heroes) assert.ok(h.x >= v.cameraLeft + 32 && h.x <= v.cameraLeft + 928);
    return { ...forward, 3: input({ x: 1 }) };
  });
  assert.equal(game.view.remaining, 6);
  game.retryCheckpoint([3]);
  assert.equal(game.view.remaining, 4);
  assert.equal(game.view.revives, 0);
  assert.equal(game.view.encounterIndex, 1);
  assert.equal(game.view.cameraLeft, 950);
  assert.deepEqual(game.view.heroes.map(h => h.slot), [3]);
  game.update(120, {});
  assert.equal(game.view.phase, 'lost');
  assert.deepEqual(game.view.heroes.map(h => h.action), ['down']);
  game.retryCheckpoint([3]);
  assert.equal(game.view.heroes[0].hp, PLAYER_MAX_HP);
  assert.equal(game.view.phase, 'fight');
});

test('a wounded solo fighter carries the same HP into the next encounter', () => {
  const game = new Brawl(level(encounter(), encounter({ stop: 1680, boss: 'baron' })), [1], () => .99);
  until(game, v => v.heroes[0].hp < PLAYER_MAX_HP);
  const clear = until(game, v => v.phase === 'travel', play);
  const hp = clear.heroes[0].hp;
  assert.ok(hp > 0 && hp < PLAYER_MAX_HP);
  const dock = until(game, v => v.encounterIndex === 1, play);
  assert.equal(dock.heroes[0].hp, hp);
});

test('a party already at the gate on last hit stays in shot through the fall, scroll and next checkpoint', () => {
  for (const slots of [[1], [2, 4]]) {
    const game = new Brawl(level(encounter(), encounter({ stop: 1680, boss: 'baron' })), slots);
    until(game, v => v.heroes.every(h => h.x >= 927),
      () => Object.fromEntries(slots.map(slot => [slot, input({ x: 1 })])));
    const kill = until(game, v => v.departures.length, (v, i) => {
      const m = v.enemies[0];
      return Object.fromEntries(v.heroes.map(h => {
        const dx = m.x - h.x, dz = m.z - h.z;
        return [h.slot, input({ x: h.x < 915 ? 1 : h.facing !== Math.sign(dx) ? Math.sign(dx) : 0,
          z: Math.abs(dz) > 8 ? Math.sign(dz) : 0, light: Math.abs(dx) < 78 && Math.abs(dz) < 32 && i % 9 === 0 })];
      }));
    });
    assert.ok(kill.heroes.every(h => h.x >= 892));
    let before = kill, panTicks = 0;
    for (let i = 0; before.encounterIndex === 0 && i < 220; i++) {
      game.update(dt, Object.fromEntries(slots.map(slot => [slot, input({ x: 1 })])));
      const v = game.view;
      if (before.phase === 'fight') assert.equal(v.cameraLeft, 0);
      else panTicks++;
      assert.ok(v.cameraLeft >= before.cameraLeft && v.cameraLeft - before.cameraLeft <= 300 * dt + 1e-9);
      for (const [i, h] of v.heroes.entries()) {
        assert.ok(h.x >= v.cameraLeft + 32 && h.x <= v.cameraLeft + 928);
        assert.ok(Math.abs(before.heroes[i].x - h.x) < 8);
        assert.equal(h.z, before.heroes[i].z);
      }
      before = v;
    }
    assert.equal(before.encounterIndex, 1);
    assert.equal(before.cameraLeft, 720);
    assert.ok(panTicks >= 144);
    assert.equal(before.enemies.find(m => m.kind === 'baron').action, 'entry');
    game.retryCheckpoint([slots[0]]);
    assert.deepEqual(game.view.departures, []);
    assert.equal(game.view.heroes[0].x, game.view.cameraLeft + 146);
    assert.equal(game.view.enemies.find(m => m.kind === 'baron').maxHp, 460);
  }
});

function checkBossVictory(stage) {
  const finale = stage.encounters.at(-1);
  let rolls = 0;
  const game = new Brawl({ ...stage, encounters: [finale] }, [1, 3], () => { rolls++; return .99; });
  for (const retry of [true, false]) {
    let previous, rollsBeforeBossKO;
    const ko = until(game, v => v.phase === 'boss-ko', (v, frame) => {
      previous = v;
      rollsBeforeBossKO = rolls;
      game.drainEvents();
      return play({ ...v, enemies: v.enemies.filter(m => m.kind === finale.boss) }, frame);
    });
    assert.ok(previous.remaining > previous.enemies.filter(m => m.hp > 0).length, 'more reinforcements were queued');
    assert.ok(ko.enemies.some(m => m.action === 'retreat' && m.x > ko.cameraLeft + 50 && m.x < ko.cameraLeft + 910));
    assert.ok(ko.heroes.every(h => h.x < ko.cameraLeft + 890), 'nobody is at the exit');
    assert.equal(game.drainEvents().filter(e => e === 'ko').length, 1, 'only the boss was knocked out on the lethal hit');
    assert.equal(ko.remaining, 0);
    const boss = v => v.departures.find(m => m.kind === finale.boss);
    assert.equal(boss(ko).actionProgress, 0);
    previous = ko;
    const ticksBeforeEnd = Math.ceil(BOSS_KO.end / dt) - 1;
    for (let i = 0; i < ticksBeforeEnd; i++) {
      game.update(dt, {});
      const v = game.view;
      assert.equal(v.phase, 'boss-ko');
      assert.equal(v.remaining, 0);
      assert.equal(v.cameraLeft, ko.cameraLeft);
      assert.deepEqual(v.heroes.map(h => h.hp), ko.heroes.map(h => h.hp));
      assert.ok(boss(v).actionProgress > boss(previous).actionProgress);
      for (const m of v.enemies) {
        const last = previous.enemies.find(aide => aide.id === m.id);
        assert.equal(m.action, 'retreat');
        assert.equal(m.hp, last.hp);
        assert.ok((m.x - last.x) * last.facing > 0);
      }
      for (const last of previous.enemies) {
        if (!v.enemies.some(m => m.id === last.id)) {
          assert.ok(last.x < v.cameraLeft - 50 || last.x > v.cameraLeft + 1010, 'whole sprite left the shot');
        }
      }
      previous = v;
    }
    assert.ok(boss(previous).actionProgress * BOSS_KO.end >= BOSS_KO.burst);
    assert.deepEqual(previous.enemies, []);
    assert.equal(rolls, rollsBeforeBossKO, 'no rolls for the boss, fleeing aides or canceled reinforcements');
    if (retry) {
      game.retryCheckpoint([3]);
      assert.equal(game.view.phase, 'fight');
      assert.deepEqual(game.view.departures, []);
      assert.equal(game.view.remaining, finale.enemies[0] + 1);
      assert.equal(game.view.enemies.length, 3);
      assert.ok(game.view.enemies.every(m => m.action === 'entry' && m.hp === m.maxHp));
      assert.equal(game.view.revives, 0);
    } else {
      game.update(dt * 3, {});
      assert.equal(game.view.phase, 'won');
      assert.deepEqual(game.view.departures, []);
      assert.deepEqual(game.drainEvents(), ['clear', 'won']);
      game.update(10, {});
      assert.deepEqual(game.drainEvents(), []);
    }
  }
}
for (const stage of [alley, poolside]) {
  const finale = stage.encounters.at(-1);
  test(`beating ${finale.boss} with escorts cancels reinforcements and wins once, with no exit input`,
    () => checkBossVictory(stage));
}

test('a last lethal bowling shot beats a same-tick shoulder check, even with the party already down', () => {
  for (const allDown of [false, true]) {
    const game = new Brawl(level(encounter({ boss: 'baron', enemies: [7, 9, 10, 11], roster: ['burger', 'sausage'] })), [1, 2]);
    const [hero, patient] = game.heroes;
    const [boss, checker, ball] = game.pack;
    // Stage the one-tick race after ingress: the check already committed;
    // the lethally batted ball will touch the Baron on its next flight tick.
    for (const m of game.pack) m.tick(3, 0, game.heroes, game.pack, false, []);
    patient.hit(patient.view.hp, 1, []);
    patient.view.reviveProgress = .5;
    checker.view.x = hero.view.x + 45;
    checker.view.z = hero.view.z;
    for (let i = 0; i < 180 && checker.view.action !== 'attack'; i++) {
      checker.tick(dt, 0, game.heroes, game.pack, true, []);
    }
    assert.equal(checker.view.action, 'attack');
    assert.ok(Math.abs(checker.view.x - hero.view.x) <= 65);
    hero.view.hp = 12; // Exactly one shoulder check.
    if (allDown) hero.hit(12, 1, []);
    boss.view.hp = 30; // Exactly one bowling contact.
    boss.view.x = 490;
    ball.view.x = 464;
    ball.view.z = boss.view.z;
    ball.struck(batStrike(ball.view.hp), 1, true, [], hero);
    game.drainEvents();

    game.update(dt, {});
    const v = game.view;
    assert.equal(v.phase, 'boss-ko');
    assert.equal(v.heroes[0].hp, allDown ? 0 : 12);
    assert.equal(v.heroes[1].reviveProgress, 0);
    assert.equal(v.departures.find(m => m.id === boss.view.id).actionProgress, 0);
    assert.equal(v.enemies.find(m => m.id === checker.view.id).action, 'retreat');
    assert.equal(v.enemies.find(m => m.id === ball.view.id).action, 'launched');
    assert.equal(game.drainEvents().filter(e => e === 'ko').length, 1);
    const landed = until(game, v => v.departures.some(m => m.id === ball.view.id));
    const body = landed.departures.find(m => m.id === ball.view.id);
    assert.equal(body.actionProgress, 0);
    assert.ok(body.x > 490);
    game.update(Math.floor(MOB_FALL_SECONDS / dt) * dt, {});
    assert.ok(game.view.departures.find(m => m.id === body.id).actionProgress > .95);
    game.update(BOSS_KO.end, {});
    assert.equal(game.view.phase, 'won');
    assert.deepEqual(game.drainEvents(), ['clear', 'won']);
  }
});

test('late seats join beside the party in travel; checkpoint budgets change at the next fight', () => {
  const game = new Brawl(level(encounter(), encounter({ stop: 1910, enemies: [3, 5, 7, 9], boss: 'baron' })),
    [3], noise(1), { 2: 'hammer', 3: 'sword' });
  game.joinDuringTravel(2);
  assert.deepEqual(game.view.heroes.map(h => h.slot), [3]);
  until(game, v => v.phase === 'travel', play);
  until(game, v => v.cameraLeft >= 120, () => ({ 3: input({ x: 1 }) }));
  const camera = game.view.cameraLeft;
  for (const slot of [2, 1, 4]) {
    const before = game.view;
    game.joinDuringTravel(slot, slot === 4 ? 'mace' : undefined);
    const after = game.view, newcomer = after.heroes.find(h => h.slot === slot);
    assert.ok(newcomer.hp > 0);
    assert.equal(after.cameraLeft, camera);
    assert.ok(newcomer.x >= camera + 32 && newcomer.x <= camera + 928 && newcomer.z >= 0 && newcomer.z <= 180);
    assert.ok(before.heroes.some(h => Math.hypot(h.x - newcomer.x, h.z - newcomer.z) <= 56));
    assert.equal(after.revives, 0);
    assert.equal(after.remaining, 0);
    game.joinDuringTravel(slot);
    assert.deepEqual(game.view, after);
  }
  assert.deepEqual(game.view.heroes.map(h => h.slot), seats);
  const loadout = () => game.view.heroes.map(h => [h.slot, h.weaponId]);
  const equipped = [[1, 'bat'], [2, 'hammer'], [3, 'sword'], [4, 'mace']];
  assert.deepEqual(loadout(), equipped);
  until(game, v => v.encounterIndex === 1, play);
  assert.equal(game.view.remaining, 10);
  assert.equal(game.view.revives, 2);
  assert.equal(game.view.enemies.find(m => m.kind === 'baron').maxHp, 920);
  assert.deepEqual(loadout(), equipped);
  game.retryCheckpoint([4, 2]);
  assert.deepEqual(loadout(), [equipped[1], equipped[3]]);
  game.retryCheckpoint([3, 1, 4, 2]);
  assert.deepEqual(loadout(), equipped);
});

test('independent seats land their own light damage, at their own weapon speed, with source-correct impact sounds', () => {
  for (const loadout of [{ 1: 'axe', 3: 'bat', 4: 'sword' }, { 2: 'mace', 3: 'hammer', 4: 'axe' }]) {
    const slots = Object.keys(loadout).map(Number);
    const game = new Brawl(level(encounter()), slots, noise(1), loadout);
    const commands = {};
    game.pack = game.heroes.map(({ view: h }, i) => {
      Object.assign(h, { x: 150 + 290 * i, z: 90, facing: 1 });
      commands[h.slot] = input({ light: true });
      return new Meat(i + 1, 'burger', h.x + 50, h.z, -1, slots.length);
    });
    for (let frame = 1; frame <= 24; frame++) {
      game.update(dt, frame === 1 ? commands : {});
      const sounds = [];
      for (const [i, h] of game.view.heroes.entries()) {
        const weapon = WEAPONS[loadout[h.slot]];
        const contact = Math.ceil(SWING.lightContact * SWING.lightDuration / weapon.speed / dt);
        assert.equal(h.weaponId, weapon.id);
        assert.equal(game.pack[i].view.hp, game.pack[i].view.maxHp - (frame >= contact ? weapon.damage : 0));
        assert.equal(h.anger, frame >= contact ? 1 : 0);
        if (frame === contact) sounds.push(weapon.hitSound);
      }
      assert.deepEqual(game.drainEvents().filter(weaponHit).sort(), sounds.sort());
    }
  }
});

test('each equipped heavy releases on time: piercing lunge, single bowling ball, whirlwind, bonk or area quake', () => {
  // Two sausages in line, a burger behind, one across the lane, one at the outer quake radius.
  const offsets = [[38, 0], [94, 0], [-64, 0], [0, 28], [-208, 0], [0, 76]];
  const hits = {
    sword: [true, true, false, true, false, false],
    bat: [true, false, false, true, false, false],
    axe: [true, true, true, true, false, false],
    mace: [true, true, false, true, false, false],
    hammer: [true, true, true, true, true, false],
  };
  for (const weapon of Object.values(WEAPONS)) {
    const game = new Brawl(level(encounter()), [3], noise(1), { 3: weapon.id });
    const hero = game.heroes[0].view;
    Object.assign(hero, { x: 480, z: 90, facing: -1 });
    const contact = Math.ceil(HEAVY_RELEASE * SWING.heavyDuration / weapon.speed / dt);
    game.update((contact - 1) * dt, { 3: input({ heavy: true }) });
    assert.equal(hero.stamina, MAX_STAMINA - HEAVY_COST);
    assert.equal(hero.x, 480);
    assert.ok(!game.drainEvents().includes('heavy'), 'no release swish during windup');
    const targets = offsets.map(([forward, dz], i) => new Meat(i + 1, i < 2 ? 'sausage' : 'burger',
      hero.x + hero.facing * forward, hero.z + dz, 1, 1));
    game.pack = targets;
    game.update(dt, {});
    assert.deepEqual(targets.map(m => m.view.hp),
      targets.map((m, i) => Math.max(0, m.view.maxHp - (hits[weapon.id][i] ? weapon.heavyDamage : 0))), weapon.name);
    const effects = game.drainEvents();
    assert.deepEqual(effects.filter(e => e === 'heavy' || weaponHit(e)), ['heavy', 'hit_heavy']);
    assert.equal(effects.includes('launch'), weapon.id === 'bat');
    assert.equal(targets[0].view.action === 'launched', weapon.id === 'bat');
    if (weapon.id === 'mace') assert.equal(targets[3].view.action, 'stunned');
    game.update(dt, {});
    const releaseSpeed = { sword: 12.5, bat: HERO_MOTION.swingStep, axe: 0, mace: HERO_MOTION.swingStep, hammer: 0 };
    assert.ok(Math.abs(hero.x - (480 - releaseSpeed[weapon.id] * dt * PIXELS)) < 1e-8);
    game.update(.12, {});
    assert.equal(game.drainEvents().includes('bowl'), weapon.id === 'bat');
  }
});

test('a heavy mace dazes a regular through a follow-up jab and briefly opens a chasing, but not committed, boss', () => {
  const bonk = meatStrike(WEAPONS.mace, true, 0), jab = meatStrike(WEAPONS.sword, false, 1);
  const hero = new Fighter(1, 270, 90, undefined, 'mace');
  for (const kind of ['burger', 'baron', 'colonel']) {
    const m = new Meat(1, kind, 330, 90, -1, 1), events = [];
    const tick = seconds => m.tick(seconds, 0, [hero], [m], false, events);
    m.struck(bonk, 1, false, events, hero);
    assert.equal(m.view.action, 'stunned');
    const window = WEAPONS.mace.stunDuration * (kind === 'burger' ? .94 : .45);
    tick(.15);
    const hp = m.view.hp;
    m.struck(jab, 1, false, events);
    assert.equal(m.view.hp, hp - jab.damage);
    tick(window - .15 - dt);
    assert.equal(m.view.action, 'stunned');
    tick(dt + 1e-8);
    assert.equal(m.view.action, 'move');
    if (kind === 'burger') continue;
    for (let i = 0; i < 300 && m.view.action !== 'windup'; i++) m.tick(dt, 0, [hero], [m], true, events);
    assert.equal(m.view.action, 'windup');
    m.struck(bonk, 1, false, events, hero);
    assert.equal(m.view.action, 'windup');
  }
});

test('a mixed party can carry its loadout through both Meat Hunt stages', () => {
  const loadout = { 1: 'axe', 2: 'sword', 3: 'hammer', 4: 'mace' };
  for (const stage of [poolside, alley]) {
    const game = new Brawl(stage, seats, noise(3), loadout);
    const sounds = new Set();
    until(game, v => v.phase === 'won', (v, frame) => {
      assert.notEqual(v.phase, 'lost', v.landmark);
      const commands = play(v, frame);
      for (const h of v.heroes) {
        commands[h.slot].explosion = h.anger === 100;
        assert.equal(h.weaponId, loadout[h.slot]);
      }
      const events = game.drainEvents();
      assert.ok(!events.includes('launch'), 'only a bat can make a friendly projectile');
      for (const sound of events.filter(weaponHit)) sounds.add(sound);
      return commands;
    }, 60 * 240);
    assert.deepEqual(sounds, new Set(['hit_slice', 'hit_heavy']));
  }
});

function abandonAndRegroup(game) {
  until(game, v => v.heroes[0].hp === 0, v => {
    const helper = v.heroes[1];
    return { 2: input({ x: helper.x < 414 ? 1 : 0, z: helper.z > 68 ? -1 : 0 }) };
  });
  until(game, v => Math.abs(v.heroes[1].x - v.heroes[0].x) < 14, v => ({
    2: input({ x: Math.sign(v.heroes[0].x - v.heroes[1].x) }),
  }));
}

test('the six rescue stages clear at every party size, awarding one KO victory after the named boss', t => {
  const late = catalog.levels.filter(s => s.area === 'meat-hunt' && s.status === 'published').slice(2);
  assert.deepEqual(late.map(s => s.encounters.at(-1).boss), ['shortorder','doubledeck','ladle','conductor','hock','steak']);
  for (const stage of late) {
    const times = [];
    for (const count of seats) {
      const party = new Brawl(stage,seats.slice(0,count),noise(27),{1:'bat',2:'sword',3:'mace',4:'axe'});
      const seen = new Set(), events = [];
      let frame = 0;
      for (; frame < 60*250 && !['won','lost'].includes(party.view.phase); frame++) {
        const view = party.view;
        seen.add(view.encounterIndex);
        const commands = play(view,frame);
        for (const h of view.heroes) {
          commands[h.slot].explosion = h.anger >= 100;
          if (commands[h.slot].light && h.stamina >= HEAVY_COST && frame%24===0) {
            commands[h.slot].light = false; commands[h.slot].heavy = true;
          }
        }
        party.update(dt,commands);
        events.push(...party.drainEvents());
      }
      const boss = stage.encounters.at(-1).boss;
      assert.equal(party.view.phase,'won',`${stage.name}, ${count}P, ${party.view.landmark}, ${party.view.remaining} remaining`);
      assert.equal(seen.size,stage.encounters.length);
      for (const cue of [`${boss}-entry`,`${boss}-out`,'won']) assert.equal(events.filter(e=>e===cue).length,1);
      times.push(Math.round(frame*dt));
    }
    t.diagnostic(`${stage.name}: ${times.join('/')}s (1–4 seats)`);
  }
});

test('each kitchen fighter commits its mark, hits a standing seat once, misses a sidestep and exposes a recovery', () => {
  for (const [kind, first] of Object.entries({
    rasher:'snap', meatball:'bounce', shortorder:'flip', doubledeck:'cart', ladle:'broth', conductor:'rail', hock:'slalom', steak:'sear',
  })) {
    const cook = new Meat(1,kind,420,80,1,2);
    const front = new Fighter(1,469,83), sidestep = new Fighter(2,474,86), events = [];
    const tick = () => cook.tick(dt,0,[front,sidestep],[cook],true,events);
    for (let n=0;n<160 && cook.view.action !== 'windup';n++) tick();
    const mark = cook.view.special;
    assert.equal(mark?.move,first,kind);
    assert.ok(Object.isFrozen(mark));
    sidestep.view.z = 178;
    // Stay in the written footprint even for a leap whose point of impact
    // is different from the location of the cook at windup.
    if (first !== 'cart' && first !== 'rail' && first !== 'slalom') {
      front.view.x = mark.toX; front.view.z = mark.toZ;
    }
    for (let n=0;n<180 && cook.view.action !== 'stunned';n++) {
      assert.equal(cook.view.special,mark);
      tick();
    }
    assert.equal(cook.view.action,'stunned',kind);
    assert.equal(cook.view.special,undefined);
    assert.ok(front.view.hp < front.view.maxHp,kind);
    assert.equal(sidestep.view.hp,sidestep.view.maxHp,kind);
    assert.equal(events.filter(e => e === `${kind}-strike`).length,1,kind);
    assert.equal(events.filter(e => e === 'hurt').length,1,kind);
  }
});

const bossStages = catalog.levels.filter(s => s.area === 'meat-hunt' && s.status === 'published');

function stagedBoss(kind, heroes = [new Fighter(1, 480, 72)]) {
  const stage = bossStages.find(s => s.encounters.at(-1).boss === kind);
  const boss = new Meat(1, kind, 392, 79, 1, heroes.length, undefined, stage.id === alley.id, stage.id);
  const events = [];
  const advance = actors => boss.tick(dt, 0, heroes, actors ?? [boss], true, events);
  function advanceUntil(done) {
    for (let frame = 0; frame < 400; frame++) {
      if (done(boss.view)) return boss.view;
      advance();
    }
    assert.fail(`${kind}: ${JSON.stringify(boss.view)}`);
  }
  return { boss, heroes, events, advance, advanceUntil };
}

test('the Colonel gives two parade taps before one locked downbeat, then stays in range through his flourish', () => {
  const { boss, heroes: [h], events, advanceUntil } = stagedBoss('colonel');
  const mark = advanceUntil(m => m.action === 'windup').special;
  assert.equal(mark.move, 'parade');
  assert.deepEqual([mark.toX, mark.toZ], [h.view.x, h.view.z]);
  h.view.z = 125;
  advanceUntil(m => m.action === 'attack');
  assert.deepEqual(events, ['windup', 'colonel-tell', 'colonel-beat', 'colonel-beat']);
  advanceUntil(m => m.action === 'stunned');
  assert.equal(events.filter(e => e === 'colonel-strike').length, 1);
  assert.equal(h.view.hp, h.view.maxHp);
  assert.deepEqual([boss.view.x, boss.view.z], [mark.toX, mark.toZ]);
  assert.equal(boss.view.special, mark, 'the same locked mark identifies the flourish');
});

test('Baron can run into a fixed bumper unassisted, bank along two pre-marked legs, or be interrupted by a bowl', () => {
  for (const late of [false, true]) {
    const { boss, heroes: [h], events, advanceUntil } = stagedBoss('baron');
    if (late) boss.view.hp = boss.view.maxHp / 2;
    const mark = advanceUntil(m => m.action === 'windup').special;
    assert.equal(mark.move, late ? 'bank' : 'barrel');
    assert.ok(dockBumpers(0).some(bumper => bumper.x === mark.plan.prop.x && bumper.z === mark.plan.prop.z));
    const [first, second] = mark.plan.zones;
    assert.equal(first.to, mark.plan.prop);
    if (late) {
      assert.equal(second.from, mark.plan.prop);
      assert.equal(mark.turns[0], mark.plan.prop);
      assert.ok((first.to.x - first.from.x) * (second.to.x - second.from.x) <= 0, 'bank reverses at the bumper');
    } else assert.equal(second, undefined);
    h.view.z = 180; // No ball, shield or teammate is required to open the boss.
    advanceUntil(m => m.action === 'stunned');
    assert.equal(h.view.hp, h.view.maxHp);
    assert.deepEqual([boss.view.x, boss.view.z], [mark.toX, mark.toZ]);
    assert.equal(events.filter(e => e === 'baron-beat').length, late ? 1 : 0);
    assert.equal(events.filter(e => e === 'baron-crash').length, 1);
    assert.equal(advanceUntil(m => m.action === 'windup').special.move, 'fork');
  }

  const { boss, heroes: [h], events, advanceUntil } = stagedBoss('baron');
  const mark = advanceUntil(m => m.action === 'attack').special;
  const sausage = new Meat(10, 'sausage', boss.view.x - 60, boss.view.z, 1, 1);
  sausage.struck(batStrike(90), 1, true, events, h);
  for (let i = 0; i < 12 && boss.view.action !== 'stunned'; i++) {
    sausage.tick(dt, 0, [h], [boss, sausage], false, events);
  }
  assert.equal(boss.view.action, 'stunned');
  assert.notEqual(boss.view.x, mark.toX);
  assert.ok(events.includes('bowl') && events.includes('baron-crash'));
});

test('Chef Short Stack and Giant Steak resolve each pre-marked footprint in order', () => {
  for (const [kind, signature, beatCount] of [['shortorder', 'plates', 3], ['steak', 'cross', 2]]) {
    const heroes = Array.from({ length: beatCount }, (_, i) => new Fighter(i + 1, 479 + i, 66));
    const { boss, events, advanceUntil } = stagedBoss(kind, heroes);
    if (kind === 'steak') boss.view.hp = boss.view.maxHp / 2;
    const mark = advanceUntil(m => m.action === 'windup').special;
    assert.equal(mark.move, signature);
    assert.equal(mark.plan.zones.length, beatCount);
    assert.ok(Object.isFrozen(mark.plan.zones) && mark.plan.zones.every(z => Object.isFrozen(z) && Object.isFrozen(z.to)));
    mark.plan.zones.forEach((zone, i) => Object.assign(heroes[i].view, zone.from));
    const cue = `${kind}-strike`;
    for (const [i, zone] of mark.plan.zones.entries()) {
      const before = advanceUntil(m => m.action === 'attack' && m.actionProgress >= zone.at - .055);
      assert.equal(before.special, mark);
      assert.equal(events.filter(e => e === cue).length, i);
      advanceUntil(m => m.action === 'attack' && m.actionProgress >= zone.at);
      assert.equal(events.filter(e => e === cue).length, i + 1);
      assert.ok(heroes[i].view.hp < heroes[i].view.maxHp);
      if (i + 1 < beatCount) assert.equal(heroes[i + 1].view.hp, heroes[i + 1].view.maxHp);
    }
    advanceUntil(m => m.action === 'stunned');
    assert.equal(boss.view.special, mark);
    if (kind === 'steak') {
      assert.ok(mark.plan.zones[0].from.z < mark.plan.zones[0].to.z);
      assert.ok(mark.plan.zones[1].from.z > mark.plan.zones[1].to.z);
      assert.equal(mark.plan.prop, mark.plan.zones[1].to, 'the fork stays at the end of the second cut');
    }
  }
});

test('Double Decker keeps the bottom on the ground and accepts full light damage during Patty Pop', () => {
  const { boss, heroes: [h], advanceUntil } = stagedBoss('doubledeck');
  const mark = advanceUntil(m => m.action === 'windup').special;
  assert.equal(mark.move, 'split');
  const before = boss.view.hp;
  boss.struck(batStrike(40, false), 1, false, [], h);
  assert.equal(before - boss.view.hp, 13);
  advanceUntil(m => m.action === 'attack' && m.exposed);
  assert.ok(boss.canBeHit(0));
  const exposed = boss.view.hp;
  boss.struck(batStrike(40, false), 1, false, [], h);
  assert.equal(exposed - boss.view.hp, 40);
  assert.equal(boss.view.special, mark);
  advanceUntil(m => m.actionProgress >= SPLIT_EXPOSURE.to);
  assert.deepEqual([boss.view.x, boss.view.z], [mark.fromX, mark.fromZ]);
  assert.equal(boss.view.exposed, false);
  assert.ok(h.view.hp < h.view.maxHp, 'the impact belongs to the separately marked patty landing');
});

test('Lady Ladle hits at the moving spoon front and the swept lane behind it is already clear', () => {
  const heroes = [new Fighter(1, 478, 70), new Fighter(2, 478, 70)];
  const { boss, advanceUntil, events } = stagedBoss('ladle', heroes);
  const mark = advanceUntil(m => m.action === 'windup').special;
  const [sweep] = mark.plan.zones;
  assert.equal(mark.move, 'spoon');
  Object.assign(heroes[0].view, { z: 175 });
  Object.assign(heroes[1].view, { z: 175 });
  advanceUntil(m => m.action === 'attack' && m.actionProgress >= .52);
  Object.assign(heroes[0].view, sweep.from);
  Object.assign(heroes[1].view, betweenKitchenPoints(sweep.from, sweep.to, .85));
  advanceUntil(m => m.action === 'stunned');
  assert.equal(mark.plan.prop, sweep.to);
  assert.equal(sweep.at, SPOON_SWEEP.to);
  assert.equal(boss.view.special, mark);
  assert.equal(heroes[0].view.hp, heroes[0].view.maxHp);
  assert.ok(heroes[1].view.hp < heroes[1].view.maxHp);
  assert.equal(events.filter(e => e === 'ladle-strike').length, 1);
});

test('the Conductor vents only the switched lane; Hock is harmless until the marked trace cracks', () => {
  for (const [kind, signature] of [['conductor', 'steam'], ['hock', 'cracks']]) {
    const heroes = [new Fighter(1, 478, 84), new Fighter(2, 480, 84)];
    const { boss, advanceUntil, events } = stagedBoss(kind, heroes);
    const mark = advanceUntil(m => m.action === 'windup').special;
    assert.equal(mark.move, signature);
    const { zones } = mark.plan;
    Object.assign(heroes[0].view, betweenKitchenPoints(zones[0].from, zones[0].to, .55));
    Object.assign(heroes[1].view, { x: mark.toX, z: kind === 'conductor' ? mark.toZ : 178 });
    advanceUntil(m => m.action === 'attack' && m.actionProgress >= zones[0].at - .05);
    assert.equal(heroes[0].view.hp, heroes[0].view.maxHp);
    const impact = kind === 'hock' ? 'hock-beat' : 'conductor-strike';
    assert.ok(!events.includes(impact));
    if (kind === 'hock') {
      assert.deepEqual([boss.view.x, boss.view.z], [mark.toX, mark.toZ]);
      assert.equal(events.filter(e => e === 'hock-strike').length, 1, 'the skate stop sounds before the crack');
    } else assert.equal(zones[0].from.z, zones[0].to.z);
    advanceUntil(m => m.action === 'stunned');
    assert.equal(heroes[0].view.maxHp - heroes[0].view.hp, 18);
    assert.equal(heroes[1].view.hp, heroes[1].view.maxHp);
    assert.equal(events.filter(e => e === impact).length, 1);
  }
});

test('each signature opening supports a solo heavy punish with all five equipped weapons', () => {
  for (const stage of bossStages) {
    for (const weapon of Object.keys(WEAPONS)) {
      const encounter = stage.encounters.at(-1);
      const game = new Brawl({ ...stage, encounters: [{ ...encounter, enemies: [0, 0, 0, 0], roster: [] }] },
        [1], () => .99, { 1: weapon });
      const hero = game.heroes[0].view;
      hero.x = game.view.cameraLeft + 480;
      hero.z = 82;
      const mark = until(game, v => v.enemies[0].action === 'windup').enemies[0].special;
      const offsets = [-60, 60, -94, 94];
      // Stand just outside the marked footprint, then use ordinary walking
      // and weapon inputs during the first opening. No escort or bat bowl.
      const points = offsets.flatMap(dx => offsets.map(dz => ({
        x: Math.max(game.view.cameraLeft + 25, Math.min(encounter.stop - 25, mark.toX + dx)),
        z: Math.max(0, Math.min(180, mark.toZ + dz)),
      })));
      const safe = points.find(p => mark.plan.zones.every(z => !kitchenContact(p, z.from.x, z.from.z, z.to.x, z.to.z, mark.move)));
      assert.ok(safe, stage.id);
      Object.assign(hero, safe);
      const boss = until(game, v => v.enemies[0].action === 'stunned').enemies[0];
      assert.equal(hero.hp, hero.maxHp);
      game.drainEvents();
      const opening = Math.floor(MOVES[mark.move].opening / dt);
      const aftermath = until(game, v => v.enemies[0].hp < boss.hp, (v, i) => {
        const h = v.heroes[0], dx = boss.x - h.x, dz = boss.z - h.z;
        return { 1: input({ x: Math.abs(dx) > 30 || dx * h.facing < 0 ? Math.sign(dx) : 0,
          z: Math.abs(dz) > 8 ? Math.sign(dz) : 0, heavy: Math.abs(dx) <= 47 && Math.abs(dz) <= 12 && i % 2 === 0 }) };
      }, opening);
      assert.equal(aftermath.enemies[0].action, 'stunned', `${stage.id}: ${weapon}`);
      assert.ok(game.drainEvents().some(weaponHit));
    }
  }
});

test('revive requires a continuous 1.5s hold, costs one shared charge, and protects even a dodging patient for 2s', () => {
  const game = new Brawl(level(encounter()), [1, 2]);
  abandonAndRegroup(game);
  const help = { 2: input({ block: true, interact: true }) };
  game.update(0.7, help);
  assert.ok(game.view.heroes[0].reviveProgress > 0.4);
  game.update(dt, {});
  assert.equal(game.view.heroes[0].reviveProgress, 0);
  game.update(89 * dt, help);
  assert.equal(game.view.heroes[0].hp, 0);
  game.update(dt, help);
  assert.equal(game.view.heroes[0].hp, PLAYER_MAX_HP * .35);
  assert.equal(game.view.revives, 0);
  const hero = new Fighter(1, 0, 0), events = [];
  hero.hit(PLAYER_MAX_HP, 1, events);
  hero.revive(events);
  hero.sample(input({ dodge: true }));
  for (let i = 0; i < 119; i++) {
    hero.tick(dt, events);
    assert.equal(hero.hit(10, 1, events), false);
  }
  for (let i = 0; i < 2; i++) hero.tick(dt, events);
  assert.ok(hero.hit(10, 1, events));
});

test('a downed player never holds a cleared gate and returns at the next checkpoint', () => {
  const game = new Brawl(level(encounter(), encounter({ stop: 1680 })), [1, 2]);
  abandonAndRegroup(game);
  until(game, v => v.encounterIndex === 1, (v, i) => ({ 2: play(v, i)[2] }));
  assert.equal(game.view.heroes[0].hp, PLAYER_MAX_HP * .35);
  assert.equal(game.view.revives, 1);
  assert.deepEqual(game.view.waitingFor, []);
});

test('walking over ketchup in travel heals only the closest wounded seat, including a late joiner', () => {
  const game = new Brawl(level(encounter()), [3], () => 0);
  const { pickups: [drop] } = until(game, v => v.phase === 'travel', play);
  for (const slot of [1, 2, 4]) game.joinDuringTravel(slot);
  const [full, wounded, farther, down] = game.heroes.map(h => h.view);
  for (const hero of [full, wounded, farther, down]) {
    hero.x = drop.x;
    hero.z = drop.z;
  }
  game.heroes[3].hit(down.maxHp, 1, []);
  game.update(dt, {});
  assert.equal(game.view.pickups[0].id, drop.id, 'the full party and downed seat leave it on the floor');

  // At this projection, one world unit across looks longer than one down the lane.
  wounded.x += PIXELS;
  wounded.hp -= 7;
  farther.z += LANE_PIXELS * 1.2;
  farther.hp -= 60;
  game.update(dt, { 2: input({ x: -1 }) });
  assert.deepEqual(game.view.heroes.map(h => h.hp), [PLAYER_MAX_HP, PLAYER_MAX_HP, PLAYER_MAX_HP - 60, 0]);
  assert.deepEqual(game.view.pickups, []);
  assert.equal(game.drainEvents().filter(e => e === 'ketchup').length, 1);
  assert.deepEqual(game.drainPickupHeals(), [{ x: drop.x, z: drop.z, amount: 7 }]);
  game.update(dt, {});
  assert.deepEqual(game.drainPickupHeals(), []);
  assert.deepEqual(game.drainEvents(), []);
});

function checkCarriedDrop(kind) {
  const game = new Brawl(level(encounter({ roster: [kind] }), encounter({ stop: 1680 })), [1], () => 0);
  const fall = until(game, v => v.departures.length, play);
  const [drop] = fall.pickups;
  assert.deepEqual([drop.x, drop.z], [fall.departures[0].x, fall.departures[0].z]);
  const next = until(game, v => v.encounterIndex === 1, play);
  const [carried] = next.pickups;
  assert.equal(carried.id, drop.id);
  assert.deepEqual([carried.x, carried.z], [drop.x, drop.z]);
  assert.ok(carried.age > drop.age);
  game.update(14 - carried.age - dt, {});
  assert.equal(game.view.pickups[0].id, drop.id);
  game.update(dt * 2, {});
  assert.deepEqual(game.view.pickups, []);
  assert.deepEqual(game.drainPickupHeals(), []);
  assert.ok(!game.drainEvents().includes('ketchup'));
}
for (const kind of ['burger', 'chicken']) {
  test(`a ${kind} KO drops ketchup that survives travel and expires on its original clock`, () => checkCarriedDrop(kind));
}

test('checkpoint retry clears both uncollected ketchup and undrained collection feedback', () => {
  const stage = level(encounter({ enemies: [2, 2, 2, 2] }));
  const game = new Brawl(stage, [1], () => 0);
  const { pickups } = until(game, v => v.phase === 'travel', play);
  assert.equal(pickups.length, 2);
  const [drop] = pickups;
  const hero = game.heroes[0].view;
  Object.assign(hero, { x: drop.x, z: drop.z, hp: 1 });
  game.update(dt, {});
  assert.equal(hero.hp, 36);
  assert.equal(game.view.pickups.length, 1);
  assert.deepEqual(new Brawl(stage, [1]).view.pickups, []);
  game.retryCheckpoint([1]);
  assert.deepEqual(game.view.pickups, []);
  assert.deepEqual(game.drainPickupHeals(), []);
  assert.deepEqual(game.drainEvents(), ['checkpoint']);
});

test('a landed bottle underfoot does not heal during boss KO or rescue a defeated party', () => {
  for (const result of ['won', 'lost']) {
    const game = new Brawl(level(encounter(result === 'won' ? { boss: 'baron' } : {})), [1], () => 0);
    until(game, v => v.enemies.every(m => m.action !== 'entry'));
    const hero = game.heroes[0];
    const victim = game.pack.find(m => m.view.kind === 'burger');
    const strike = batStrike(9999, false);
    victim.struck(strike, 1, false, []);
    game.update(.3, {});
    const [drop] = game.view.pickups;
    Object.assign(hero.view, { x: drop.x, z: drop.z, hp: 4 });
    if (result === 'won') game.pack.find(m => m.view.kind === 'baron').struck(strike, 1, false, []);
    else hero.hit(4, 1, []);
    const end = until(game, v => v.phase === result);
    assert.equal(end.heroes[0].hp, result === 'won' ? 4 : 0);
    game.update(5, {});
    assert.deepEqual(game.drainPickupHeals(), []);
    assert.ok(!game.drainEvents().includes('ketchup'));
  }
});
