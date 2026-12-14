import { BLAST_RADIUS, blastDamage, FRONT_GUARD_DAMAGE } from '../game/combatBalance.ts';
import { easyKillingEnabled } from '../game/debugSettings.ts';
import { BOSS_KO, bossKnockoutPose, MOB_FALL_SECONDS } from '../game/koTiming.ts';
import { BARON_DOCK_INSET, CHICKEN_KICK, COLONEL_SLAM, EXPLOSION_RADIUS_X, EXPLOSION_RADIUS_Z, isMeatBoss, VIEW_WIDTH } from './contracts.ts';
import type { HeroView, MeatKind, MeatView } from './contracts.ts';
import { clamp, Fighter } from './brawlHeroes.ts';
import type { Strike } from './brawlHeroes.ts';
import type { BrawlEvent } from './brawl.ts';
import {
  betweenKitchenPoints, BOSS_WARNING_BEATS, CRACKS_TRACE_END, impactBeat, kitchenContact, kitchenMove, kitchenRoute,
  markKitchenAttack, MOVES, routePosition, SPLIT_EXPOSURE, SPOON_SWEEP,
} from './kitchenMoves.ts';
import type { KitchenPoint, MarkedAttack } from './kitchenMoves.ts';
import { kitchenCrew, PEPPER_SWEEP, SKATE_TRACE_END } from './kitchenCrews.ts';

// New fighters' attack clocks and footprints live in MOVES. Their ordinary
// chase, damage, shared threat budget and KO all use the existing Meat actor.
function kitchenStats(hp: number | number[], speed: number, damage: number, recovery: number) {
  return { hp, speed, damage, recovery, reach: 210, lane: 60, windup: .7, attack: .5 };
}

const STATS = {
  rasher: kitchenStats(64, 143, 9, 1.0),
  meatball: kitchenStats(73, 114, 10, 1.12),
  chop: kitchenStats(82, 155, 9, 1.30),
  stacker: kitchenStats(190, 116, 16, .68),
  shortorder: kitchenStats([440,638,770,880], 143, 17, .88),
  doubledeck: kitchenStats([466,676,816,932], 133, 19, .94),
  ladle: kitchenStats([480,696,840,960], 125, 17, 1.04),
  conductor: kitchenStats([490,711,858,980], 149, 18, .77),
  hock: kitchenStats([510,740,893,1020], 151, 18, .86),
  steak: kitchenStats([610,885,1068,1220], 140, 21, .88),
  sausage: { hp: 68, speed: 117, reach: 200, lane: 20, windup: 0.68, attack: 0.70, damage: 9, recovery: 1.05 },
  burger:  { hp: 110, speed: 101, reach: 74, lane: 27, windup: 0.49, attack: 0.24, damage: 12, recovery: 1.35 },
  chicken: { hp: 66, speed: 133, reach: 118, lane: 22, windup: 0.46, attack: 0.36, damage: 10, recovery: 0.95 },
  baron:   { hp: [460, 667, 805, 920], speed: 138, reach: 348, lane: 29, windup: 1.02, attack: 1.06, damage: 20, recovery: 0.6 },
  colonel: { hp: [400, 580, 700, 800], speed: 126, reach: 245, lane: 70, windup: 0.82, attack: 0.64, damage: 17, recovery: 2.05 },
};
const ALLEY_STATS = {
  ...STATS,
  sausage: { ...STATS.sausage, hp: 86 },
  burger: { ...STATS.burger, hp: 100 },
  baron: { ...STATS.baron, hp: [525, 760, 920, 1050], speed: 173, recovery: .40 },
};
const POOLSIDE_STATS = {
  ...STATS,
  chicken: { ...STATS.chicken, damage: 6 },
  burger: { ...STATS.burger, damage: 8 },
  stacker: { ...STATS.stacker, hp: 148, damage: 11 },
  colonel: { ...STATS.colonel, damage: 14 },
};
const ENTRY_SPEED = { sausage:215, burger:175, chicken:225, baron:195, colonel:197, chop:235, stacker:186,
  rasher:228, meatball:204, shortorder:203, doubledeck:192, ladle:190, conductor:216, hock:225, steak:180 };
const ATTACK_INSET = { sausage:42, burger:54, chicken:44, baron:78, colonel:80, chop:42, stacker:72,
  rasher:44, meatball:42, shortorder:77, doubledeck:80, ladle:79, conductor:79, hock:77, steak:86 };

export class Meat {
  readonly view: MeatView;
  private elapsed = 0;
  private duration = 0;
  private weaponStun = false;
  private cooldown = 0;
  private impulse = 0;
  private depthImpulse = 0;
  private contacts = new Set<number>();
  private batter?: Fighter;
  private readonly entryEnd: number;
  private readonly crashStun: number;
  private flank: { x: number; z: number } | null = null;
  private flankTime = 0;
  private slipSide: number;
  private targetSlot?: HeroView['slot'];
  private fallStartX = 0;
  private takeoffX = 0;
  private takeoffZ = 0;
  private course = 0;
  private pulseSpent = false;
  private servingPass = false;
  private readonly crew;

