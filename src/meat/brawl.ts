import type { MeatCue } from '../data/audioManifest.ts';
import { MAX_STAMINA } from '../game/combatBalance.ts';
import { inWeaponReach } from '../game/weaponCombat.ts';
import { KetchupDrops } from '../game/ketchupDrops.ts';
import type { WeaponDef, WeaponId } from '../types.ts';
import { LANE_PIXELS, PIXELS } from './chapterProjection.ts';
import { isMeatBoss, STAMPEDE_LIMIT, VIEW_WIDTH } from './contracts.ts';
import type { BrawlInput, BrawlLevel, Encounter, FightView, MeatKind, Slot } from './contracts.ts';
import { Meat } from './brawlEnemies.ts';
import { clamp, Fighter, IDLE_INPUT, INSET } from './brawlHeroes.ts';
import type { Strike } from './brawlHeroes.ts';

export type BrawlEvent = 'light' | 'heavy' | 'jump' | 'dodge' | 'block' | WeaponDef['hitSound'] | 'hurt' |
  'down' | 'ko' | 'windup' | 'roll' | 'launch' | 'bowl' | 'stun' | 'ketchup' | 'revive' |
  'clear' | 'checkpoint' | 'reinforcements' | 'guard-clank' | 'baron-crash' | 'baron-fork' |
  'chop-ready' | 'stacker-ready' | 'crew-ice-crack' | 'won' | 'lost' | 'explosion' | 'anger-full' | MeatCue;

const TICK = 1 / 60;
const MIXED_LIMIT = [6, 8, 10, 12];
const BOSS_LIMIT = [3, 4, 5, 6]; // Includes the boss.
const THREAT_LIMIT = [2, 2, 3, 3];
const REVIVES = [0, 1, 2, 2];

export class Brawl {
  private readonly level: BrawlLevel;
  private readonly weapons: Partial<Record<Slot, WeaponId>>;
  private heroes: Fighter[] = [];
  private pack: Meat[] = [];
  private departures: Meat[] = [];
  private events: BrawlEvent[] = [];
  private phase: FightView['phase'] = 'fight';
  private index = 0;
  private camera = 0;
  private revives = 0;
  private bowled = 0;
  private bowlsAtCheckpoint = 0;
  private spawned = 0;
  private queued = 0;
  private followUp?: Encounter['followUp'];
  private waveRoster: Encounter['roster'] = [];
  private waveStartedAt = 0;
  private spawnTimer = 0;
  private packLimit = 0;
  private mixedDoors = false;
  private nearDoorLeft = false;
  private readonly pickups: KetchupDrops;
  private pickupHeals: { x: number; z: number; amount: number }[] = [];
  private waiting: Slot[] = [];
  private waitTime = 0;
  private accumulator = 0;

  constructor(level: BrawlLevel, slots: readonly Slot[], random = Math.random, weapons: Partial<Record<Slot, WeaponId>> = {}) {
    if (!level.encounters.length) throw new RangeError('A brawl needs at least one encounter');
    this.level = level;
    this.weapons = { ...weapons };
    this.pickups = new KetchupDrops(PIXELS, LANE_PIXELS, random);
    this.retryCheckpoint(slots);
  }

  private get encounter() { return this.level.encounters[this.index]; }
  private get left() { return this.encounter.stop - VIEW_WIDTH; }
  private get sizeIndex() { return this.heroes.length - 1; }

  get view(): FightView {
    return {
      phase: this.phase, cameraLeft: this.camera,
      heroes: this.heroes.map(h => ({ ...h.view })), enemies: this.pack.map(m => ({ ...m.view })),
      departures: this.departures.map(m => ({ ...m.view })),
      landmark: this.encounter.landmark, encounterIndex: this.index,
      remaining: this.queued + (this.followUp?.enemies[this.sizeIndex] ?? 0) +
        this.pack.filter(m => m.view.hp > 0 && m.view.action !== 'retreat').length,
      revives: this.revives, bowled: this.bowled,
      pickups: this.pickups.items.map(drop => ({ ...drop })), waitingFor: [...this.waiting],
    };
  }

