// Two banked heavy swings; light attacks stay available during recharge.
export const MAX_STAMINA = 100;
export const HEAVY_COST = 50;
export const STAMINA_PER_SECOND = 25;
export const HEAVY_RELEASE = .42;
export const BLAST_RADIUS = 7.4;

export function blastDamage(maxHp: number, boss: boolean, distance: number): number {
  const edge = Math.min(1, Math.max(0, distance / BLAST_RADIUS));
  const centerDamage = boss ? Math.min(155, maxHp * .26) : maxHp * .82;
  return Math.max(1, Math.round(centerDamage * (1 - .52 * edge)));
}