  constructor(id: number, kind: MeatKind, x: number, z: number, facing: number, partySize: number, entryEnd = x,
    alley = false, stage?: string) {
    this.crew = kitchenCrew(stage);
    const health = (alley ? ALLEY_STATS : stage === 'poolside-bbq-ambush' ? POOLSIDE_STATS : STATS)[kind].hp;
    const hp = typeof health === 'number' ? health : health[partySize - 1];
    this.entryEnd = entryEnd;
    this.crashStun = kind === 'baron' ? 1.85 : 0.54;
    this.slipSide = id % 2 ? 1 : -1;
    this.view = { id, kind, x, z, facing, hp, maxHp: hp, action: x === entryEnd ? 'move' : 'entry', actionProgress: 0 };
    if (alley) this.view.alley = true;
    if (this.crew) this.view.stage = stage;
    this.duration = Math.abs(entryEnd - x) / ENTRY_SPEED[kind];
    this.cooldown = 0.45 + (id % 4) * 0.14;
  }

  private get stats() {
    const m = this.view;
    return (m.alley ? ALLEY_STATS : m.stage === 'poolside-bbq-ambush' ? POOLSIDE_STATS : STATS)[m.kind];
  }
  private get isGuard() { return this.view.kind === 'burger' && (this.view.alley || this.crew); }
  private get isRanged() { return this.view.kind === 'chop' || this.view.kind === this.crew?.light; }

  canBeHit(left: number) {
    const m = this.view;
    const inset = m.action === 'entry' ? ATTACK_INSET[m.kind] : 18;
    // High boss jumps pass above the weapon until the descent.
    if (m.kind === 'colonel' && m.action === 'leap' && m.actionProgress > .2 && m.actionProgress < .8) return false;
    if (isMeatBoss(m.kind) && m.action === 'attack' && m.special && MOVES[m.special.move].motion === 'jump' &&
      m.actionProgress > .16 && m.actionProgress < (m.special.move === 'parade' ? .51 : .64)) return false;
    return m.hp > 0 && m.action !== 'launched' && m.action !== 'retreat' &&
      m.x >= left + inset && m.x <= left + VIEW_WIDTH - inset;
  }

  get threatening() {
    const a = this.view.action;
    return this.view.hp > 0 && (a === 'windup' || a === 'attack' || a === 'roll' || a === 'leap');
  }

  get preparingBossAttack() {
    return isMeatBoss(this.view.kind) && this.view.action === 'move' && !this.flank && this.cooldown === 0;
  }

  private start(action: MeatView['action'], duration = 0) {
    if (action !== 'windup' && action !== 'attack') delete this.view.special;
    delete this.view.exposed;
    if (this.view.landingX !== undefined && action !== 'leap' && action !== 'windup') {
      delete this.view.landingX;
      delete this.view.landingZ;
    }
    this.view.action = action;
    this.weaponStun = false;
    this.view.actionProgress = 0;
    this.duration = duration;
    this.elapsed = 0;
  }

  private damage(amount: number, events: BrawlEvent[], fromExplosion = false) {
    const m = this.view;
    if (!m.hp) return;
    m.hp = Math.max(0, m.hp - amount);
    if (!m.hp) {
      events.push('ko', `${m.kind}-out`);
    } else if (amount > 0 && (!fromExplosion || isMeatBoss(m.kind))) {
      // Waterpark keeps surviving mob reactions out of the explosion mix.
      events.push(`${m.kind}-hurt`);
    }
  }

  private fall(direction: number, speed: number) {
    const m = this.view;
    m.fallDirection = Math.sign(direction) || -m.facing;
    this.fallStartX = m.x;
    this.impulse = m.fallDirection * speed;
    this.depthImpulse = 0;
    this.flank = null;
    this.contacts.clear();
    this.batter = undefined;
    this.start('dying', isMeatBoss(m.kind) ? BOSS_KO.end : MOB_FALL_SECONDS);
  }

  advanceFall(dt: number, left: number) {
    const m = this.view;
    this.elapsed += dt;
    m.actionProgress = Math.min(1, this.elapsed / this.duration);
    const travel = isMeatBoss(m.kind)
      ? m.fallDirection! * 144 * bossKnockoutPose(this.elapsed, true).travel
      : this.impulse * this.elapsed;
    m.x = clamp(this.fallStartX + travel, left + 18, left + VIEW_WIDTH - 18);
    return m.actionProgress >= 1;
  }

  retreat(dt: number, left: number) {
    const m = this.view;
    // The farthest exit is half a shot away. Clear even the sprite's trailing
    // edge before the Baron's fall ends, using the regular walking pose.
    if (m.action !== 'retreat') {
      m.facing = m.x < left + VIEW_WIDTH / 2 ? -1 : 1;
      this.start('retreat');
      return false;
    }
    m.x += m.facing * 330 * dt;
    return m.x <= left - 96 || m.x >= left + VIEW_WIDTH + 96;
  }