  drainEvents(): BrawlEvent[] {
    const pending = this.events;
    this.events = [];
    return pending;
  }

  drainPickupHeals() {
    const pending = this.pickupHeals;
    this.pickupHeals = [];
    return pending;
  }

  joinDuringTravel(slot: Slot, weaponId: WeaponId = this.weapons[slot] ?? 'bat'): void {
    if (this.phase !== 'travel' || ![1, 2, 3, 4].includes(slot) || this.heroes.some(h => h.view.slot === slot)) return;
    const anchor = this.heroes.find(h => h.view.hp > 0)!.view;
    // Place the newcomer beside a standing partner, without dragging the
    // camera backward or stacking multiple joiners on the same marker.
    let x = anchor.x, z = anchor.z, best = -1;
    for (const dx of [0, 32, 48]) {
      for (const dz of [-28, 28, 0]) {
        const px = clamp(anchor.x + dx, this.camera + INSET, this.camera + VIEW_WIDTH - INSET);
        const pz = clamp(anchor.z + dz, 0, 180);
        const gap = Math.min(...this.heroes.map(h => Math.hypot(px - h.view.x, pz - h.view.z)));
        if (gap > best) { best = gap; x = px; z = pz; }
      }
    }
    this.weapons[slot] = weaponId;
    const fighter = new Fighter(slot, x, z, undefined, weaponId);
    fighter.view.facing = anchor.facing;
    this.heroes.push(fighter);
    this.heroes.sort((a, b) => a.view.slot - b.view.slot);
  }

  retryCheckpoint(slots: readonly Slot[]): void {
    const ordered = [...new Set(slots)].sort((a, b) => a - b);
    if (!ordered.length || ordered.some(slot => ![1, 2, 3, 4].includes(slot))) {
      throw new RangeError('A brawl needs one to four occupied slots');
    }
    this.heroes = ordered.map((slot, i) =>
      new Fighter(slot, this.left + 146 + i * 25, [92, 114, 65, 141][i], undefined, this.weapons[slot]));
    this.bowled = this.bowlsAtCheckpoint;
    this.events = [];
    this.pickupHeals = [];
    this.pickups.clear();
    this.accumulator = 0;
    this.departures = [];
    this.openEncounter();
    // Face the incoming group so a stationary player's first swing can connect.
    const first = this.pack[0];
    if (first) {
      for (const h of this.heroes) h.view.facing = Math.sign(first.view.x - h.view.x) || 1;
    }
  }

  private openEncounter() {
    const encounter = this.encounter;
    this.bowlsAtCheckpoint = this.bowled;
    this.camera = this.left;
    this.phase = 'fight';
    this.revives = REVIVES[this.sizeIndex];
    this.waiting = [];
    this.waitTime = 0;
    this.pack = [];
    this.spawned = 0;
    this.followUp = encounter.followUp;
    this.openWave(encounter.roster, encounter.enemies[this.sizeIndex] - (this.followUp?.enemies[this.sizeIndex] ?? 0));
    this.events.push('checkpoint');
    if (encounter.boss) {
      this.spawn(encounter.boss);
      this.events.push(`${encounter.boss}-entry`);
    }
    this.fillOpening();
  }

  private openWave(roster: Encounter['roster'], count: number) {
    this.waveRoster = roster;
    this.waveStartedAt = this.spawned;
    this.queued = count;
    // The stampede floods the lane. At a mixed ambush and the dock, the
    // next minion enters as a place opens up in the fighting group.
    this.mixedDoors = !!this.encounter.boss || new Set(roster).size > 1;
    this.nearDoorLeft = this.heroes.find(hero => hero.view.hp > 0)!.view.x < this.left + VIEW_WIDTH / 2;
    const limit = this.encounter.boss ? BOSS_LIMIT : this.mixedDoors ? MIXED_LIMIT : STAMPEDE_LIMIT;
    this.packLimit = limit[this.sizeIndex];
  }

  private fillOpening() {
    const opening = Math.min(this.queued, this.packLimit - this.pack.length);
    for (let n = 0; n < opening; n++) this.spawnRegular();
    this.spawnTimer = 0.52;
  }

