// Two banked heavy swings; light attacks stay available during recharge.
export const MAX_STAMINA = 100;
export const HEAVY_COST = 50;
export const STAMINA_PER_SECOND = 25;
export const HEAVY_RELEASE = .42;
export const PLAYER_MAX_HP = 120;
export const GUARD = { protection: .32, anger: 12 } as const;
export const FRONT_GUARD_DAMAGE = .65;

export function hpAfterGuard(hp: number, damage: number) {
  const chip = Math.max(2, Math.round(damage * .25));
  return Math.max(1, hp - chip);
}
export const DODGE = { duration: .24, cooldown: .62, invuln: .30 } as const;
export const SWING = {
  lightDuration: .28, heavyDuration: .70, comboWindow: .72, rechargeDelay: .18,
  lightContact: .22, lightEnd: .78, heavyEnd: .68,
} as const;
export const BLAST_RADIUS = 7.4;

export function blastDamage(maxHp: number, boss: boolean, distance: number): number {
  const edge = Math.min(1, Math.max(0, distance / BLAST_RADIUS));
  const centerDamage = boss ? Math.min(155, maxHp * .26) : maxHp * .82;
  return Math.max(1, Math.round(centerDamage * (1 - .52 * edge)));
}