  blasted(hero: HeroView, events: BrawlEvent[]) {
    const m = this.view;
    if (!m.hp || m.action === 'launched') return;
    const dx = m.x - hero.x, dz = m.z - hero.z;
    const fraction = Math.hypot(dx / EXPLOSION_RADIUS_X, dz / EXPLOSION_RADIUS_Z);
    if (fraction > 1) return;
    const boss = isMeatBoss(m.kind);
    this.damage(easyKillingEnabled() ? m.hp : blastDamage(m.maxHp, boss, fraction * BLAST_RADIUS), events, true);
    const shove = boss ? 200 : 580;
    this.impulse = (fraction ? dx / (fraction * EXPLOSION_RADIUS_X) : hero.facing) * shove;
    if (!m.hp) {
      this.fall(this.impulse || hero.facing, Math.abs(this.impulse));
      return;
    }
    this.depthImpulse = fraction ? dz / (fraction * EXPLOSION_RADIUS_X) * shove : 0;
    this.flank = null;
    const remainingStun = m.action === 'stunned' ? this.duration - this.elapsed : 0;
    this.start('stunned', Math.max(remainingStun, boss ? 0.90 : 0.94));
  }

  struck(strike: Strike, facing: number, launch: boolean, events: BrawlEvent[], hitter?: Fighter) {
    const m = this.view;
    if (!m.hp || m.action === 'launched') return;
    const heavy = !!strike.style;
    const front = hitter ? (hitter.view.x - m.x) * m.facing > 0 : m.facing !== facing;
    const oneHit = easyKillingEnabled();
    const guarding = !oneHit && this.isGuard && m.action === 'move' && front;
    if (guarding) events.push('guard-clank');
    if (guarding && !heavy) {
      m.hp = Math.max(0, m.hp - Math.ceil(strike.damage * FRONT_GUARD_DAMAGE));
      if (!m.hp) {
        events.push('ko', `${m.kind}-out`);
        this.fall(facing, strike.shove);
      }
      return;
    }
    const exposedBack = this.flank !== null && m.facing === facing && (heavy || hitter?.view.comboStep === 3);
    const armored = isMeatBoss(m.kind) && m.action !== 'stunned' && !m.exposed && !exposedBack;
    const damage = armored ? Math.ceil(strike.damage * (m.alley && m.kind === 'baron' ? .60 : .32)) : strike.damage;
    this.damage(oneHit ? m.hp : damage, events);
    hitter?.gainAnger(heavy ? 2 : 1, events);
    if (launch) {
      this.batter = hitter;
      m.facing = facing;
      this.impulse = 0;
      this.depthImpulse = 0;
      this.contacts.clear();
      this.start('launched', 1.05);
      events.push('launch');
    } else if (!m.hp) {
      this.fall(facing, strike.shove);
    } else if (isMeatBoss(m.kind)) {
      // Let the entire party use the punish window; a jab mustn't end it early.
      if (!armored && !m.exposed) this.impulse = facing * strike.shove * 0.25;
      // Waterpark's mace and hammer briefly open up a chasing boss. A committed
      // charge, leap or windup retains its armor; the punish cannot refresh itself.
      if (m.action === 'move' && heavy && strike.stun >= 1.2) {
        this.flank = null;
        this.start('stunned', strike.stun * .45);
      }
    } else {
      // Once the knee is cocked a jab still hurts, but only a heavy can stop
      // the hop. Before that tell and after landing, light combos stagger it.
      const committedKick = m.kind === 'chicken' &&
        (m.action === 'leap' || (m.action === 'windup' && m.actionProgress >= .5));
      const bigSwing = m.kind === 'stacker' && (m.action === 'windup' || m.action === 'attack');
      if (!heavy && (m.action === 'roll' || committedKick || bigSwing)) return;
      this.impulse = facing * strike.shove;
      if (m.kind === 'burger' && !this.isGuard && !heavy) {
        // A jab skims the stack into the next lane. Follow its slide to
        // finish the combo, or catch it square with the wider bat.
        if (m.z < 30) this.slipSide = 1;
        if (m.z > 150) this.slipSide = -1;
        this.depthImpulse = this.slipSide * 145;
      }
      const remaining = this.weaponStun ? this.duration - this.elapsed : 0;
      if (strike.style === 'stunslam' || strike.style === 'quake') {
        this.start('stunned', Math.max(remaining, strike.hurtTime));
        this.weaponStun = true;
      } else if (remaining <= 0) this.start('hurt', strike.hurtTime);
    }
  }

  private bowled(damage: number, roller: MeatView, events: BrawlEvent[]) {
    this.damage(roller.action === 'launched' && easyKillingEnabled() ? this.view.hp : damage, events);
    const boss = isMeatBoss(this.view.kind);
    events.push('bowl');
    if (!this.view.hp) {
      this.fall(roller.facing, 460);
      return;
    }
    if (boss) {
      // A minion bouncing off him can't cancel the Baron's committed attack.
      // A player-launched ball can open a window, but not refresh it forever.
      if (roller.action === 'launched' && this.view.action !== 'stunned') {
        const roll = this.view.special;
        const banked = roll?.move === 'barrel' || roll?.move === 'bank';
        this.impulse = roller.facing * 90;
        this.start('stunned', banked ? MOVES[roll.move].opening : 1.55);
        if (banked) {
          this.view.special = roll;
          events.push('baron-crash');
        }
        events.push('stun');
      }
      return;
    }
    this.impulse = roller.facing * 460;
    const aside = Math.sign(this.view.z - roller.z) || (this.view.id % 2 ? 1 : -1);
    this.depthImpulse = aside * 175;
    this.start('hurt', 0.46);
  }

