import * as THREE from 'three';
import { STAGE_PITCH } from '../world/stageFloor';

// Separate from the puppet: neither facing left nor squashing on impact can
// reverse the meter or tilt it into the fighter's head.
export class MobHealthBar extends THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  private readonly fill: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

  constructor(scale: number) {
    const width = 1.55 * Math.min(scale, 1.4);
    super(new THREE.PlaneGeometry(width, .21), new THREE.MeshBasicMaterial({ color: 0x302631 }));
    const innerWidth = width - .08;
    const ink = new THREE.PlaneGeometry(innerWidth, .13);
    ink.translate(innerWidth / 2, 0, 0); // scale about the left edge
    this.fill = new THREE.Mesh(ink, new THREE.MeshBasicMaterial({ color: 0x80d466 }));
    this.fill.position.set(-innerWidth / 2, 0, .015);
    this.add(this.fill);
    this.rotation.x = -STAGE_PITCH;
    this.visible = false;
  }

  setHealth(hp: number, maxHp: number): void {
    const ratio = Math.max(0, Math.min(1, hp / maxHp));
    this.fill.scale.x = ratio;
    this.fill.material.color.setHex(ratio > .5 ? 0x80d466 : ratio > .25 ? 0xffc24e : 0xf26053);
    this.visible = hp > 0 && hp < maxHp;
  }
}
