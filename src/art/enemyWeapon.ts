import * as THREE from 'three';
import type { EnemyWeaponId } from '../data/enemyEquipment.ts';
import { createWeaponArm, createWeaponHand, makeTexture } from './spriteFactory';

const size = 160, gripX = 78, gripY = 114;
const ink = '#3b2b37', steel = '#aad1c6', darkSteel = '#587d7c', wood = '#c59451', binding = '#9e513f';
const drawings = new Map<EnemyWeaponId, THREE.CanvasTexture>();

export function enemyWeaponInk(kind: EnemyWeaponId) {
  const cached = drawings.get(kind);
  if (cached) return cached;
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

const grips = new WeakMap<HTMLCanvasElement, number>();
function gripShoulder(canvas: HTMLCanvasElement): number {
  const found = grips.get(canvas);
  if (found !== undefined) return found;
  const w = canvas.width, h = canvas.height;
  const y = Math.round(h * .61);
  const data = canvas.getContext('2d')!.getImageData(0, y, w, 1).data;
  let x = Math.round(w * .72);
  while (x > w * .5 && data[x * 4 + 3] < 200) x--;
  const offset = Math.max(.06, x / w - .5);
  grips.set(canvas, offset);
  return offset;
}

export type EquipmentPose = 'held' | 'tell' | 'swing' | 'away';

/** Separate grip and implement, mounted on the actor's right (facing) side. */
export class EnemyWeapon {
  readonly parts: THREE.Mesh[];
  private readonly pivot = new THREE.Group();
  private readonly arm: THREE.Mesh;
  constructor(kind: EnemyWeaponId, body: THREE.Mesh, private readonly units: number, color: string) {
    const plane = (extent: number, map: THREE.Texture) => new THREE.Mesh(new THREE.PlaneGeometry(extent, extent),
      new THREE.MeshBasicMaterial({
        map, transparent: true, alphaTest: .06, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      }));
    const extent = units * .92;
    const tool = plane(extent, enemyWeaponInk(kind));
    tool.position.set(extent * (.5 - gripX / size), extent * (gripY / size - .5), .10);
    const hand = plane(.18 * units, createWeaponHand(color, binding));
    hand.position.z = .14;
    this.arm = plane(1, createWeaponArm(color, binding));
    this.arm.position.z = .12;
    this.pivot.add(tool, hand);
    body.add(this.arm, this.pivot);
    this.parts = [this.arm, tool, hand];
  }

  pose(drawing: HTMLCanvasElement, pose: EquipmentPose, progress = 0) {
    this.pivot.visible = this.arm.visible = pose !== 'away';
    if (!this.pivot.visible) return;
    const p = Math.max(0, Math.min(1, progress));
    const turn = pose === 'tell' ? .72 : pose === 'swing' ? .45 - 1.5 * Math.sin(p * Math.PI * .5) : -.18;
    const x = this.units * (pose === 'tell' ? .25 : pose === 'swing' ? .37 + .12 * Math.sin(p * Math.PI) : .39);
    const y = this.units * (pose === 'tell' ? .04 : -.13 + .05 * (pose === 'swing' ? Math.sin(p * Math.PI) : 0));
    this.pivot.position.set(x, y, 0);
    this.pivot.rotation.z = turn;
    const shoulder = gripShoulder(drawing) * this.units;
    const baseY = -.11 * this.units, dx = x - shoulder, dy = y - baseY;
    this.arm.position.set((shoulder + x) / 2, (baseY + y) / 2, .08);
    this.arm.rotation.z = Math.atan2(dy, dx);
    this.arm.scale.set(Math.hypot(dx, dy) + .11 * this.units, .13 * this.units, 1);
  }
}