  private finishRoll(events: BrawlEvent[]) {
    if (!this.view.hp) {
      this.fall(this.view.facing, 150);
      return;
    }
    this.batter = undefined;
    const boss = this.view.kind === 'baron';
    this.start('stunned', this.crashStun);
    this.cooldown = this.stats.recovery;
    if (boss) events.push(this.view.alley ? 'baron-crash' : 'stun');
  }

  private roll(dt: number, left: number, heroes: Fighter[], pack: Meat[], events: BrawlEvent[]) {
    const m = this.view;
    const batted = m.action === 'launched';
    const boss = m.kind === 'baron';
    const speed = batted ? 640 : boss ? m.alley ? 570 : 495 : 352;
    const inset = boss && m.alley ? BARON_DOCK_INSET : 18;
    const from = m.x;
    m.x = clamp(m.x + speed * m.facing * dt, left + inset, left + VIEW_WIDTH - inset);
    // Sweep forward from the old center. Once launched, this body keeps its
    // momentum through every distinct target, even if the bat itself KO'd it.
    const crosses = (x: number, z: number, width: number) => {
      const ahead = (x - from) * m.facing;
      return ahead >= -4 && ahead <= Math.abs(m.x - from) + 25 && Math.abs(z - m.z) <= width;
    };
    let bowls = 0;
    for (const other of pack) {
      const target = other.view;
      if (other === this || !other.canBeHit(left) || this.contacts.has(target.id)) continue;
      if (!crosses(target.x, target.z, boss || batted ? 34 : 23)) continue;
      this.contacts.add(target.id);
      other.bowled(batted ? 30 : boss ? 36 : 7, m, events);
      if (batted) this.batter?.gainAnger(2, events);
      bowls++;
      if (!batted) {
        this.finishRoll(events);
        return bowls;
      }
    }
    if (!batted) {
      for (const hero of heroes) {
        const seat = -hero.view.slot; // Keep party contacts distinct from enemy ids.
        if (this.contacts.has(seat) || !crosses(hero.view.x, hero.view.z, boss ? 34 : 25)) continue;
        if (hero.hit(this.stats.damage, m.facing, events, boss ? 450 : 330)) {
          this.contacts.add(seat);
          // A shield protects its owner, but doesn't park the Baron at their
          // feet. Bait his committed charge into the gang or meet him at the wall.
          if (hero.view.action === 'block') {
            if (boss) continue;
            this.impulse = -m.facing * 340;
          }
          this.finishRoll(events);
          return bowls;
        }
      }
    }
    const bumped = m.facing < 0 ? m.x <= left + inset : m.x >= left + VIEW_WIDTH - inset;
    if (m.actionProgress >= 1 || (boss && m.alley ? bumped : m.x === left + inset || m.x === left + VIEW_WIDTH - inset)) {
      this.finishRoll(events);
    }
    return bowls;
  }

  private chooseTarget(heroes: Fighter[]) {
    const m = this.view;
    const mark = heroes.find(h => h.view.slot === this.targetSlot && h.view.hp > 0)?.view;
    // Standing off from one partner can make the other temporarily closer.
    // Keep a reachable mark rather than shuttling between stationary seats.
    if (mark && Math.hypot(mark.x - m.x, (mark.z - m.z) * 1.45) <= Math.max(280, STATS[m.kind].reach)) {
      return mark;
    }
    let target: Fighter | undefined;
    let best = Infinity;
    const preferred = heroes[(m.id - 1) % heroes.length];
    for (const hero of heroes) {
      const h = hero.view;
      if (h.hp <= 0) continue;
      const distance = Math.hypot(h.x - m.x, (h.z - m.z) * 1.45)
        - (hero === preferred ? 65 : 0) - (h.slot === this.targetSlot ? 54 : 0);
      if (distance < best) {
        best = distance;
        target = hero;
      }
    }
    this.targetSlot = target?.view.slot;
    return target?.view;
  }

