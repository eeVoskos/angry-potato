import type { HeroRig } from '../art/heroRig.ts';
import { WEAPONS } from '../data/weapons.ts';
import type { HeavyStyle, WeaponDef } from '../types.ts';
import { HERO_MOTION } from './heroMotion.ts';
import type { VfxSystem } from './vfxSystem.ts';

/** Contact geometry in Waterpark world units, before either chapter's projection. */
export function weaponStrike(weapon: WeaponDef, heavy: boolean, comboStep: number) {
  const finisher = !heavy && comboStep === 3;
  const style = heavy ? weapon.heavyStyle : null;
  return {
    style,
    reach: heavy ? weapon.range * (style === 'quake' ? 1.55 : 1.28) : weapon.range,
    depth: heavy ? 1.95 : 1.05,
    damage: Math.round((heavy ? weapon.heavyDamage : weapon.damage) * (finisher ? 1.35 : 1)),
    knockback: weapon.knockback * (heavy ? 1.55 : finisher ? 1.25 : .85),
    stun: heavy ? weapon.stunDuration : finisher ? .35 : .18,
    hitSound: heavy ? 'hit_heavy' as const : weapon.hitSound,
  };
}

export type WeaponStrike = ReturnType<typeof weaponStrike>;

export function inWeaponReach(strike: WeaponStrike, forward: number, dz: number, targetScale: number) {
  const around = strike.style === 'whirlwind' || strike.style === 'quake';
  return (around || forward >= -.18) && Math.abs(dz) <= strike.depth + targetScale * .35 &&
    Math.hypot(forward, dz * 1.15) <= strike.reach + targetScale * .55;
}

export function heavyReleaseVelocity(style: HeavyStyle, facing: number, velocity: number) {
  if (style === 'thrust') return facing * 12.5;
  if (style === 'whirlwind' || style === 'quake') return velocity;
  return velocity + facing * HERO_MOTION.swingStep;
}

export function spawnWeaponTrail(vfx: VfxSystem, rig: HeroRig, action: 'light' | 'heavy',
  x: number, y: number, z: number, facing: number): void {
  const weapon = WEAPONS[rig.weaponId], color = weapon.accentColor;
  if (action === 'light') vfx.spawnSlash(0, 0, 0, 1, color, weapon.range * 1.05, false, rig.group);
  else if (weapon.heavyStyle === 'thrust') vfx.spawnSlash(.5, 0, 0, 1, color, 3.1, false, rig.group);
  else if (weapon.heavyStyle === 'whirlwind') vfx.spawnSlash(x, y, z, facing < 0 ? -1 : 1, color, 3.6, true);
  else if (weapon.heavyStyle === 'quake') vfx.spawnShockwaveRing(x + facing * .9, z, color, .5, 4.4, .42);
  else vfx.spawnSlash(0, 0, 0, 1, color, weapon.range * 1.35, false, rig.group);
}
