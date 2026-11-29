import * as THREE from 'three';
import { hitSegment, type Aim, type Spot } from './mobCombat';
import type { PaintedArena } from '../world/paintedArena';

type ShotKind = 'pepper' | 'celery';
const ink = new Map<ShotKind | 'lane', THREE.CanvasTexture>();
export function mobInk(kind: ShotKind | 'lane'): THREE.CanvasTexture {
  const cached = ink.get(kind);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 192; canvas.height = kind === 'pepper' ? 192 : 64;
  const c = canvas.getContext('2d')!;
  c.lineJoin = 'round';
  const paint = (path: string, fill: string, stroke = '#492f39', width = 5) => {
    const outline = new Path2D(path);
    c.fillStyle = fill; c.fill(outline); c.strokeStyle = stroke; c.lineWidth = width; c.stroke(outline);
  };
  if (kind === 'celery') {
    paint('M13 30L26 12 52 15 43 25 142 25 146 12 183 32 146 52 142 39 43 39 50 51 24 50Z', '#fff3b9');
    paint('M48 28H148V36H48Z', '#a46b39', '#694434', 2);
    paint('M4 11L36 14 55 29 19 27ZM4 54L36 51 55 35 19 37Z', '#ce6745');
  } else if (kind === 'pepper') {
    paint('M98 7Q96 51 117 67L174 29Q146 75 143 93L183 125Q140 121 119 120L108 183Q89 143 75 127L15 159Q48 117 51 96L9 66Q50 71 74 67Z', '#a5cbd8');
    c.beginPath(); c.arc(96, 96, 15, 0, Math.PI * 2); c.fillStyle = '#493750'; c.fill();
  } else {
    // A disturbed strip of dust along the committed line. The fighter's
    // stance gives it a direction; neither end needs an arrowhead.
    c.save();
    c.translate(96, 32);
    c.scale(96, 27);
    const dust = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    dust.addColorStop(0, '#db9868cc');
    dust.addColorStop(.65, '#d89b708c');
    dust.addColorStop(1, '#b9846100');
    c.fillStyle = dust;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
    c.lineCap = 'round';
    c.strokeStyle = '#71513b99';
    c.lineWidth = 3;
    c.stroke(new Path2D('M13 35Q37 29 69 31M83 32Q113 35 139 32'));
    c.strokeStyle = '#ffdfaa';
    c.lineWidth = 2;
    c.stroke(new Path2D('M18 32Q39 28 60 29M67 30L82 30M128 34Q147 32 162 32'));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  ink.set(kind, tex);
  return tex;
}

interface Shot { mesh: THREE.Mesh; kind: ShotKind; ux: number; uz: number; remaining: number; damage: number }
export class MobShots {
  private live: Shot[] = [];
  fire(kind: ShotKind, aim: Aim, damage: number, parent: THREE.Group): void {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(kind === 'celery' ? 1.28 : .62, kind === 'celery' ? .42 : .62),
      new THREE.MeshBasicMaterial({ map: mobInk(kind), transparent: true, alphaTest: .08, side: THREE.DoubleSide }));
    mesh.position.set(aim.from.x + aim.ux * .55, .9, aim.from.z + aim.uz * .55);
    mesh.rotation.z = Math.atan2(-aim.uz * .38, aim.ux);
    parent.add(mesh);
    this.live.push({ mesh, kind, ux: aim.ux, uz: aim.uz, remaining: kind === 'celery' ? 11 : 8, damage });
  }

  update(dt: number, p: Spot & {y: number}, arena: PaintedArena, hit: (damage: number, knock: number) => void): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const s = this.live[i], at = s.mesh.position;
      const from = { x: at.x, z: at.z };
      const step = Math.min(s.remaining, dt * (s.kind === 'celery' ? 9 : 10.5));
      at.x += s.ux * step; at.z += s.uz * step; s.remaining -= step;
      if (s.kind === 'pepper') s.mesh.rotation.z += dt * 17;
      const contact = p.y < 1.36 && hitSegment(p, from, at, .53);
      if (contact || s.remaining <= 0 || at.x < arena.bounds.minX || at.x > arena.bounds.maxX ||
          at.z < arena.backZ(at.x) || at.z > arena.bounds.maxZ) {
        this.remove(i);
        if (contact) {
          hit(s.damage, Math.sign(s.ux) * 5);
          if (this.live.length === 0) return; // A knockout clears the other shots.
        }
      }
    }
  }

  clear(): void { while (this.live.length) this.remove(this.live.length - 1); }
  private remove(i: number): void {
    const { mesh } = this.live.splice(i, 1)[0];
    mesh.removeFromParent();
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  }
}