  private leap(heroes: Fighter[], events: BrawlEvent[]) {
    const m = this.view, p = m.actionProgress;
    m.x = this.takeoffX + (m.landingX! - this.takeoffX) * p;
    m.z = this.takeoffZ + (m.landingZ! - this.takeoffZ) * p;
    if (m.kind === 'chicken' && p >= CHICKEN_KICK.fromProgress) {
      // Feet first: only the forward boot connects, once per seat on descent.
      for (const hero of heroes) {
        const h = hero.view, ahead = (h.x - m.x) * m.facing;
        if (!this.contacts.has(h.slot) && ahead >= 0 && ahead <= CHICKEN_KICK.reach &&
          Math.abs(h.z - m.z) <= CHICKEN_KICK.lane && hero.hit(STATS.chicken.damage, m.facing, events)) {
          this.contacts.add(h.slot);
        }
      }
    }
    if (p < 1) return;
    if (m.kind === 'colonel') {
      // No path damage: the single landing pulse uses exactly the marked ellipse.
      for (const hero of heroes) {
        const dx = hero.view.x - m.x, dz = hero.view.z - m.z;
        if (Math.hypot(dx / COLONEL_SLAM.radiusX, dz / COLONEL_SLAM.radiusZ) <= 1) {
          hero.hit(STATS.colonel.damage, Math.sign(dx) || m.facing, events, 340);
        }
      }
      events.push('colonel-strike');
    }
    this.cooldown = STATS[m.kind].recovery;
    this.start('stunned', m.kind === 'colonel' ? 1.6 : .52);
  }

  private kitchenAttack(before: number, heroes: Fighter[], events: BrawlEvent[]) {
    const m = this.view, mark = m.special!;
    const spec = MOVES[mark.move], p = m.actionProgress;
    const traveling = spec.motion === 'dash' || spec.motion === 'skate';
    const oldX = m.x, oldZ = m.z;
    let corners: readonly { x: number; z: number }[] = [];
    if (traveling || spec.motion === 'jump') {
      // Hock accelerates into the skid; the train crosses at constant speed.
      if (mark.turns) {
        const route = kitchenRoute(mark);
        const legs = route.length - 1;
        const leg = Math.min(legs - 1, Math.floor(p * legs));
        const a = route[leg], b = route[leg + 1], along = p * legs - leg;
        corners = route.slice(Math.floor(before * legs) + 1, leg + 1);
        m.x = a.x + (b.x - a.x) * along;
        m.z = a.z + (b.z - a.z) * along;
        m.facing = Math.sign(b.x - a.x) || m.facing;
      } else {
        const travel = spec.motion === 'jump' ? Math.min(1, p / impactBeat(mark.move)) :
          mark.move === 'brake' ? 1 - (1 - p) ** 2 : spec.motion === 'skate' ? p*p : p;
        m.x = mark.fromX + (mark.toX - mark.fromX) * travel;
        m.z = mark.fromZ + (mark.toZ - mark.fromZ) * travel;
      }
    }
    const impact = impactBeat(mark.move);
    // A stationary strike pulses once, even if a fighter walks into its follow-through.
    if (traveling || (p >= impact && !this.pulseSpent)) {
      const sweep = traveling ? [{ x: oldX, z: oldZ }, ...corners, m] : [];
      for (const hero of heroes) {
        const h = hero.view;
        const inside = traveling ? sweep.slice(1).some((point, i) =>
          kitchenContact(h, sweep[i].x, sweep[i].z, point.x, point.z, mark.move))
          : kitchenContact(h, mark.toX, mark.toZ, mark.toX, mark.toZ, mark.move);
        if (inside && !this.contacts.has(h.slot)) {
          this.contacts.add(h.slot);
          hero.hit(this.stats.damage, Math.sign(h.x - m.x) || m.facing, events, isMeatBoss(m.kind) ? 330 : 210);
        }
      }
      if (!traveling) {
        this.pulseSpent = true;
        events.push(mark.move === 'fork' ? 'baron-fork' : `${m.kind}-strike`);
      }
    }
    if (p >= 1) this.kitchenOpening(mark, this.stats.recovery);
  }

  private kitchenOpening(mark: MarkedAttack, cooldown: number) {
    this.cooldown = cooldown;
    this.start('stunned', MOVES[mark.move].opening);
    if (mark.plan) this.view.special = mark;
  }

  private kitchenHit(
    heroes: Fighter[], events: BrawlEvent[], mark: MarkedAttack, from: KitchenPoint, to: KitchenPoint,
  ) {
    const m = this.view;
    for (const hero of heroes) {
      const h = hero.view;
      if (!this.contacts.has(-h.slot) && kitchenContact(h, from.x, from.z, to.x, to.z, mark.move)) {
        this.contacts.add(-h.slot);
        hero.hit(this.stats.damage, Math.sign(h.x - m.x) || m.facing, events, isMeatBoss(m.kind) ? 330 : 210);
      }
    }
  }

