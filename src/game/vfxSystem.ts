import * as THREE from 'three';
import {
  createComicPopTexture,
  createGroundRingTexture,
  createScrapTexture,
  createSlashArcTexture,
} from '../art/spriteFactory';
import { t } from '../i18n/index';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rotSpeed: number;
  gravity: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface SlashEffect {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  spinSpeed: number;
  startScale: number;
  endScale: number;
}

interface PopEffect {
  mesh: THREE.Mesh;
  vy: number;
  life: number;
  maxLife: number;
}

interface RingEffect {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  depthScale: number;
}

export class VfxSystem {
  private group = new THREE.Group();
  private particles: Particle[] = [];
  private slashes: SlashEffect[] = [];
  private pops: PopEffect[] = [];
  private rings: RingEffect[] = [];

  private confettiGeo = new THREE.PlaneGeometry(0.24, 0.16);
  private puffGeo = new THREE.CircleGeometry(0.18, 12);
  private fryGeo = new THREE.PlaneGeometry(0.12, 0.45);
  private planeGeo = new THREE.PlaneGeometry(1, 1);
  private readonly groundOrder: number;

  constructor(scene: THREE.Scene, groundOrder = 0) {
    this.groundOrder = groundOrder;
    scene.add(this.group);
  }

  spawnSlash(
    x: number,
    y: number,
    z: number,
    facing: 1 | -1,
    color: string,
    scale = 2.4,
    fullCircle = false,
    parent = this.group
  ): void {
    const tex = createSlashArcTexture(color, fullCircle);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.planeGeo, mat);
    mesh.position.set(x + (fullCircle ? 0 : facing * 0.95), y + 0.95, z + 0.15);
    if (fullCircle) {
      mesh.rotation.x = -Math.PI * 0.42;
    } else {
      mesh.scale.x = facing * scale;
      mesh.scale.y = scale;
      mesh.rotation.z = facing === 1 ? -0.15 : 0.15;
    }
    parent.add(mesh);
    this.slashes.push({
      mesh,
      life: 0,
      maxLife: fullCircle ? 0.34 : 0.18,
      spinSpeed: fullCircle ? 14 : facing * -4.5,
      startScale: fullCircle ? scale * 0.65 : scale * 0.85,
      endScale: fullCircle ? scale * 1.45 : scale * 1.18,
    });
  }

  spawnComicPop(x: number, y: number, z: number, label: string, color: string, scale = 1.65): void {
    const tex = createComicPopTexture(t(label), color);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.planeGeo, mat);
    mesh.position.set(
      x + (Math.random() - 0.5) * 0.6,
      y + 1.55 + Math.random() * 0.4,
      z + 0.45
    );
    mesh.scale.set(scale, scale, 1);
    this.group.add(mesh);
    this.pops.push({
      mesh,
      vy: 1.9,
      life: 0,
      maxLife: 0.52,
    });
  }

  spawnShockwaveRing(
    x: number,
    z: number,
    color: string,
    startRadius: number,
    endRadius: number,
    duration = 0.45,
    depthScale = 1
  ): void {
    const tex = createGroundRingTexture(color);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.planeGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = this.groundOrder;
    mesh.position.set(x, 0.08, z);
    mesh.scale.set(startRadius * 2, startRadius * 2 * depthScale, 1);
    this.group.add(mesh);
    this.rings.push({
      mesh,
      life: 0,
      maxLife: duration,
      startScale: startRadius * 2,
      endScale: endRadius * 2,
      depthScale,
    });
  }

  spawnHitBurst(x: number, y: number, z: number, colorHex: string, count = 9): void {
    const baseColor = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xfffdf7 : baseColor,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.planeGeo, mat);
      mesh.position.set(x, y + 0.9, z);
      const angle = Math.random() * Math.PI * 2;
      const spd = 2.6 + Math.random() * 4.2;
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 3.5 + Math.random() * 4.0,
        vz: Math.sin(angle) * spd * 0.65,
        rotSpeed: (Math.random() - 0.5) * 14,
        gravity: 15,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.25,
        startScale: 0.28 + Math.random() * 0.24,
        endScale: 0.04,
      });
    }
  }

  spawnSteamPuff(x: number, y: number, z: number, color = '#ff595e'): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.8,
    });
    const mesh = new THREE.Mesh(this.puffGeo, mat);
    mesh.position.set(x + (Math.random() - 0.5) * 0.65, y + 1.85, z);
    this.group.add(mesh);
    this.particles.push({
      mesh,
      vx: (Math.random() - 0.5) * 0.8,
      vy: 2.2 + Math.random() * 1.4,
      vz: (Math.random() - 0.5) * 0.5,
      rotSpeed: 2,
      gravity: -0.6,
      life: 0,
      maxLife: 0.55,
      startScale: 0.45,
      endScale: 1.35,
    });
  }

  spawnPotatoExplosion(x: number, y: number, z: number, footprint?: { radiusX: number; radiusZ: number }): void {
    // Triple fiery shockwave rings
    // The painted rim is at 104px on a 128px-radius sheet.
    const size = footprint ? footprint.radiusX * 128 / (104 * 8.6) : 1;
    const depth = footprint ? footprint.radiusZ / footprint.radiusX : 1;
    this.spawnShockwaveRing(x, z, '#ffbe0b', 0.8, 8.6 * size, 0.58, depth);
    this.spawnShockwaveRing(x, z, '#ff3b30', 0.5, 7.6 * size, 0.48, depth);
    this.spawnShockwaveRing(x, z, '#fff3b0', 0.3, 5.2 * size, 0.35, depth);

    this.spawnComicPop(x, y + 1.0, z + 0.3, 'POTATO BOOM!', '#ff3b30', 3.4);

    // Expanding glowing fireball dome!
    const domeMat = new THREE.MeshBasicMaterial({
      color: 0xff9f1c,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const dome = new THREE.Mesh(this.puffGeo, domeMat);
    dome.position.set(x, y + 0.8, z);
    this.group.add(dome);
    this.particles.push({
      mesh: dome,
      vx: 0,
      vy: 0,
      vz: 0,
      rotSpeed: 4,
      gravity: 0,
      life: 0,
      maxLife: 0.38,
      startScale: 2.2,
      endScale: 34,
    });

    // Massive burst of flat comic fireballs, mashed potato globs & golden french fries!
    const palette = [0xff3b30, 0xff9f1c, 0xffbe0b, 0xfff3b0, 0xd4a373];
    for (let i = 0; i < 48; i++) {
      const col = palette[i % palette.length];
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        side: THREE.DoubleSide,
      });
      const geo = i % 3 === 0 ? this.fryGeo : this.planeGeo;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y + 1.1, z);
      const angle = (i / 48) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 4.5 + Math.random() * 9.5;
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 5.5 + Math.random() * 8.5,
        vz: Math.sin(angle) * spd * 0.75,
        rotSpeed: (Math.random() - 0.5) * 18,
        gravity: 16,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.55,
        startScale: i % 3 === 0 ? 1.1 + Math.random() * 0.7 : 0.42 + Math.random() * 0.36,
        endScale: 0.06,
      });
    }
  }

  spawnConfettiBurst(x: number, y: number, z: number, count = 42): void {
    const colors = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x6a4c93, 0xff924c];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.confettiGeo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 3, y + 2 + Math.random() * 2, z);
      const angle = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 5;
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 4 + Math.random() * 6,
        vz: Math.sin(angle) * spd * 0.6,
        rotSpeed: (Math.random() - 0.5) * 16,
        gravity: 6.5,
        life: 0,
        maxLife: 1.6 + Math.random() * 1.1,
        startScale: 0.9,
        endScale: 0.4,
      });
    }
  }

  spawnPaperBurst(x: number, y: number, z: number, color: string, leafColor?: string): void {
    const count = leafColor ? 20 : 5;
    for (let i = 0; i < count; i++) {
      const leaf = leafColor !== undefined && i % 3 !== 0;
      const mat = new THREE.MeshBasicMaterial({
        map: createScrapTexture(leaf ? 'leaf' : 'star'),
        color: leaf ? leafColor : color,
        transparent: true,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.planeGeo, mat);
      const angle = (i + Math.random() * .55) * Math.PI * 2 / count;
      const spread = leafColor ? 1 : .42;
      mesh.position.set(x + Math.cos(angle) * .45, y, z + .2);
      mesh.rotation.z = angle;
      const size = leafColor ? .48 + Math.random() * .4 : .32;
      mesh.scale.setScalar(size);
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * 4.8 * spread,
        vy: (3.4 + Math.random() * 3.3) * spread,
        vz: Math.sin(angle) * 1.8 * spread,
        rotSpeed: Math.cos(angle) * 7,
        gravity: 11 * spread,
        life: 0,
        maxLife: leafColor ? 1 + Math.random() * .35 : .7,
        startScale: size, endScale: size * .45,
      });
    }
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.mesh.position.y < 0.12 && p.gravity > 0) {
        p.mesh.position.y = 0.12;
        p.vy = -p.vy * 0.35;
        p.vx *= 0.72;
        p.vz *= 0.72;
      }
      p.mesh.rotation.z += p.rotSpeed * dt;
      const sc = p.startScale + (p.endScale - p.startScale) * t;
      p.mesh.scale.setScalar(sc);
      const mat = p.mesh.material as THREE.Material & { opacity?: number };
      if ('transparent' in mat && mat.transparent && typeof mat.opacity === 'number') {
        mat.opacity = 1 - t;
      }
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.mesh.removeFromParent();
        (s.mesh.material as THREE.Material).dispose();
        this.slashes.splice(i, 1);
        continue;
      }
      const t = s.life / s.maxLife;
      const sc = s.startScale + (s.endScale - s.startScale) * t;
      const signX = s.mesh.scale.x < 0 ? -1 : 1;
      s.mesh.scale.set(signX * sc, sc, 1);
      s.mesh.rotation.z += s.spinSpeed * dt;
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.92;
    }

    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.pops.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      p.mesh.position.y += p.vy * (1 - t * 0.6) * dt;
      const bounce = t < 0.2 ? 0.6 + (t / 0.2) * 0.55 : 1.15 - (t - 0.2) * 0.25;
      p.mesh.scale.set(bounce * 1.5, bounce * 1.5, 1);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.group.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      const sc = r.startScale + (r.endScale - r.startScale) * eased;
      r.mesh.scale.set(sc, sc * r.depthScale, 1);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.92;
    }
  }

  clear(): void {
    for (const p of this.particles) {
      this.group.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    for (const s of this.slashes) {
      s.mesh.removeFromParent();
      (s.mesh.material as THREE.Material).dispose();
    }
    for (const p of this.pops) {
      this.group.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    for (const r of this.rings) {
      this.group.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
    this.slashes = [];
    this.pops = [];
    this.rings = [];
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
    this.confettiGeo.dispose();
    this.puffGeo.dispose();
    this.fryGeo.dispose();
    this.planeGeo.dispose();
  }
}
