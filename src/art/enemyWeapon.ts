import * as THREE from 'three';
import type { EnemyWeaponId } from '../data/enemyEquipment.ts';
import { makeTexture } from './spriteFactory';
import { comicEquipment, ENEMY_GRIP } from './equipmentArt';
import type { PaperPuppet } from './paperPuppet';
import { drawnGrip } from './inkGrip';

const size = 160, gripX = size * ENEMY_GRIP.u, gripY = size * ENEMY_GRIP.v;
const ink = '#3b2b37', steel = '#aad1c6', darkSteel = '#587d7c', wood = '#c59451', binding = '#9e513f';
const drawings = new Map<EnemyWeaponId, THREE.CanvasTexture>();

export function enemyWeaponInk(kind: EnemyWeaponId) {
  const cached = drawings.get(kind);
  if (cached) return cached;
  const painted = comicEquipment(kind);
  if (painted) {
    const texture = makeTexture(painted);
    drawings.set(kind, texture);
    return texture;
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  c.translate(gripX, gripY);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const fill = (shape: string, color: string, width = 5) => {
    const path = new Path2D(shape);
    c.fillStyle = color;
    c.fill(path);
    if (width) {
      c.strokeStyle = ink;
      c.lineWidth = width;
      c.stroke(path);
    }
  };
  if (kind === 'star') {
    fill('M-3-65L13-30L44-48L29-13L55 4L20 8L11 42L-6 14L-40 28L-20-1L-53-27L-14-23Z', steel);
    fill('M-8-5L6-15L19-2L5 11Z', darkSteel, 3);
  } else if (kind === 'bow') {
    fill('M-35-75Q45-63 43-21Q42 13-27 38L-36 30Q19 7 22-19Q23-49-42-66Z', wood);
    c.beginPath();
    c.moveTo(-35, -70); c.lineTo(-15, -24); c.lineTo(-32, 34);
    c.strokeStyle = ink; c.lineWidth = 3;
    c.stroke();
    fill('M-22-29H45L43-36L64-22L42-12L46-18H-22Z', steel, 3);
  } else {
    fill('M-7 22L-7-64L6-68L10 24L7 31L-7 29Z', wood);
    fill('M-7-8L8-10L9 19L-7 21Z', binding, 3);
    switch (kind) {
      case 'hatchet':
        fill('M2-70Q21-72 38-90Q55-72 45-51Q23-51 5-60Z', steel);
        fill('M39-84Q49-69 44-57L36-57Q40-72 34-79Z', '#e3ddbc', 0);
        break;
      case 'cutlass':
        fill('M-3-26L-3-58Q11-83 32-92Q21-66 17-53L12-26Z', steel);
        fill('M-16-29Q4-37 22-29L18-20L-15-20Z', '#dfac62', 4);
        break;
      case 'sling':
        fill('M-8-31L-26-70L-18-86L-8-77L-11-68L1-50L19-75L29-74L29-65L8-33Z', wood);
        fill('M-20-77L-4-68L23-74L24-69L-4-59L-23-73Z', binding, 3);
        break;
      case 'mallet':
        fill('M-30-78L29-82L42-71L39-43L-29-43L-36-55Z', '#c39c5d');
        fill('M-29-53H36L34-47H-25Z', '#805744', 0);
        break;
      case 'fan':
        fill('M0-37Q-20-42-48-79Q-17-98 37-84Q22-55 0-37Z', '#d47f54');
        c.stroke(new Path2D('M0 -42L-29 -86M0 -43L-7 -90M1 -42L14 -89'));
        break;
      case 'fork':
        fill('M-7-41L-20-62L-19-88L-11-91L-9-68L1-58L10-68L13-91L22-87L21-61L8-41Z', steel);
        break;
      case 'spoon':
        fill('M-12-82Q5-97 22-84Q34-69 25-51Q15-35-1-42Q-19-47-17-62Z', '#dba17a');
        fill('M-13-67Q-9-40 15-45L6-39Q-15-43-16-60Z', '#a86655', 0);
        break;
      case 'cleaver':
        fill('M-7-38L-9-76L48-81L51-44L41-37Z', steel);
        fill('M-4-70L44-75L43-65L-4-59Z', darkSteel, 0);
        break;
      case 'hook':
        fill('M-6-48L-9-72Q-8-91 14-91Q34-89 32-70L24-68Q25-83 13-82Q2-80 4-70L8-48Z', steel);
        break;
      case 'spatula':
        fill('M-8-47L-22-61L-25-90L26-90L22-62L8-47Z', steel);
        c.stroke(new Path2D('M-10 -79L-9 -64M0 -79V-62M11 -79L10 -64'));
        break;
      case 'pike':
        fill('M-5-55L-16-67L0-108L17-67L6-55Z', steel);
        fill('M1-102L13-67L2-59Z', darkSteel, 0);
        break;
      case 'club':
        fill('M-9-35Q-17-57-19-80Q-18-94 0-93Q21-93 21-80Q19-60 10-35Z', '#ba8151');
        fill('M-18-82Q-18-53-10-47L-4-49L-10-85Z', '#86533f', 0);
        break;
    }
  }
  const texture = makeTexture(canvas);
  drawings.set(kind, texture);
  return texture;
}

export type EquipmentPose = 'held' | 'tell' | 'swing' | 'away';

/** Rotate the implement around the hand already painted into each cel. */
export class EnemyWeapon {
  readonly mesh: THREE.Mesh;

  constructor(kind: EnemyWeaponId, private readonly body: THREE.Mesh<PaperPuppet>, units: number) {
    const extent = units * .92;
    const geometry = new THREE.PlaneGeometry(extent, extent);
    geometry.translate(extent * (.5 - ENEMY_GRIP.u), extent * (ENEMY_GRIP.v - .5), 0);
    const material = new THREE.MeshBasicMaterial({
      map: enemyWeaponInk(kind), transparent: true, alphaTest: .06, depthWrite: false,
      side: THREE.DoubleSide, forceSinglePass: true,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.z = -.035;
    body.add(this.mesh);
  }

  pose(drawing: HTMLCanvasElement, pose: EquipmentPose, progress = 0) {
    this.mesh.visible = pose !== 'away';
    const { u, v } = drawnGrip(drawing);
    this.body.geometry.attachment(u, v, this.mesh.position);
    if (!this.mesh.visible) return;
    const p = Math.max(0, Math.min(1, progress));
    this.mesh.rotation.z = pose === 'tell' ? .72 : pose === 'swing' ? .45 - 1.5 * Math.sin(p * Math.PI * .5) : -.18;
  }
}
