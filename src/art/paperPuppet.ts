import * as THREE from 'three';

// Bend a small grid inside the original drawing. The two boots can now pass
// one another while the eyes stay together and the leafy crown follows the head.
export class PaperPuppet extends THREE.PlaneGeometry {
  private readonly size: number;

  constructor(size: number) {
    super(size, size, 8, 12);
    this.size = size;
    (this.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
  }

  pose(stride: number, lean: number, lift: number): void {
    const uv = this.attributes.uv;
    const positions = this.attributes.position;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i) - .5, v = uv.getY(i);
      const foot = Math.max(0, 1 - v / .31);
      const side = Math.max(-1, Math.min(1, u * 10));
      const step = stride * side;
      const crown = Math.max(0, v - .64);
      const x = u + step * foot * .13 + lean * v * v + crown * stride * .09;
      const y = v - .5 + foot * (.11 * Math.max(0, step) + lift) - lean * u * v * .34;
      positions.setXY(i, x * this.size, y * this.size);
    }
    positions.needsUpdate = true;
  }
}
