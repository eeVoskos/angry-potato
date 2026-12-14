import * as THREE from 'three';
import { KETCHUP, type KetchupDrop } from '../game/ketchupDrops';
import { createKetchupTextures } from './spriteFactory';

type Sheet = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

interface KetchupSticker {
  id: number;
  z: number; // Foot position in the simulation's native units for actor sorting.
  parts: [Sheet];
  ground: Sheet;
  frame: number;
}

// Both chapters can have a scene alive. Keep one quad for all live stickers;
// materials fade per drop, while the two painted maps belong to spriteFactory.
let quad: THREE.PlaneGeometry | undefined;
let liveStickers = 0;
const unchanged = (value: number) => value;

export class KetchupLayer {
  private readonly stickers = new Map<number, KetchupSticker>();
  private readonly parent: THREE.Object3D;
  private frame = 0;
  private disposed = false;

  constructor(parent: THREE.Object3D) {
    this.parent = parent;
  }

  private add(id: number): KetchupSticker {
    const maps = createKetchupTextures();
    const paper = quad ??= new THREE.PlaneGeometry(1, 1);
    const bottle = new THREE.Mesh(paper, new THREE.MeshBasicMaterial({
      map: maps.bottle, transparent: true, alphaTest: .02, depthWrite: false,
    }));
    bottle.scale.setScalar(1.5);
    const ground = new THREE.Mesh(paper, new THREE.MeshBasicMaterial({
      map: maps.ground, transparent: true, depthWrite: false,
    }));
    ground.rotation.x = -Math.PI / 2;
    ground.scale.setScalar(1.8);
    ground.renderOrder = -9; // Waterpark's painted lane is at -10.
    this.parent.add(ground, bottle);
    const sticker: KetchupSticker = { id, z: 0, parts: [bottle], ground, frame: this.frame };
    this.stickers.set(id, sticker);
    liveStickers++;
    return sticker;
  }

  sync(drops: readonly KetchupDrop[], worldX = unchanged, worldZ = unchanged) {
    if (this.disposed) return this.stickers.values();
    this.frame++;
    for (const { id, x, z, age } of drops) {
      const sticker = this.stickers.get(id) ?? this.add(id);
      sticker.frame = this.frame;
      sticker.z = z;
      const bottle = sticker.parts[0];
      const groundX = worldX(x), groundZ = worldZ(z);
      // Ease onto the floor just as the simulation makes the bottle collectible.
      const landing = Math.min(1, age / KETCHUP.landingGrace);
      const lift = .74 * (1 + Math.cos(Math.PI * landing)) / 2;
      const bob = .065 * (1 - Math.cos(age * 4.5));
      bottle.position.set(groundX, .68 + lift + bob, groundZ);
      bottle.rotation.z = Math.sin(age * 3.4) * .055;
      const opacity = Math.max(0, Math.min(1, (KETCHUP.lifetime - age) / 1.5));
      bottle.material.opacity = opacity;
      sticker.ground.position.set(groundX, .035, groundZ);
      sticker.ground.material.opacity = opacity * (.88 - lift * .2);
    }
    for (const sticker of this.stickers.values()) {
      if (sticker.frame !== this.frame) this.remove(sticker);
    }
    return this.stickers.values();
  }

  private remove(sticker: KetchupSticker) {
    const bottle = sticker.parts[0];
    bottle.removeFromParent();
    sticker.ground.removeFromParent();
    bottle.material.dispose();
    sticker.ground.material.dispose();
    this.stickers.delete(sticker.id);
    if (--liveStickers === 0) {
      bottle.geometry.dispose();
      quad = undefined;
    }
  }

  clear() {
    for (const sticker of this.stickers.values()) this.remove(sticker);
  }

  dispose() {
    this.clear();
    this.disposed = true;
  }
}