  private spawnRegular() {
    this.spawn(this.waveRoster[(this.spawned - this.waveStartedAt) % this.waveRoster.length]);
    this.spawned++;
    this.queued--;
  }

  private spawn(kind: MeatKind) {
    const standing = this.heroes.filter(h => h.view.hp > 0);
    const boss = isMeatBoss(kind);
    const serial = this.spawned + (this.encounter.boss && !boss ? 1 : 0);
    const target = standing[serial % standing.length].view;
    // The first pair spill out of the nearer side together, a natural bat
    // setup right at Mama's stall. Later groups pinch from the opposite side.
    const nearLeft = this.mixedDoors ? this.nearDoorLeft : target.x < this.left + VIEW_WIDTH / 2;
    const wave = Math.floor(this.spawned / 2);
    const useNearSide = !boss && (this.mixedDoors ? wave % 2 === 0 : serial % 6 < 3);
    const fromLeft = useNearSide ? nearLeft : !nearLeft;
    const facing = fromLeft ? 1 : -1;
    const edge = fromLeft ? this.left : this.encounter.stop;
    const sameDoor = this.pack.filter(m => m.view.action === 'entry' && m.view.facing === facing);
    // Wide crowds pour through in several files even if a player camps the
    // top or bottom lane. A small teaching pair stays within one bat lane.
    let z = clamp(target.z + [0, 8, -40, 38, -62, 64, -17, 22][serial % 8], 12, 168);
    if (this.mixedDoors && !boss) {
      // A pair can be bowled together, but the next pair crosses from
      // another door and depth rather than feeding a stationary hitter.
      z = [42, 138, 80, 112][wave % 4] + (this.spawned % 2) * 18;
    } else if (this.encounter.enemies[this.sizeIndex] >= 10) {
      z = [88, 120, 56, 152, 24, 180][sameDoor.length % 6];
    }
    let x = edge - facing * 96; // Offscreen even for the full Baron's sprite.
    for (const { view: m } of sameDoor) {
      if (Math.abs(m.z - z) < 26 && (x - m.x) * facing > -42) x = m.x - facing * 42;
    }
    const entryEnd = edge + facing * (86 + 12 * (serial % 4));
    const id = 1 + this.index * 1000 + serial;
    this.pack.push(new Meat(id, kind, x, z, facing, this.heroes.length, entryEnd, this.level.id === 'sausage-alley', this.level.id));
  }

  /** Elapsed time in seconds. Sample presses even on frames shorter than one tick. */
  update(dt: number, inputs: Partial<Record<Slot, BrawlInput>>): void {
    if (this.phase === 'lost' || this.phase === 'won' || !Number.isFinite(dt) || dt < 0) return;
    if (this.phase !== 'boss-ko') {
      for (const h of this.heroes) h.sample(inputs[h.view.slot] ?? IDLE_INPUT);
    }
    this.accumulator += dt;
    while (this.accumulator + 1e-10 >= TICK) {
      this.accumulator -= TICK;
      this.tick();
      if (this.phase !== 'fight' && this.phase !== 'travel' && this.phase !== 'boss-ko') break;
      if (this.pickups.items.length) {
        const collectors = this.phase === 'boss-ko' ? [] : this.heroes.map(h => h.view);
        this.pickups.update(TICK, collectors, ({ x, z }, amount) => {
          this.pickupHeals.push({ x, z, amount });
          this.events.push('ketchup');
        });
      }
    }
  }

