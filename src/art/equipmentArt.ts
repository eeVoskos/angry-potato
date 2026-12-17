import type { WeaponId } from '../types';
import type { EnemyWeaponId } from '../data/enemyEquipment.ts';

type EquipmentId = WeaponId | EnemyWeaponId | 'pot-lid';

// Five columns, row-major. Hero cels use the workshop angle and TOOL_ART
// grip; enemy cels point up from the same normalized palm.
export const EQUIPMENT_IDS = [
  'sword', 'bat', 'axe', 'mace', 'hammer',
  'pot-lid', 'hatchet', 'cutlass', 'sling', 'club',
  'bow', 'fan', 'mallet', 'fork', 'spoon',
  'cleaver', 'hook', 'spatula', 'star', 'pike',
] as const satisfies readonly EquipmentId[];
export const EQUIPMENT_CELL_SIZE = 256;
export const EQUIPMENT_COLUMNS = 5;
export const ENEMY_GRIP = { u: 78 / 160, v: 114 / 160 };
const cels = new Map<EquipmentId, HTMLCanvasElement>();
let bank: HTMLImageElement | undefined;
let loading: Promise<void> | undefined;

export function loadEquipmentArt(): Promise<void> {
  return loading ??= (async () => {
    const image = new Image();
    try {
      image.src = new URL('./art/equipment/weapons.webp', document.baseURI).href;
      await image.decode();
      if (image.naturalWidth !== EQUIPMENT_COLUMNS * EQUIPMENT_CELL_SIZE ||
          image.naturalHeight !== EQUIPMENT_IDS.length / EQUIPMENT_COLUMNS * EQUIPMENT_CELL_SIZE) {
        throw new Error('Unexpected equipment atlas dimensions');
      }
      bank = image;
    } catch (error) {
      console.warn('Could not load painted equipment', error);
    }
  })();
}

export function comicEquipment(id: EquipmentId): HTMLCanvasElement | undefined {
  if (!bank) return undefined;
  let canvas = cels.get(id);
  if (!canvas) {
    const index = EQUIPMENT_IDS.indexOf(id);
    const size = EQUIPMENT_CELL_SIZE;
    canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d')!.drawImage(bank, index % EQUIPMENT_COLUMNS * size,
      Math.floor(index / EQUIPMENT_COLUMNS) * size, size, size, 0, 0, size, size);
    cels.set(id, canvas);
  }
  return canvas;
}
