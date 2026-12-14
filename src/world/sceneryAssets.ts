import * as THREE from 'three';

export type SceneryLayer = 'sky' | 'plate';

export function sceneryTexture(stage: string, layer: SceneryLayer, loaded?: (map: THREE.Texture) => void) {
  const map = new THREE.TextureLoader().load(`./art/stages/${stage}/${layer}.webp`, loaded);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
