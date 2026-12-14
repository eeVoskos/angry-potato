import * as THREE from 'three';
import { TRAIL } from '../data/trail';
import type { StageFloor } from './stageFloor';

type Boundary = 'finish' | 'start' | 'arena';
type Art = 'hamper' | 'pennant' | 'post' | 'rail';
const ink = '#443139';

function paintBarrier(part: Art, accent: string): THREE.MeshBasicMaterial {
  const canvas = document.createElement('canvas');
  const strip = part === 'rail';
  canvas.width = strip ? 48 : part === 'post' ? 80 : 192;
  canvas.height = strip ? 768 : 160;
  const c = canvas.getContext('2d')!;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  function shape(path: string, fill: string, stroke = 0) {
    const p = new Path2D(path);
    c.fillStyle = fill; c.fill(p);
    if (stroke) { c.strokeStyle = ink; c.lineWidth = stroke; c.stroke(p); }
  }
  function stroke(path: Path2D, color: string, width: number) {
    c.lineWidth = width; c.strokeStyle = color; c.stroke(path);
  }
  if (part === 'rail') {
    c.fillStyle = ink; c.fillRect(2, 0, 44, 768);
    c.fillStyle = '#a6714e'; c.fillRect(6, 0, 36, 768);
    for (let y = -48; y < 800; y += 64) {
      c.fillStyle = '#59413b'; c.fillRect(6, y, 36, 4);
      c.fillStyle = '#e7b67d'; c.fillRect(9, y + 6, 4, 42);
    }
  } else if (part === 'post') {
    shape('M9 146L16 131 18 34 12 24 17 11 53 6 66 18 63 30 57 35 59 132 70 143 66 153 17 156Z', '#946446', 6);
    shape('M22 36L32 36 31 130 20 134Z', '#d29c65');
    shape('M14 21L58 15 65 20 61 30 18 35Z', '#e8c688', 4);
    shape('M14 140L60 133 67 143 19 150Z', '#63443a', 3);
  } else if (part === 'hamper') {
    stroke(new Path2D('M52 80Q46 14 92 21Q129 18 132 69'), ink, 15);
    stroke(new Path2D('M52 80Q46 14 92 21Q129 18 132 69'), '#dca966', 8);
    shape('M25 76L164 63 152 141Q100 156 37 143Z', '#bd864d', 6);
    c.save(); c.clip(new Path2D('M28 80L161 68 149 140Q98 151 39 142Z'));
    for (let x = 21; x < 180; x += 20) stroke(new Path2D(`M${x} 75l15 76`), '#eac084', 7);
    for (let y = 88; y < 150; y += 15) stroke(new Path2D(`M28 ${y}l140 -12`), '#8c603f', 5);
    c.restore();
    shape('M19 73L163 59 170 71 24 89Z', '#ecc189', 5);
    shape('M94 67L140 62 151 100 140 97 136 105 129 99 123 107 117 102 108 110Z', '#ffedc9', 4);
    stroke(new Path2D('M106 67l14 36M120 64l14 35M102 81l40 -6M107 94l39 -7'), accent, 5);
  } else if (part === 'pennant') {
    shape('M18 151L20 17 28 16 29 151Z', '#d5a16a', 4);
    const cloth = new Path2D('M26 23Q55 7 86 22T176 22L151 48 178 69Q130 88 87 68Q55 56 27 78Z');
    c.fillStyle = '#ffe9ba'; c.fill(cloth);
    c.save(); c.clip(cloth);
    for (let col = 0; col < 10; col++) {
      const x = 24 + col * 17, wave = Math.round(7 * Math.sin(col * .8));
      for (let row = -1; row < 6; row++) {
        if ((row + col) % 2 === 0) { c.fillStyle = '#413747'; c.fillRect(x, 16 + row * 15 - wave, 17, 15); }
      }
    }
    stroke(cloth, accent, 12);
    c.restore(); stroke(cloth, ink, 4);
    shape('M17 17Q12 7 23 4Q35 5 31 16L24 22Z', '#ffc75f', 4);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map, alphaTest: .3, side: THREE.DoubleSide });
}

type Panel = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
interface Barrier {
  x: number;
  kind: Boundary;
  prop: Panel | null;
  posts: Panel[];
  span: Panel;
}

// The camera looks along Z. A conventional vertical fence at fixed X would be
// edge-on, so give the rails a visible top and paint the props facing the player.
export class TrailBarriers {
  private readonly quad = new THREE.PlaneGeometry(1, 1);
  private readonly materials = new Map<Art, THREE.MeshBasicMaterial>();
  private readonly barriers: Barrier[] = [];

  constructor(private readonly group: THREE.Group, left: number, right: number,
    traveling: boolean, private readonly accent: string) {
    this.build(left, traveling ? 'start' : 'arena');
    this.build(right, traveling ? 'finish' : 'arena');
  }

  private material(art: Art): THREE.MeshBasicMaterial {
    let material = this.materials.get(art);
    if (!material) {
      material = paintBarrier(art, this.accent);
      this.materials.set(art, material);
    }
    return material;
  }

  private panel(art: Art, w: number, h: number): Panel {
    const mesh = new THREE.Mesh(this.quad, this.material(art));
    mesh.scale.set(w, h, 1);
    this.group.add(mesh);
    return mesh;
  }

  private build(x: number, kind: Boundary): void {
    let prop: Panel | null = null;
    if (kind === 'start') prop = this.panel('hamper', 2.2, 1.8);
    if (kind === 'finish') prop = this.panel('pennant', 2.25, 1.9);
    const posts = [this.panel('post', .59, kind === 'finish' ? 2.3 : 1.25)];
    posts.push(this.panel('post', .47, 1.12), this.panel('post', .47, 1.12));
    posts.push(this.panel('post', .53, 1.16));
    const span = this.panel('rail', .53, 1);
    span.rotation.x = -Math.PI / 2;
    this.barriers.push({ x, kind, prop, posts, span });
  }

  layout(floor: Pick<StageFloor, 'backZ'>, front: number): void {
    for (const b of this.barriers) {
      const back = floor.backZ(b.x) - .45;
      b.posts.forEach((post, i) => {
        const z = back + (front + .45 - back) * i / (b.posts.length - 1);
        post.position.set(b.x, post.scale.y / 2, z);
      });
      if (b.kind === 'start') b.prop!.position.set(b.x - .55, .82, back + .3);
      if (b.kind === 'finish') b.prop!.position.set(b.x + .84, 2.3, back + .06);
      const length = front + .45 - back;
      b.span.position.set(b.x, .85, back + length / 2);
      b.span.scale.y = length;
    }
  }

  entryHop(x: number, direction: number): number {
    const takeoff = 1.4;
    for (const b of this.barriers) {
      const across = (x - b.x) * direction;
      if (across <= -takeoff || across >= TRAIL.edgeInset) continue;
      const t = (across + takeoff) / (takeoff + TRAIL.edgeInset);
      return 1.35 * 4 * t * (1 - t);
    }
    return 0;
  }

  dispose(): void {
    this.quad.dispose();
    for (const mat of this.materials.values()) { mat.map!.dispose(); mat.dispose(); }
  }
}
