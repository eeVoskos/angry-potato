import type { BrawlInput, HeroView, Slot } from './contracts.ts';
import type { BrawlEvent } from './brawl.ts';
import { DODGE, GUARD, HEAVY_COST, HEAVY_RELEASE, hpAfterGuard, MAX_STAMINA, PLAYER_MAX_HP, STAMINA_PER_SECOND, SWING } from '../game/combatBalance.ts';
import { GRAVITY, HERO_MOTION, PLAYER_JUMP_VY, PLAYER_SPEED } from '../game/heroMotion.ts';
import { HEIGHT_PIXELS, LANE_PIXELS, PIXELS } from './chapterProjection.ts';
import { WEAPONS } from '../data/weapons.ts';
import { heavyReleaseVelocity, weaponStrike } from '../game/weaponCombat.ts';
import type { WeaponDef, WeaponId } from '../types.ts';

export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
export const INSET = 32;
export const IDLE_INPUT: BrawlInput = {
  x: 0, z: 0, light: false, heavy: false, jump: false, dodge: false,
  block: false, interact: false, pause: false, explosion: false,
};

const buttons = ['light', 'heavy', 'jump', 'dodge', 'explosion'] as const;
type Button = typeof buttons[number];
type TimedAction = 'light' | 'heavy' | 'dodge' | 'hurt' | 'explosion';
export function meatStrike(weapon: WeaponDef, heavy: boolean, comboStep: number) {
  const strike = weaponStrike(weapon, heavy, comboStep);
  // Preserve the loaner bat's playtested recoil and stagger, including its third jab.
  const shove = weapon.id === 'bat' ? (heavy ? 310 : comboStep === 3 ? 245 : 90) :
    strike.knockback * .86 * PIXELS;
  const hurtTime = weapon.id === 'bat' ? (heavy ? .34 : .17) : strike.stun * .94;
  return { ...strike, shove, hurtTime };
}
export type Strike = ReturnType<typeof meatStrike>;

export class Fighter {
  readonly view: HeroView;
  readonly swingHits = new Set<number>();
  battedSausage = false;
  input = IDLE_INPUT;
  private pending: Record<Button, number> = { light: 0, heavy: 0, jump: 0, dodge: 0, explosion: 0 };
  private staminaDelay = 0;
  private vy = 0;
  private elapsed = 0;
  private duration = 0;
  private comboWindow = 0;
  private vx = 0;
  private vz = 0;
  private dodgeCooldown = 0;

  constructor(slot: Slot, x: number, z: number, hp = PLAYER_MAX_HP, weaponId: WeaponId = 'bat') {
    this.view = {
      slot, weaponId, x, z, height: 0, facing: 1, hp, maxHp: PLAYER_MAX_HP, stamina: MAX_STAMINA,
      anger: 0, blastProgress: 0, action: 'idle', actionProgress: 0, reviveProgress: 0,
      invulnRemaining: 0, walkPhase: 0, comboStep: 0,
    };
  }

  sample(input: BrawlInput) {
    for (const button of buttons) {
      if (input[button] && !this.input[button]) this.pending[button] = 0.16;
    }
    // A caller may reuse and mutate the same input object each frame.
    this.input = { ...input };
  }

  private start(action: TimedAction, duration: number) {
    this.view.action = action;
    this.view.actionProgress = 0;
    this.duration = duration;
    this.elapsed = 0;
    this.swingHits.clear();
    this.battedSausage = false;
  }

  gainAnger(amount: number, events: BrawlEvent[]) {
    const h = this.view;
    if (h.hp <= 0 || h.anger === 100) return;
    h.anger = Math.min(100, h.anger + amount);
    if (h.anger === 100) events.push('anger-full');
  }

