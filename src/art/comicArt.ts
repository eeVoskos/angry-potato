import * as THREE from 'three';
import { HEROES, type HeroId } from '../data/heroes.ts';
import { VEGGIES } from '../data/levels.ts';
import { isMeatBoss, type MeatKind } from '../meat/contracts.ts';
import { kitchenCrew } from '../meat/kitchenCrews.ts';
import { PUBLISHED_LEVELS } from '../meat/levels.ts';
import type { VeggieKind } from '../types';
import fighterFit from './comic-fighter-fit.json' with { type: 'json' };

export const COMIC_CELL_SIZE = 256;
export const COMIC_FOOT_ROW = 243;
export const COMIC_GRIP: Record<HeroId, { skin: string; shade: string; shoulderU?: number }> = {
  angry: { skin: '#e0aa42', shade: '#b77b34' },
  sweet: { skin: '#d95831', shade: '#a94530' },
  fries: { skin: '#da4b39', shade: '#983d37', shoulderU: .14 },
  crisp: { skin: '#face7b', shade: '#bd8846', shoulderU: .13 },
};
const bossStages = new Map(PUBLISHED_LEVELS.map(level => [level.encounters.at(-1)?.boss, level.id]));
const rosterStages: Partial<Record<MeatKind, string>> = {
  chicken: 'poolside-bbq-ambush', burger: 'sausage-alley', chop: 'sausage-alley',
  stacker: 'sausage-alley', rasher: 'greasy-griddle-diner', meatball: 'bubbling-stew-cellar',
};
export const COMIC_ATLASES = [
  ...HEROES.map(hero => `hero-${hero}`),
  ...Object.keys(VEGGIES).map(kind => `veg-${kind}`),
  ...PUBLISHED_LEVELS.map(level => `meat-${level.id}`),
  'veg-carrot-thrower', 'meat-baron', 'meat-roller', 'meat-special',
];

const atlases = new Map<string, HTMLImageElement>();
const canvases = new Map<string, HTMLCanvasElement>();
const displayScales = new WeakMap<HTMLCanvasElement, number>();
const textures = new Map<HTMLCanvasElement, THREE.CanvasTexture>();
const fits: Readonly<Record<string, readonly number[]>> = fighterFit;
let loading: Promise<void> | undefined;

export function loadComicArt(): Promise<void> {
  return loading ??= Promise.all(COMIC_ATLASES.map(async key => {
    const img = new Image();
    try {
      img.src = new URL(`./art/fighters/${key}.webp`, document.baseURI).href;
      await img.decode();
      if (img.naturalWidth !== COMIC_CELL_SIZE * 4 || img.naturalHeight !== COMIC_CELL_SIZE * 2) {
        throw new Error('Unexpected atlas dimensions');
      }
      atlases.set(key, img);
    } catch (error) {
      // Offline or older cached pages can still use the original drawings.
      console.warn(`Could not load fighter art: ${key}`, error);
    }
  })).then(() => {});
}

function cel(atlas: string, index: number): HTMLCanvasElement | undefined {
  const image = atlases.get(atlas);
  if (!image) return undefined;
  const key = `${atlas}/${index}`;
  let canvas = canvases.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    const size = COMIC_CELL_SIZE;
    canvas.width = canvas.height = size;
    canvas.getContext('2d')!.drawImage(
      image, (index % 4) * size, Math.floor(index / 4) * size, size, size, 0, 0, size, size,
    );
    const fit = fits[atlas];
    if (fit) displayScales.set(canvas, fit.length === 1 ? fit[0] : fit[index % 4]);
    canvases.set(key, canvas);
  }
  return canvas;
}

export function comicHero(hero: HeroId, frame: number): HTMLCanvasElement | undefined {
  return cel(`hero-${hero}`, frame);
}

export function comicDisplayScale(canvas: HTMLCanvasElement): number {
  return displayScales.get(canvas) ?? 1;
}

export function comicTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  let texture = textures.get(canvas);
  if (!texture) {
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.userData.displayScale = comicDisplayScale(canvas);
    const { width, height } = canvas;
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
    let first = height, last = -1;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] < 224) continue;
      const row = Math.floor(i / (4 * width));
      first = Math.min(first, row);
      last = row;
    }
    texture.userData.displayHeight = last >= first ? (last - first + 1) / height : 1;
    textures.set(canvas, texture);
  }
  return texture;
}

export function comicEnemyScale(texture: THREE.Texture, bodyHeight: number, weight: 'regular' | 'bruiser' | 'boss'): number {
  const fit = Number(texture.userData.displayScale ?? 1);
  const height = Number(texture.userData.displayHeight ?? 1);
  // Measured from the feet to the top of the ink. Rendering alone uses this.
  const minimum = { regular: 1.95, bruiser: 2.38, boss: 2.9 }[weight];
  return Math.max(fit * 1.16, minimum / (height * bodyHeight));
}

type VeggiePose = 'normal' | 'windup' | 'attack' | 'hurt';
export function comicVeggie(kind: VeggieKind, boss: boolean, pose: VeggiePose, role?: string, footstep = 0) {
  if (!boss && kind === 'carrot' && role === 'thrower') {
    const index = { normal: footstep, windup: 4, attack: 5, hurt: 7 }[pose];
    return cel('veg-carrot-thrower', index) ?? cel('veg-carrot', pose === 'normal' ? 0 : 4);
  }
  const column = boss ? 3 : role === 'guard' || role === 'open' ? 1 : role === 'bruiser' ? 2 : 0;
  return cel(`veg-${kind}`, column + (pose === 'windup' || pose === 'attack' ? 4 : 0));
}

export type MeatCel = 'standing' | 'windup' | 'attack' | 'roll' | 'hurt' | 'spoonless';

export function comicMeat(kind: MeatKind, stage?: string, pose: MeatCel = 'standing') {
  if (kind === 'sausage') {
    return cel('meat-roller', { standing: 0, windup: 4, attack: 5, roll: 5, hurt: 6, spoonless: 0 }[pose]);
  }
  if (kind === 'ladle' && pose === 'spoonless') return cel('meat-special', 1);
  if (kind === 'baron') {
    const exact = pose === 'roll' ? cel('meat-special', 0) :
      cel('meat-baron', { standing: 0, windup: 4, attack: 5, hurt: 7, spoonless: 0 }[pose]);
    if (exact) return exact;
  }
  const boss = isMeatBoss(kind);
  const local = kitchenCrew(stage);
  const actualStage = boss ? bossStages.get(kind) :
    local && (kind === local.light || kind === 'burger' || kind === 'stacker') ? stage : rosterStages[kind];
  if (!actualStage) return undefined;
  const column = boss ? 3 : kind === 'burger' ? 1 : kind === 'stacker' ? 2 : 0;
  return cel(`meat-${actualStage}`, column + (pose === 'windup' || pose === 'attack' || pose === 'roll' ? 4 : 0));
}

export function comicMama(surprised: boolean) {
  return cel('meat-special', surprised ? 7 : 3);
}
