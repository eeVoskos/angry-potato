import type * as THREE from 'three';
import { PaintedLane } from './paintedLane';

// One continuous painting spans the 3,360-unit route. Its cobbles continue
// to the foot of the frame, with no layer or panel changes during travel.
const PANORAMA_WIDTH = 3360;
let painting: HTMLImageElement | undefined;

export function preloadSmokehouse(): HTMLImageElement {
  if (!painting) {
    painting = new Image();
    painting.src = './art/trails/sausage-alley.jpg';
  }
  return painting;
}

export function smokehousePostcard(): string {
  return './art/menu/sausage-alley-postcard.jpg';
}

export class Smokehouse extends PaintedLane {
  constructor(camera: THREE.Camera, scene: THREE.Scene) {
    super(camera, scene, { plate: preloadSmokehouse(), width: PANORAMA_WIDTH });
  }
}