  tick(dt: number, events: BrawlEvent[]): Strike | 'explosion' | null {
    const h = this.view;
    if (h.hp <= 0) return null;
    const weapon = WEAPONS[h.weaponId];
    const length = Math.max(1, Math.hypot(this.input.x, this.input.z));
    const dx = this.input.x / length;
    const dz = this.input.z / length;
    h.invulnRemaining = Math.max(0, h.invulnRemaining - dt);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    const rechargeTime = Math.max(0, dt - this.staminaDelay);
    this.staminaDelay = Math.max(0, this.staminaDelay - dt);
    h.stamina = Math.min(MAX_STAMINA, h.stamina + rechargeTime * STAMINA_PER_SECOND);
    this.comboWindow = Math.max(0, this.comboWindow - dt);
    if (!this.comboWindow) h.comboStep = 0;
    const grounded = h.height <= .05 * HEIGHT_PIXELS;

    if (h.action !== 'dodge' && Math.abs(this.input.x) > .12) h.facing = Math.sign(dx);
    if (this.pending.explosion > 0) {
      this.pending.explosion = 0;
      if (h.anger === 100 && !h.blastProgress) {
        h.anger = 0;
        h.blastProgress = 1;
        h.invulnRemaining = Math.max(h.invulnRemaining, 1.35);
        h.comboStep = 0;
        this.comboWindow = 0;
        this.start('explosion', 0.55);
        events.push('explosion');
        return 'explosion';
      }
    }
    if (this.pending.dodge > 0 && !this.dodgeCooldown && h.action !== 'explosion') {
      this.pending.dodge = 0;
      const moving = Math.abs(dx) > .1 || Math.abs(dz) > .1;
      const magnitude = Math.hypot(dx, dz) || 1;
      this.vx = (moving ? dx / magnitude : h.facing) * HERO_MOTION.dodgeSpeedX;
      this.vz = (moving ? dz / magnitude : 0) * HERO_MOTION.dodgeSpeedZ;
      this.dodgeCooldown = DODGE.cooldown;
      h.invulnRemaining = Math.max(h.invulnRemaining, DODGE.invuln);
      this.start('dodge', DODGE.duration);
      events.push('dodge');
    } else {
      const blocking = this.input.block && grounded && !this.duration;
      if (this.pending.jump > 0 && grounded && h.action !== 'dodge') {
        this.pending.jump = 0;
        this.vy = PLAYER_JUMP_VY;
        events.push('jump');
      }
      if (this.duration === 0) {
        if (blocking) {
          h.action = 'block';
          h.actionProgress = 0;
        } else if (this.pending.heavy > 0 && h.stamina >= HEAVY_COST) {
          this.pending.heavy = 0;
          this.comboWindow = 0;
          h.comboStep = 0;
          h.stamina -= HEAVY_COST;
          this.start('heavy', SWING.heavyDuration / weapon.speed);
          this.staminaDelay = this.duration + SWING.rechargeDelay;
        } else if (this.pending.light > 0) {
          this.pending.light = 0;
          h.comboStep = (h.comboStep % 3) + 1;
          this.comboWindow = SWING.comboWindow;
          this.start('light', SWING.lightDuration / weapon.speed);
          this.vx += h.facing * HERO_MOTION.lightStep;
          events.push('light');
        } else {
          h.action = dx || dz ? 'move' : 'idle';
          h.actionProgress = 0;
        }
      }
    }
    for (const button of buttons) {
      this.pending[button] = Math.max(0, this.pending[button] - dt);
    }

    const action = h.action;
    if (action === 'dodge') {
      h.x += this.vx * dt * PIXELS;
      h.z += this.vz * dt * LANE_PIXELS;
    } else {
      const speed = action === 'hurt' ? 0 : action === 'block' ? HERO_MOTION.guardRatio :
        action === 'light' || action === 'heavy' || action === 'explosion' ? HERO_MOTION.swingRatio : 1;
      const moveX = dx * PLAYER_SPEED * speed;
      const moveZ = dz * PLAYER_SPEED * HERO_MOTION.depthRatio * speed;
      h.x += (moveX + this.vx) * dt * PIXELS;
      h.z += (moveZ + this.vz) * dt * LANE_PIXELS;
      const drag = Math.pow(HERO_MOTION.velocityAfterOneSecond, dt);
      this.vx *= drag;
      this.vz *= drag;
      h.walkPhase = grounded && Math.hypot(moveX, moveZ) > .4 ? h.walkPhase + dt * 15 : 0;
    }
    h.z = clamp(h.z, 0, 180);
    this.vy -= GRAVITY * dt;
    h.height += this.vy * dt * HEIGHT_PIXELS;
    if (h.height < 0) h.height = this.vy = 0;

    let strike: Strike | null = null;
    if (this.duration > 0) {
      const previous = h.actionProgress;
      this.elapsed += dt;
      h.actionProgress = Math.min(1, this.elapsed / this.duration);
      if (action === 'explosion') h.blastProgress = 1 - h.actionProgress;
      if (action === 'heavy' && h.actionProgress >= HEAVY_RELEASE && h.actionProgress <= SWING.heavyEnd) {
        if (previous < HEAVY_RELEASE) {
          this.vx = heavyReleaseVelocity(weapon.heavyStyle, h.facing, this.vx);
          events.push('heavy');
        }
        strike = meatStrike(weapon, true, h.comboStep);
      } else if (action === 'light' && h.actionProgress >= SWING.lightContact && h.actionProgress <= SWING.lightEnd) {
        strike = meatStrike(weapon, false, h.comboStep);
      }
      if (h.actionProgress >= 1) {
        this.duration = 0;
        h.action = 'idle';
        h.actionProgress = 0;
      }
    }
    return strike;
  }

  hit(damage: number, direction: number, events: BrawlEvent[], guardShove = 150) {
    const h = this.view;
    if (h.hp <= 0 || h.height > 23 || h.invulnRemaining > 0) return false;
    if (h.action === 'block') {
      h.hp = hpAfterGuard(h.hp, damage);
      this.vx = guardShove * direction / PIXELS;
      h.invulnRemaining = GUARD.protection;
      this.gainAnger(GUARD.anger, events);
      events.push('block');
      return true;
    }
    h.hp = Math.max(0, h.hp - damage);
    this.gainAnger(Math.round(22 + damage * 0.95), events);
    h.invulnRemaining = 0.72;
    this.vx = 195 * direction / PIXELS;
    this.comboWindow = 0;
    h.comboStep = 0;
    h.walkPhase = 0;
    this.vy = 0;
    h.height = 0;
    this.start('hurt', 0.24);
    events.push('hurt');
    if (!h.hp) {
      h.action = 'down';
      this.duration = 0;
      h.invulnRemaining = 0;
      events.push('down');
    }
    return true;
  }

  revive(events: BrawlEvent[]) {
    this.view.hp = this.view.maxHp * 0.35;
    this.view.action = 'idle';
    this.view.actionProgress = 0;
    this.view.reviveProgress = 0;
    this.view.stamina = 65;
    this.view.invulnRemaining = 2;
    this.staminaDelay = 0;
    this.dodgeCooldown = 0;
    this.vx = this.vz = this.vy = 0;
    this.pending = { light: 0, heavy: 0, jump: 0, dodge: 0, explosion: 0 };
    events.push('revive');
  }
}
