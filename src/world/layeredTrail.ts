import * as THREE from 'three';
import { TRAIL } from '../data/trail';
import type { ArenaTheme } from '../types';
import { sceneryTexture, type SceneryLayer } from './sceneryAssets';
import { fitTrailPlate, floorFrame, STAGE_PITCH } from './stageFloor';

type Painting = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
const skyScroll = .28;

export class LayeredTrail {
  readonly group = new THREE.Group();
  private readonly foreground: Painting;
  private readonly sky: Painting;
  private height = 12;
  private width = 64 / 3;
  private leftExtra = 0;
  private rightExtra = 0;
  private disposed = false;

  constructor(theme: ArenaTheme, private readonly traveling: boolean) {
    this.foreground = this.layer(theme, 'plate', -20, true);
    this.sky = this.layer(theme, 'sky', -30, false);
    this.frame(this.height, this.width, 0, 0);
  }

  private layer(theme: ArenaTheme, kind: SceneryLayer, order: number, transparent: boolean): Painting {
    const map = sceneryTexture(theme, kind, () => {
      if (this.disposed) return;
      material.visible = true;
      this.frame(this.height, this.width, this.leftExtra, this.rightExtra);
    });
    const material = new THREE.MeshBasicMaterial({ map, depthWrite: false, transparent, visible: false });
    const layer = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    layer.rotation.x = -STAGE_PITCH;
    layer.renderOrder = order;
    layer.frustumCulled = false;
    if (kind === 'sky') {
      layer.onBeforeRender = (_renderer, _scene, camera) => {
        const half = this.width / 2;
        const travel = Math.max(0, (this.traveling ? TRAIL.paintingWidth / 2 : 18) - half);
        const left = this.traveling ? Math.min(TRAIL.paintingCenterX - travel, TRAIL.gates[0] - half) : -travel;
        const right = this.traveling ? TRAIL.paintingCenterX + travel : travel;
        const track = right > left ? THREE.MathUtils.clamp((camera.position.x - left) / (right - left), 0, 1) : .5;
        const room = layer.scale.x - this.width;
        const sweep = Math.min(room, Math.max(0, this.foreground.scale.x - this.width) * skyScroll);
        layer.position.x = camera.position.x + (.5 - track) * sweep;
        layer.updateMatrixWorld();
      };
    }
    this.group.add(layer);
    return layer;
  }

  private aspect(layer: Painting) {
    const image = layer.material.map?.image as HTMLImageElement | undefined;
    return image?.naturalHeight ? image.naturalWidth / image.naturalHeight : 8;
  }

  frame(height: number, width: number, leftExtra: number, rightExtra: number) {
    this.height = height;
    this.width = width;
    this.leftExtra = leftExtra;
    this.rightExtra = rightExtra;
    const artWidth = this.traveling ? TRAIL.paintingWidth : 40;
    const center = this.traveling ? TRAIL.paintingCenterX : 0;
    const extendedWidth = artWidth + leftExtra + rightExtra;
    const fit = fitTrailPlate(artWidth, this.aspect(this.foreground));
    this.place(this.foreground, extendedWidth, fit.height, fit.centerY, 30);
    this.foreground.position.x = center + (rightExtra - leftExtra) / 2;
    // Cover wide views with the very edges of the artwork. Each interior
    // pixel stays in the same world position when the shot is resized.
    const map = this.foreground.material.map!;
    map.offset.x = -leftExtra / artWidth;
    map.repeat.x = extendedWidth / artWidth;
    const skyHeight = height + 1.4;
    this.place(this.sky, Math.max(width * 1.07, skyHeight * this.aspect(this.sky)), skyHeight, floorFrame(height).center, 38);
  }

  private place(layer: Painting, width: number, height: number, up: number, behind: number) {
    const sin = Math.sin(STAGE_PITCH), cos = Math.cos(STAGE_PITCH);
    layer.position.y = up * cos - behind * sin;
    layer.position.z = -up * sin - behind * cos;
    layer.scale.set(width, height, 1);
  }

  dispose() {
    this.disposed = true;
    for (const layer of [this.foreground, this.sky]) {
      layer.geometry.dispose();
      layer.material.map?.dispose();
      layer.material.dispose();
    }
  }
}