  private tick() {
    // A new KO is published at progress zero. Advance only performances that
    // existed before this tick; none of them enter combat or targeting again.
    this.departures = this.departures.filter(m => !m.advanceFall(TICK, this.left));
    for (const hero of this.heroes) {
      const strike = hero.tick(TICK, this.events);
      if (this.phase === 'boss-ko') continue;
      if (strike === 'explosion') {
        for (const enemy of this.pack) {
          if (enemy.canBeHit(this.left)) enemy.blasted(hero.view, this.events);
        }
      } else if (strike) this.swing(hero, strike);
    }
    if (this.phase === 'travel') {
      this.travel();
      return;
    }
    for (const hero of this.heroes) hero.view.x = clamp(hero.view.x, this.left + INSET, this.encounter.stop - INSET);
    if (this.phase === 'boss-ko') {
      // A lethal bat shot can still be airborne. Finish its flight without
      // contacting fleeing aides, then give it the same fall as any other KO.
      for (const m of this.pack) {
        if (m.view.action === 'launched' && !m.view.hp) m.tick(TICK, this.left, [], [], false, this.events);
      }
    } else if (this.advanceEnemies()) {
      this.phase = 'boss-ko';
      this.queued = 0;
      for (const h of this.heroes) {
        h.view.reviveProgress = 0;
        h.sample(IDLE_INPUT);
      }
    }
    for (const m of this.pack) {
      if (m.view.action !== 'dying') continue;
      this.departures.push(m);
      // A lethally batted sausage leaves its drop where its flight ends.
      if (!isMeatBoss(m.view.kind)) this.pickups.roll(m.view.x, m.view.z, this.heroes.map(h => h.view));
    }
    this.pack = this.pack.filter(m => m.view.action !== 'dying');
    if (this.phase === 'boss-ko') {
      this.pack = this.pack.filter(m => !m.view.hp || !m.retreat(TICK, this.left));
      if (!this.departures.some(m => isMeatBoss(m.view.kind))) {
        this.phase = 'won';
        this.events.push('clear', 'won');
      }
      return;
    }
    if (this.heroes.every(h => h.view.hp <= 0)) {
      // A simultaneous KO can leave a fall or a player-batted projectile
      // in progress. Play it out with the camera held; never spawn or clear.
      if (!this.departures.length && !this.pack.some(m => m.view.action === 'launched')) {
        this.phase = 'lost';
        this.events.push('lost');
      }
      return;
    }
    this.helpDowned();
    if (!this.pack.length && !this.queued && !this.departures.length) {
      if (this.followUp) {
        const wave = this.followUp;
        this.followUp = undefined;
        this.openWave(wave.roster, wave.enemies[this.sizeIndex]);
        this.fillOpening();
        this.events.push('reinforcements');
        return;
      }
      this.phase = 'travel';
      this.events.push('clear');
      return;
    }
    this.spawnTimer -= TICK;
    if (this.queued && this.pack.length + this.departures.length < this.packLimit &&
      (!this.pack.length || this.spawnTimer <= 0)) {
      this.spawnRegular();
      this.spawnTimer = 0.52;
    }
  }

  private swing(hero: Fighter, strike: Strike) {
    const h = hero.view;
    const inReach = (target: Meat['view']) => {
      const ahead = (target.x - h.x) * h.facing;
      const dz = target.z - h.z;
      if (h.weaponId === 'bat') {
        // Mama's loaner keeps its rectangular sweep, including the back edge of the grip.
        return ahead >= -14 && ahead <= (strike.style ? 100 : 76) && Math.abs(dz) <= (strike.style ? 38 : 30);
      }
      return inWeaponReach(strike, ahead / PIXELS, dz / LANE_PIXELS, isMeatBoss(target.kind) ? 1.6 : 1);
    };
    const distance = (m: Meat) => Math.hypot(m.view.x - h.x, m.view.z - h.z);
    const targets = this.pack.filter(m => m.canBeHit(this.left) && inReach(m.view) && !hero.swingHits.has(m.view.id))
      .sort((a, b) => distance(a) - distance(b));
    const homerun = strike.style === 'homerun';
    const sausage = homerun && !hero.battedSausage ? targets.find(m => m.view.kind === 'sausage') : undefined;
    let hit = false;
    for (const enemy of targets) {
      // The front sausage becomes the ball. Leave the pins standing in its lane.
      if (homerun && enemy !== sausage && enemy.view.kind === 'sausage') continue;
      if (enemy === sausage) hero.battedSausage = true;
      const direction = h.weaponId === 'bat' ? h.facing : Math.sign(enemy.view.x - h.x) || h.facing;
      enemy.struck(strike, direction, enemy === sausage, this.events, hero);
      hero.swingHits.add(enemy.view.id);
      hit = true;
    }
    if (hit) this.events.push(strike.hitSound);
  }