  private plannedAttack(before: number, left: number, heroes: Fighter[], pack: Meat[], events: BrawlEvent[]) {
    const m = this.view, mark = m.special!, plan = mark.plan!, p = m.actionProgress;
    const from = { x: mark.fromX, z: mark.fromZ }, to = { x: mark.toX, z: mark.toZ };
    const travel = (start: number, end: number) => clamp((p - start) / (end - start), 0, 1);
    const place = (next: KitchenPoint) => { m.x = next.x; m.z = next.z; };
    let bowls = 0;
    if (mark.move === 'barrel' || mark.move === 'bank') {
      const old = { x: m.x, z: m.z };
      const next = routePosition(mark, p);
      const sweep = (a: KitchenPoint, b: KitchenPoint) => {
        this.kitchenHit(heroes, events, mark, a, b);
        for (const other of pack) {
          const target = other.view;
          if (other !== this && other.canBeHit(left) && !this.contacts.has(target.id) &&
            kitchenContact(target, a.x, a.z, b.x, b.z, mark.move)) {
            this.contacts.add(target.id);
            other.bowled(36, m, events);
            bowls++;
          }
        }
      };
      place(next);
      if (mark.turns && before < .5 && p >= .5) {
        sweep(old, mark.turns[0]);
        events.push('baron-beat');
        m.facing = next.direction || m.facing;
        sweep(mark.turns[0], next);
      } else {
        m.facing = next.direction || m.facing;
        sweep(old, next);
      }
      if (p >= 1) events.push('baron-crash');
    } else if (mark.move === 'spoon' || mark.move === 'pepperGap') {
      const sweep = plan.zones[0];
      const { from: start, to: end } = mark.move === 'spoon' ? SPOON_SWEEP : PEPPER_SWEEP;
      const sweepTime = travel(start, end);
      place(betweenKitchenPoints(from, to, sweepTime));
      if (p >= start && before < end) {
        const previous = clamp((before - start) / (end - start), 0, 1);
        this.kitchenHit(heroes, events, mark,
          betweenKitchenPoints(sweep.from, sweep.to, previous), betweenKitchenPoints(sweep.from, sweep.to, sweepTime));
      }
      if (before < start && p >= start) events.push(`${m.kind}-strike`);
    } else {
      switch (mark.move) {
        case 'parade': place(betweenKitchenPoints(from, to, travel(0, plan.zones[0].at))); break;
        case 'plates': place(betweenKitchenPoints(from, to, travel(.24, .80))); break;
        case 'split':
          m.exposed = p >= SPLIT_EXPOSURE.from && p < SPLIT_EXPOSURE.to;
          if (before < SPLIT_EXPOSURE.from && p >= SPLIT_EXPOSURE.from) events.push('doubledeck-beat');
          break;
        case 'steam': place(betweenKitchenPoints(from, to, travel(0, .57))); break;
        case 'cracks': {
          const next = routePosition(mark, travel(0, CRACKS_TRACE_END));
          place(next);
          m.facing = next.direction || m.facing;
          if (before < CRACKS_TRACE_END && p >= CRACKS_TRACE_END) events.push('hock-strike');
          break;
        }
        case 'skateTrace': {
          const next = routePosition(mark, travel(0, SKATE_TRACE_END));
          place(next);
          m.facing = next.direction || m.facing;
          break;
        }
        case 'cross': place(betweenKitchenPoints(from, to, travel(.38, .79))); break;
      }
      let struck = false;
      for (const zone of plan.zones) {
        if (before < zone.at && p >= zone.at) {
          this.kitchenHit(heroes, events, mark, zone.from, zone.to);
          struck = true;
        }
      }
      if (struck) {
        events.push(mark.move === 'cracks' ? 'hock-beat' : mark.move === 'skateTrace' ? 'crew-ice-crack' : `${m.kind}-strike`);
      }
    }
    if (p >= 1) this.kitchenOpening(mark, isMeatBoss(m.kind) ? .18 : this.stats.recovery);
    return bowls;
  }

  private pickFlank(left: number, heroes: Fighter[], pack: Meat[]) {
    const m = this.view;
    this.flank = null;
    if (m.kind !== 'burger' && (m.kind !== 'baron' || m.alley)) return;
    const h = this.chooseTarget(heroes);
    if (!h) return;
    const boss = m.kind === 'baron';
    if (boss && Math.abs(h.x - m.x) >= 180) return; // Already has a runway.
    const inset = ATTACK_INSET[m.kind];
    const gap = boss ? 215 : 95;
    // Burgers cut around a counter to the other shoulder. Baron backs up
    // for a charge, taking the open side if the party pinned him at a wall.
    let side = (Math.sign(h.x - m.x) || m.facing) * (boss ? -1 : 1);
    const room = side > 0 ? left + VIEW_WIDTH - inset - h.x : h.x - left - inset;
    if (room < gap * 0.7) side *= -1;
    const x = clamp(h.x + side * gap, left + inset, left + VIEW_WIDTH - inset);
    let best = -Infinity;
    for (const direction of [this.slipSide, -this.slipSide]) {
      const z = clamp(h.z + direction * (boss ? 40 : 66), 8, 172);
      let space = 110;
      for (const other of pack) {
        if (other === this || !other.view.hp) continue;
        const destination = other.flank ?? other.view;
        space = Math.min(space, Math.hypot(x - destination.x, z - destination.z));
      }
      const score = space + Math.abs(z - h.z);
      if (score > best) { best = score; this.flank = { x, z }; }
    }
    this.flankTime = 2.1;
  }

