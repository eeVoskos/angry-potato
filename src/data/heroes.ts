import type { Slot } from '../meat/contracts';
import type { WeaponId } from '../types';

export const HEROES = ['angry', 'sweet', 'fries', 'crisp'] as const;
export type HeroId = typeof HEROES[number];
export const heroNames: Record<HeroId, string> = {
  angry: 'Angry Potato', sweet: 'Sweet Potato', fries: 'Cousin Fries', crisp: 'Baby Crisp',
};
export interface Loadout {
  slot: Slot;
  hero: HeroId;
  weapon: WeaponId;
}