  private advanceEnemies() {
    const boss = this.pack.find(m => isMeatBoss(m.view.kind));
    const finalBoss = this.index === this.level.encounters.length - 1 ? boss : undefined;
    // A player's lethal bowling shot gets the same priority as a lethal
    // swing, including when the last standing hero is about to be hit.
    const turns = finalBoss && this.pack.some(m => m.view.action === 'launched')
      ? [...this.pack.filter(m => m.view.action === 'launched'), ...this.pack.filter(m => m.view.action !== 'launched')]
      : this.pack;
    // Recount between actors: a roll or bat can interrupt an attack in this tick.
    for (const meat of turns) {
      if (finalBoss && !finalBoss.view.hp) break;
      if (this.heroes.every(h => !h.view.hp) && meat.view.action !== 'launched') continue;
      const supports = this.pack.reduce((n, m) => n + Number(m !== boss && m.threatening), 0);
      const reserveBoss = boss && (boss.threatening || boss.preparingBossAttack);
      const allowed = meat === boss ? supports <= 1 :
        supports < (reserveBoss ? 1 : THREAT_LIMIT[this.sizeIndex]);
      this.bowled += meat.tick(TICK, this.left, this.heroes, this.pack, allowed, this.events);
    }
    return finalBoss?.view.hp === 0;
  }

  private helpDowned() {
    const downed = this.heroes.filter(h => h.view.hp <= 0);
    const helped = new Set<Fighter>();
    if (this.revives > 0 && downed.length) {
      for (const helper of this.heroes) {
        const h = helper.view;
        if (!helper.input.interact || h.hp <= 0 || h.height || !['idle', 'move', 'block'].includes(h.action)) continue;
        let nearest: Fighter | undefined;
        let best = Infinity;
        for (const ally of downed) {
          const dx = h.x - ally.view.x;
          const dz = h.z - ally.view.z;
          const d = Math.hypot(dx, dz * 1.6);
          if (d <= 65 && d < best) { best = d; nearest = ally; }
        }
        if (nearest) helped.add(nearest);
      }
    }
    for (const ally of downed) {
      if (!helped.has(ally) || !this.revives) {
        ally.view.reviveProgress = 0;
      } else {
        ally.view.reviveProgress = Math.min(1, ally.view.reviveProgress + TICK / 1.5);
        if (ally.view.reviveProgress >= 1 - 1e-9) {
          this.revives--;
          ally.revive(this.events);
        }
      }
    }
  }

  private travel() {
    const standing = this.heroes.filter(h => h.view.hp > 0);
    const next = this.level.encounters[this.index + 1];
    const nextLeft = next ? next.stop - VIEW_WIDTH : this.left;
    const gate = Math.max(this.encounter.stop - 68, nextLeft + 82);
    const back = Math.min(...standing.map(h => h.view.x));
    // A last hit can land with the party already at the exit. Scroll into
    // the next shot at walking speed instead of cutting hundreds of units.
    const destination = clamp(back - (gate - nextLeft), this.camera, nextLeft);
    this.camera = Math.min(destination, this.camera + 300 * TICK);
    const rightEdge = this.camera + VIEW_WIDTH - INSET;
    for (const h of this.heroes) {
      // Carry a downed potato along at the back of the shot; it never holds the gate.
      h.view.x = clamp(h.view.x, this.camera + INSET, rightEdge);
    }
    const missing = standing.filter(h => h.view.x < gate);
    if (!missing.length && this.camera === nextLeft) {
      if (!next) {
        this.phase = 'won';
        this.waiting = [];
        this.events.push('won');
        return;
      }
      for (const h of this.heroes) {
        if (h.view.hp <= 0) {
          h.revive(this.events);
        }
        h.view.stamina = MAX_STAMINA;
        h.view.reviveProgress = 0;
      }
      this.index++;
      this.openEncounter();
      return;
    }
    this.helpDowned();
    const blocked = standing.some(h => h.view.x >= gate || h.view.x >= rightEdge - 1);
    this.waitTime = blocked ? this.waitTime + TICK : 0;
    this.waiting = this.waitTime >= 3 - 1e-9 ? missing.filter(h => h.view.x < rightEdge - 1).map(h => h.view.slot) : [];
  }
}