  private walk(dt: number, left: number, vx: number, vz: number, pack: Meat[], heroes: Fighter[]) {
    const m = this.view;
    let avoidX = 0, avoidZ = 0;
    const avoid = (x: number, z: number, width: number, tie: number) => {
      const nx = (m.x - x) / width, nz = (m.z - z) / 29;
      if (Math.abs(nx) >= 1 || Math.abs(nz) >= 1) return;
      const distance = Math.hypot(nx, nz);
      if (distance >= 1) return;
      const push = 1 - distance;
      avoidX += push * (distance ? nx / distance : tie) * 165;
      // In a single file the forward push is blocked. Pass on a stable
      // side instead of walking through an ally or flipping the draw order.
      const side = z < 12 ? 1 : z > 168 ? -1 : tie;
      const depth = Math.abs(nz) < .05 ? side : Math.sign(nz);
      avoidZ += push * depth * 115;
    };
    for (const other of pack) {
      if (other !== this && other.view.hp && other.view.action !== 'launched') {
        avoid(other.view.x, other.view.z, isMeatBoss(m.kind) || isMeatBoss(other.view.kind) ? 65 : 52,
          Math.sign(m.id - other.view.id));
      }
    }
    for (const { view: h } of heroes) {
      if (h.hp) avoid(h.x, h.z, 38, this.slipSide);
    }
    const inset = ATTACK_INSET[m.kind];
    const brisk = isMeatBoss(m.kind) && (m.stage || m.alley);
    const xCap = brisk ? 244 : 184, zCap = brisk ? 167 : 132;
    m.x = clamp(m.x + dt * clamp(vx + avoidX, -xCap, xCap), left + inset, left + VIEW_WIDTH - inset);
    m.z = clamp(m.z + dt * clamp(vz + avoidZ, -zCap, zCap), 0, 180);
  }

