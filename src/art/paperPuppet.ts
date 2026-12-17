import * as THREE from 'three';

const columns = 8, rows = 12;

// Bend a small grid inside the original drawing. The two boots can now pass
// one another while the eyes stay together and the leafy crown follows the head.
export class PaperPuppet extends THREE.PlaneGeometry {
  private readonly size: number;

  constructor(size: number) {
    super(size, size, columns, rows);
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

  /** Locate a point in the bent drawing using top-left image coordinates. */
  attachment(u: number, v: number, target: THREE.Vector3): void {
    const x = u * columns, y = v * rows;
    const col = Math.min(columns - 1, Math.floor(x)), row = Math.min(rows - 1, Math.floor(y));
    const dx = x - col, dy = y - row;
    const top = row * (columns + 1) + col;
    const bottom = top + columns + 1;
    const positions = this.attributes.position;
    // Interpolate on the same triangle that draws this part of the cel.
    const [a, b, c, wa, wb, wc] = dx + dy <= 1
      ? [top, top + 1, bottom, 1 - dx - dy, dx, dy]
      : [bottom + 1, bottom, top + 1, dx + dy - 1, 1 - dx, 1 - dy];
    target.x = positions.getX(a) * wa + positions.getX(b) * wb + positions.getX(c) * wc;
    target.y = positions.getY(a) * wa + positions.getY(b) * wb + positions.getY(c) * wc;
  }
}
