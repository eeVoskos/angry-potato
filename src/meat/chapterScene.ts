import * as THREE from 'three';
import { CAMERA_Z, STAGE_PITCH } from '../world/stageFloor';
import { VIEW_HEIGHT, VIEW_WIDTH } from './contracts';
import { HEIGHT_PIXELS, LANE_PIXELS, PIXELS } from './chapterProjection';
export { HEIGHT_PIXELS, LANE_PIXELS, PIXELS } from './chapterProjection';

// Waterpark frames twelve world units vertically. The alley's painted rear
// and front walking limits sit at screen rows 300 and 480 in its 960×540 shot.
export const REAR_FOOT_ROW = 300;
const MIDDLE_LANE = 90;
export const worldZ = (lane: number) => (lane - MIDDLE_LANE) / LANE_PIXELS;

export function chapterCamera() {
  const w = VIEW_WIDTH / PIXELS;
  const camera = new THREE.OrthographicCamera(-w / 2, w / 2, 6, -6, .1, 110);
  camera.rotation.x = -STAGE_PITCH;
  const center = REAR_FOOT_ROW + MIDDLE_LANE - VIEW_HEIGHT / 2;
  camera.position.set(w / 2, (center + CAMERA_Z * LANE_PIXELS) / HEIGHT_PIXELS, CAMERA_Z);
  return camera;
}

export function screenLayer(camera: THREE.Camera, distance: number) {
  const root = new THREE.Group();
  root.position.set(-VIEW_WIDTH / (2 * PIXELS), VIEW_HEIGHT / (2 * PIXELS), -distance);
  root.scale.setScalar(1 / PIXELS);
  camera.add(root);
  return root;
}

export function texture(image: HTMLCanvasElement) {
  const map = new THREE.CanvasTexture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function plane(w: number, h: number, ink: THREE.MeshBasicMaterialParameters = {}) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, ...ink,
  }));
}

export function disposeMeshes(root: THREE.Object3D) {
  root.removeFromParent();
  root.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    child.geometry.dispose();
    child.material.dispose();
  });
}

// Sort entire cutouts by their feet, including both arm links and fingers.
// A jumping hero's center or a flashing body's visibility can't reorder a
// stacked pair. Geometry and materials are retained; only the order changes.
export function paperParts(root: THREE.Object3D): THREE.Mesh[] {
  const parts: THREE.Mesh[] = [];
  root.traverse(child => {
    if (child instanceof THREE.Mesh) {
      child.material.transparent = true;
      child.material.depthWrite = false;
      child.material.forceSinglePass = true;
      parts.push(child);
    }
  });
  return parts;
}
