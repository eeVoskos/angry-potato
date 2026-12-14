export const CARROT_ROLES = {
  thrower: { hp: 84, scale: 1, speed: 4.2, damage: 9, range: 5.8, stance: 3.9, tell: .68, action: .43 },
  guard: { hp: 92, scale: 1, speed: 4.1, damage: 12, range: 2.45, stance: 1.65, tell: .59, action: .38 },
  bruiser: { hp: 184, scale: 1.8, speed: 4.3, damage: 16, range: 3.15, stance: 2.1, tell: .86, action: .65 },
} as const;
export type CarrotRole = keyof typeof CARROT_ROLES;

// Reinforcements at the weighbridge share a camera stop with the bruiser.
export const CARROT_WAVES = [
  { counts: [5, 5, 6, 7], roster: ['thrower'], title: 'Raid on the Rows', hint: 'The scarf fighters throw axes!' },
  { counts: [7, 8, 10, 12], roster: ['thrower', 'guard', 'guard'], title: 'Shield Line', hint: 'Shield guards fight up close. Go around or use a heavy!' },
  { counts: [8, 11, 14, 16], lead: 'bruiser', roster: ['thrower', 'guard', 'thrower', 'guard', 'guard'], title: 'The Big One', hint: 'Step out of the shove, then swing!' },
  { counts: [9, 13, 18, 21], roster: ['guard', 'bruiser', 'thrower', 'guard', 'thrower'], title: 'The Weighbridge Army', hint: 'Here comes the rest of the raid!' },
] as const satisfies readonly {
  counts: readonly [number, number, number, number];
  lead?: CarrotRole;
  roster: readonly CarrotRole[];
  title: string;
  hint: string;
}[];
