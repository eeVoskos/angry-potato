import * as THREE from 'three';
import { hitSegment, type Aim, type Spot } from './mobCombat';
import type { PaintedArena } from '../world/paintedArena';
import { VEGGIE_SHOTS } from '../data/veggieRoles';
import { createGroundRingTexture } from '../art/spriteFactory';
import { enemyWeaponInk } from '../art/enemyWeapon';
import type { VeggieKind } from '../types';

type ShotKind = VeggieKind;
export const shotReach = (kind: ShotKind, aim: Aim) => VEGGIE_SHOTS[kind].motion === 'lob'
  ? Math.max(1, Math.min(aim.distance, VEGGIE_SHOTS[kind].range)) : VEGGIE_SHOTS[kind].range;
const ink = new Map<ShotKind | 'lane', THREE.CanvasTexture>();
export function mobInk(kind: ShotKind | 'lane'): THREE.CanvasTexture {
  if (kind === 'carrot') return enemyWeaponInk('hatchet');
  if (kind === 'pepper') return enemyWeaponInk('star');
  const cached = ink.get(kind);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 192; canvas.height = kind === 'celery' || kind === 'lane' ? 64 : 192;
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
  } else if (kind !== 'lane') {
    const color = VEGGIE_SHOTS[kind].color;
    const props = {
      parsnip: 'M37 107Q30 70 56 46Q92 19 121 42Q157 49 151 100Q138 152 88 156Q51 153 37 107Z',
      onion: 'M22 130Q48 119 43 78Q39 38 86 27Q66 70 113 77Q148 77 170 40Q167 105 127 139Q71 177 22 130Z',
      sprout: 'M98 17Q126 72 150 101Q165 163 98 173Q30 173 39 113Q40 85 98 17Z',
      broccoli: 'M53 42Q100 28 139 44L157 129Q108 164 44 144L33 65Z',
      radish: 'M98 20C140 20 174 54 174 96C174 139 140 173 98 173C55 173 21 139 21 96C21 54 55 20 98 20Z',
      turnip: 'M16 119Q37 82 70 98Q48 55 89 47Q119 42 113 73Q170 43 180 88Q189 125 139 138Q100 151 16 119Z',
      eggplant: 'M19 91L133 81L142 56L178 86L142 117L132 99L20 113ZM72 87L84 45L110 79Z',
    } as const;
    paint(props[kind], color);
    paint('M51 97Q55 62 87 55Q75 60 69 93Z', '#fff2c9', '#fff2c9', 2);
    if (kind === 'broccoli') paint('M49 57Q97 47 140 57M57 134Q106 142 146 126', color, '#7d474b', 7);
    if (kind === 'radish') paint('M30 110Q93 72 157 48L166 66Q102 75 44 128Z', '#f5d4a0', '#873f50', 3);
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

interface Shot {
  mesh: THREE.Mesh;
  mark?: THREE.Mesh;
  kind: ShotKind;
  ux: number;
  uz: number;
  length: number;
  remaining: number;
  damage: number;
}
export class MobShots {
  private live: Shot[] = [];
  fire(kind: ShotKind, aim: Aim, damage: number, parent: THREE.Group): void {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(kind === 'celery' ? 1.28 : .62, kind === 'celery' ? .42 : .62),
      new THREE.MeshBasicMaterial({ map: mobInk(kind), transparent: true, alphaTest: .08, side: THREE.DoubleSide }));
    mesh.position.set(aim.from.x + aim.ux * .55, .9, aim.from.z + aim.uz * .55);
    mesh.rotation.z = Math.atan2(-aim.uz * .38, aim.ux);
    parent.add(mesh);
    const profile = VEGGIE_SHOTS[kind];
    const length = profile.motion === 'lob' ? shotReach(kind, aim) - .55 : shotReach(kind, aim);
    const shot: Shot = { mesh, kind, ux: aim.ux, uz: aim.uz, length, remaining: length, damage };
    if (profile.motion === 'lob') {
      const diameter = profile.radius * 256 / 104;
      shot.mark = new THREE.Mesh(new THREE.PlaneGeometry(diameter, diameter), new THREE.MeshBasicMaterial({
        map: createGroundRingTexture(profile.color), transparent: true, opacity: .75, depthWrite: false,
      }));
      shot.mark.rotation.x = -Math.PI / 2;
      shot.mark.position.set(mesh.position.x + aim.ux * length, .08, mesh.position.z + aim.uz * length);
      parent.add(shot.mark);
    }
    this.live.push(shot);
  }

  update<T extends Spot & {y: number; hp: number}>(dt: number, players: T[], arena: PaintedArena,
    hit: (damage: number, knock: number, victim: T) => void): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const s = this.live[i], at = s.mesh.position;
      const profile = VEGGIE_SHOTS[s.kind];
      const from = { x: at.x, z: at.z };
      const speed = profile.motion === 'lob' ? 8.3 : profile.motion === 'roll' ? 8 :
        s.kind === 'celery' ? 9 : 10.5;
      const step = Math.min(s.remaining, dt * speed);
      at.x += s.ux * step; at.z += s.uz * step; s.remaining -= step;
      if (profile.motion === 'lob') at.y = .28 + 2.6 * Math.sin(Math.PI * s.remaining / s.length);
      if (profile.motion === 'roll') at.y = .28;
      if (s.kind !== 'celery' && s.kind !== 'eggplant') s.mesh.rotation.z += dt * 17;
      const contact = profile.motion === 'lob' ? [] : players.filter(p => p.hp > 0 &&
        p.y < (profile.motion === 'roll' ? .74 : 1.36) && hitSegment(p, from, at, profile.radius)).slice(0, 1);
      if (profile.motion === 'lob' && s.remaining <= 0) {
        contact.push(...players.filter(p => p.hp > 0 && p.y < 1.2 && Math.hypot(p.x - at.x, p.z - at.z) <= profile.radius));
      }
      if (contact.length || s.remaining <= 0 || at.x < arena.bounds.minX || at.x > arena.bounds.maxX ||
          at.z < arena.backZ(at.x) || at.z > arena.bounds.maxZ) {
        this.remove(i);
        for (const victim of contact) {
          hit(s.damage, Math.sign(s.ux) * 5, victim);
        }
        if (this.live.length === 0) return; // A knockout clears the other shots.
      }
    }
  }

  clear(): void { while (this.live.length) this.remove(this.live.length - 1); }
  private remove(i: number): void {
    const { mesh, mark } = this.live.splice(i, 1)[0];
    for (const part of mark ? [mesh, mark] : [mesh]) {
      part.removeFromParent();
      part.geometry.dispose();
      (part.material as THREE.Material).dispose();
    }
  }
}