  tick(dt: number, left: number, heroes: Fighter[], pack: Meat[], mayAttack: boolean, events: BrawlEvent[]): number {
    const m = this.view;
    if (m.hp <= 0 && m.action !== 'launched') return 0;
    if (m.kind === 'steak' && !this.servingPass && m.hp <= m.maxHp / 2) {
      this.servingPass = true;
      this.course = 0;
    }
    const stats = this.stats;
    this.cooldown = Math.max(0, this.cooldown - dt);
    const before = m.actionProgress;
    this.elapsed += dt;
    m.actionProgress = this.duration ? Math.min(1, this.elapsed / this.duration) : 0;
    if (m.action === 'entry') {
      const step = Math.min(Math.abs(this.entryEnd - m.x), ENTRY_SPEED[m.kind] * dt);
      m.x += m.facing * step;
      if (step === 0 || m.actionProgress >= 1) {
        m.x = this.entryEnd;
        this.start('move');
      }
      return 0;
    }
    m.x = clamp(m.x + this.impulse * dt, left + 18, left + VIEW_WIDTH - 18);
    m.z = clamp(m.z + this.depthImpulse * dt, 0, 180);
    this.impulse *= Math.exp(-8 * dt);
    this.depthImpulse *= Math.exp(-8 * dt);

    switch (m.action) {
      case 'hurt':
        if (m.actionProgress >= 1) {
          if (m.kind === 'burger' && !this.flank) this.pickFlank(left, heroes, pack);
          this.start('move');
        }
        return 0;
      case 'stunned':
        if (m.actionProgress >= 1) {
          this.pickFlank(left, heroes, pack);
          this.start('move');
        }
        return 0;
      case 'windup':
        if (m.special && isMeatBoss(m.kind)) {
          for (const beat of BOSS_WARNING_BEATS[m.special.move] ?? []) {
            if (before < beat && m.actionProgress >= beat) events.push(`${m.kind}-beat`);
          }
        }
        if (m.actionProgress >= 1) {
          const rolling = !m.special && (m.kind === 'sausage' || m.kind === 'baron');
          if (m.special) this.start('attack', MOVES[m.special.move].time);
          else if (m.kind === 'chicken' || m.kind === 'colonel') this.start('leap', stats.attack);
          else this.start(m.kind === 'burger' ? 'attack' : 'roll', stats.attack);
          const traveling = m.special && (MOVES[m.special.move].motion === 'dash' || MOVES[m.special.move].motion === 'skate');
          if ((traveling && m.special?.move !== 'cracks') || (!m.special && m.kind !== 'colonel')) {
            events.push(`${m.kind}-strike`);
          }
          if (rolling) events.push('roll');
        }
        return 0;
      case 'leap':
        this.leap(heroes, events);
        return 0;
      case 'roll':
      case 'launched':
        return this.roll(dt, left, heroes, pack, events);
      case 'attack': {
        if (m.special?.plan) return this.plannedAttack(before, left, heroes, pack, events);
        if (m.special) { this.kitchenAttack(before, heroes, events); return 0; }
        m.x = clamp(m.x + dt * 125 * m.facing, left + 18, left + VIEW_WIDTH - 18);
        let blocked = false;
        for (const hero of heroes) {
          const h = hero.view;
          const ahead = (h.x - m.x) * m.facing;
          if (!this.contacts.has(h.slot) && ahead >= -10 && ahead <= 65 && Math.abs(h.z - m.z) <= 30 &&
            hero.hit(stats.damage, m.facing, events)) {
            this.contacts.add(h.slot);
            if (h.action === 'block') {
              // The shoulder check glances off the shield. Meet the skid
              // with a bat, or sidestep the check to punish in place.
              this.impulse = -m.facing * 550;
              this.depthImpulse = (Math.sign(m.z - h.z) || this.slipSide) * 240;
              blocked = true;
              break;
            }
          }
        }
        if (blocked || m.actionProgress >= 1) {
          this.cooldown = stats.recovery;
          this.start('stunned', 0.36);
        }
        return 0;
      }
    }

    const h = this.chooseTarget(heroes);
    if (!h) return 0;
    // A fighter countered at the door (or knocked back into the wall) must
    // step fully into view again before showing a windup.
    const minX = left + ATTACK_INSET[m.kind], maxX = left + VIEW_WIDTH - ATTACK_INSET[m.kind];
    const toLane = clamp(m.x, minX, maxX) - m.x;
    const brisk = isMeatBoss(m.kind) && (m.stage || m.alley);
    const speed = stats.speed * (brisk ? 1.39 : 1);
    if (Math.abs(toLane) > speed * dt) {
      m.x += Math.sign(toLane) * speed * dt;
      return 0;
    }
    m.x += toLane;
    if (this.flank) {
      const dx = this.flank.x - m.x, dz = this.flank.z - m.z;
      const speed = m.kind === 'baron' ? (m.alley ? 220 : 182) : 155;
      const time = Math.max(dt, Math.abs(dx) / speed, Math.abs(dz) / (speed * .72));
      if (Math.abs(dx) > 14) m.facing = Math.sign(dx);
      this.walk(dt, left, dx / time, dz / time, pack, heroes);
      this.flankTime -= dt;
      if (time <= dt || this.flankTime <= 0) this.flank = null;
      return 0;
    }
    const dx = h.x - m.x;
    const dz = h.z - m.z;
    if (Math.abs(dx) > 14) m.facing = Math.sign(dx);
    const move = kitchenMove(m, this.course);
    const reach = move ? MOVES[move] : stats;
    if (mayAttack && !this.cooldown && Math.abs(dx) <= reach.reach && Math.abs(dz) <= reach.lane) {
      m.facing = Math.sign(dx) || m.facing;
      this.impulse = 0;
      this.depthImpulse = 0;
      this.contacts.clear();
      if (move) {
        m.special = markKitchenAttack(move, m, h, minX, maxX);
        if (move === 'barrel' || move === 'bank') {
          m.facing = Math.sign(m.special.plan!.prop!.x - m.x) || m.facing;
          for (const { view: other } of pack) {
            if (kitchenContact(other, m.x, m.z, m.x, m.z, move)) this.contacts.add(other.id);
          }
        }
        this.pulseSpent = false;
        this.course++;
      } else if (m.kind === 'chicken' || m.kind === 'colonel') {
        this.takeoffX = m.x;
        this.takeoffZ = m.z;
        // A short kick holds its lane and lands a boot's length short. The
        // Colonel commits both axes to his target's footprint at the first tell.
        const distance = Math.max(0, Math.abs(dx) - 16);
        m.landingX = clamp(m.kind === 'colonel' ? h.x : m.x + m.facing * distance, minX, maxX);
        m.landingZ = m.kind === 'colonel' ? h.z : m.z;
      } else if (m.kind !== 'burger') {
        // Overlapping feet at the start of a tell aren't a new collision.
        // An ally farther down the lane, or crossing during the tell, is.
        const width = m.kind === 'baron' ? 34 : 23;
        for (const { view: other } of pack) {
          if (Math.abs(other.x - m.x) <= 25 && Math.abs(other.z - m.z) <= width) this.contacts.add(other.id);
        }
        if (m.kind === 'baron' && m.alley) this.course++;
      }
      this.start('windup', move ? MOVES[move].tell : stats.windup);
      events.push('windup');
      if (isMeatBoss(m.kind)) events.push(`${m.kind}-tell`);
      if (m.kind === 'chop' || m.kind === 'stacker') events.push(`${m.kind}-ready`);
      return 0;
    }

    // When the front line is busy, approach its flanks instead of piling
    // every support directly onto the players.
    const closeRange = this.isRanged ? this.cooldown > .22 ? 200 : 125
      : m.kind === 'sausage' ? 106 + (m.id % 4) * 19 : 31 + (m.id % 4) * 10;
    const standOff = brisk || mayAttack ? closeRange : 146 + (m.id % 4) * 24;
    const lane = this.isRanged && this.cooldown > .22 ? clamp(h.z + this.slipSide * 73, 20, 160)
      : brisk || mayAttack ? h.z + ((m.id % 5) - 2) * 6 : 18 + (m.id % 5) * 36;
    const along = clamp((Math.abs(dx) - standOff) / 26, -1, 1) * m.facing;
    const across = clamp((lane - m.z) / 22, -1, 1);
    this.walk(dt, left, speed * along, speed * .72 * across, pack, heroes);
    return 0;
  }
}
