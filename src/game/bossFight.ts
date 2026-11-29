import * as THREE from 'three';
import type { AudioManager } from '../audio/audioManager';
import { chooseBossMove, TECHNIQUES, type BossMove } from '../data/bossMoves';
import { VEGGIES } from '../data/levels';
import { fighterCue } from '../data/audioManifest';
import { createShieldTexture } from '../art/spriteFactory';
import type { PaintedArena } from '../world/paintedArena';
import type { EnemyEntity } from './gameEngine';
import type { VfxSystem } from './vfxSystem';

interface Position { x: number; y: number; z: number }
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// One fight owns its aim, follow-up beats and thrown pod. All clocks use
// simulation time, so pause/hit-stop freeze the tells and hazards together.
export class BossFight {
  move: BossMove | null = null;
  private beatsLeft = 0;
  private duration = 0;
  private fromX = 0;
  private fromZ = 0;
  private steamTime = 0;
  private pod: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  private shield: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  private laneInk: THREE.CanvasTexture | null = null;
  private readonly ringInk: THREE.Texture;

  constructor(
    private readonly b: EnemyEntity,
    private readonly arena: PaintedArena,
    private readonly audio: AudioManager,
    private readonly vfx: VfxSystem,
    private readonly hit: (damage: number, knock: number) => void,
    private readonly summon: () => void,
  ) {
    this.ringInk = (b.telegraphMesh!.material as THREE.MeshBasicMaterial).map!;
  }

  private begin(state: EnemyEntity['state'], time: number): void {
    this.b.state = state;
    this.b.stateTimer = this.duration = time;
    this.fromX = this.b.x;
    this.fromZ = this.b.z;
  }

  interrupt(): void {
    this.beatsLeft = 0;
    this.b.telegraphMesh!.visible = false;
    if (this.pod) this.pod.visible = false;
    if (this.shield) this.shield.visible = false;
    this.b.bodyMesh.rotation.z = 0;
  }

  dispose(): void {
    this.interrupt();
    (this.b.telegraphMesh!.material as THREE.MeshBasicMaterial).map = this.ringInk;
    this.laneInk?.dispose();
    if (this.pod) {
      this.pod.removeFromParent();
      this.pod.geometry.dispose();
      this.pod.material.map?.dispose();
      this.pod.material.dispose();
      this.pod = null;
    }
    if (this.shield) {
      this.shield.removeFromParent();
      this.shield.geometry.dispose();
      this.shield.material.dispose(); // The pot-lid texture is shared with the hero.
      this.shield = null;
    }
  }

  private markLane(length: number, radius: number): void {
    if (!this.laneInk) {
      const canvas = document.createElement('canvas');
      canvas.width = 384;
      canvas.height = 96;
      this.laneInk = new THREE.CanvasTexture(canvas);
      this.laneInk.colorSpace = THREE.SRGBColorSpace;
    }
    // The union of all possible contact circles is a capsule, not an
    // elongated ellipse. Include the round ends in the warning as well.
    const width = length + 2 * radius + .2;
    const height = 2 * radius + .2;
    const canvas = this.laneInk.image as HTMLCanvasElement;
    const c = canvas.getContext('2d')!;
    c.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    c.clearRect(0, 0, width, height);
    c.beginPath();
    c.roundRect(.1, .1, length + 2 * radius, 2 * radius, radius);
    c.fillStyle = '#f1794960';
    c.fill();
    c.strokeStyle = '#733d36';
    c.lineWidth = .15;
    c.stroke();
    c.strokeStyle = '#fff2af';
    c.lineWidth = .07;
    c.stroke();
    this.laneInk.needsUpdate = true;
    const mark = this.b.telegraphMesh!;
    (mark.material as THREE.MeshBasicMaterial).map = this.laneInk;
    mark.scale.set(width, height, 1);
  }

  private holdPod(): void {
    if (!this.pod) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 96;
      const c = canvas.getContext('2d')!;
      c.lineWidth = 5;
      c.strokeStyle = '#392336';
      c.fillStyle = '#f6854c';
      c.beginPath(); c.ellipse(48, 55, 31, 29, -.3, 0, 2 * Math.PI); c.fill(); c.stroke();
      c.fillStyle = '#90c85e';
      c.beginPath(); c.moveTo(46,32); c.quadraticCurveTo(37,5,65,7); c.quadraticCurveTo(64,24,46,32); c.fill(); c.stroke();
      c.fillStyle = '#fff3b6';
      c.beginPath(); c.ellipse(36,47,5,9,.6,0,2*Math.PI); c.fill();
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      this.pod = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
      this.b.group.parent!.add(this.pod);
    }
    this.pod.visible = true;
    this.pod.scale.setScalar(1);
    this.pod.position.set(this.b.x + this.b.facing * .8, this.b.scale * 1.15, this.b.z + .1);
  }

  private warn(p: Position): void {
    const b = this.b, move = this.move!, spec = TECHNIQUES[move];
    b.targetX = p.x;
    b.targetZ = p.z;
    b.facing = p.x >= b.x ? 1 : -1;
    b.vx = b.vz = 0;
    b.hasDealtHit = false;
    this.steamTime = 0;
    const mark = b.telegraphMesh!;
    (mark.material as THREE.MeshBasicMaterial).map = this.ringInk;
    mark.visible = true;
    mark.rotation.set(-Math.PI / 2, 0, 0, 'YXZ');
    // The bright rim in the 256px ring sprite is at radius 104px.
    const diameter = spec.radius * 256 / 104;
    mark.scale.set(diameter, diameter, 1);
    mark.position.set(p.x, .08, p.z);
    if (spec.family === 'pound') {
      b.targetX = b.x; b.targetZ = b.z;
      mark.position.set(b.x, .08, b.z);
    } else if (spec.family === 'rush' || spec.family === 'sweep') {
      const dx = p.x - b.x, dz = p.z - b.z;
      const distance = Math.hypot(dx, dz);
      const ux = distance > .01 ? dx / distance : b.facing, uz = distance > .01 ? dz / distance : 0;
      const reach = spec.family === 'rush' ? Math.min(14, distance + 2.3) : Math.min(3.6, distance + .35);
      // Sample the actual belt, including curved rear edges. The boss stops
      // on the warned line instead of sliding sideways along a wall.
      let length = 0;
      for (let i = 1; i <= 32; i++) {
        const d = reach * i / 32, x = b.x + ux * d, z = b.z + uz * d;
        if (x < this.arena.bounds.minX || x > this.arena.bounds.maxX || z < this.arena.backZ(x) || z > this.arena.bounds.maxZ) break;
        length = d;
      }
      b.targetX = b.x + ux * length; b.targetZ = b.z + uz * length;
      mark.position.set((b.x + b.targetX) / 2, .08, (b.z + b.targetZ) / 2);
      mark.rotation.set(-Math.PI / 2, -Math.atan2(uz, ux), 0, 'YXZ');
      this.markLane(length, spec.radius);
    } else if (spec.family === 'lob') {
      this.holdPod();
    }
    if (move === 'counter') {
      if (!this.shield) {
        this.shield = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({
          map: createShieldTexture(), transparent: true, side: THREE.DoubleSide, alphaTest: .05,
        }));
        b.group.add(this.shield);
      }
      this.shield.position.set(.55 * b.scale, .9 * b.scale, .22);
      this.shield.visible = true;
    }
    this.audio.playSfx(fighterCue(b.kind, 'boss'), { gain: .68, pitchJitter: .045 });
    this.begin('windup', spec.tell);
  }

  private finishBeat(p: Position): void {
    const b = this.b;
    b.y = b.vy = b.vx = b.vz = 0;
    b.bodyMesh.rotation.z = 0;
    b.telegraphMesh!.visible = false;
    if (this.pod) this.pod.visible = false;
    if (--this.beatsLeft > 0) {
      this.warn(p);
    } else {
      this.begin('recover', Math.max(.65, TECHNIQUES[this.move!].recovery * (b.bossPhase === 2 ? .55 : .70)));
      this.vfx.spawnSteamPuff(b.x, 0, b.z, '#ffedbb');
    }
  }

  private impact(p: Position, x: number, z: number): void {
    const b = this.b, spec = TECHNIQUES[this.move!];
    const tint = VEGGIES[b.kind].primaryColor;
    this.audio.playSfx(fighterCue(b.kind, 'strike'), { gain: 1.1 });
    this.vfx.spawnShockwaveRing(x, z, tint, .35, spec.radius, .35);
    this.vfx.spawnHitBurst(x, .15, z, tint, 12);
    if (Math.hypot(p.x - x, p.z - z) <= spec.radius && p.y < 1.25) {
      this.hit(Math.round(b.damage * spec.power), Math.sign(p.x - x || b.facing) * 7.2);
    }
    this.finishBeat(p);
  }

  private release(p: Position): void {
    const b = this.b, spec = TECHNIQUES[this.move!];
    if (this.beatsLeft === spec.beats) this.audio.playSfx(`vocals/boss-${b.kind}-effort`);
    if (this.shield) this.shield.visible = false;
    const d = Math.hypot(b.targetX - b.x, b.targetZ - b.z);
    if (spec.family === 'pound') {
      this.impact(p, b.x, b.z);
    } else if (spec.family === 'jump') {
      this.begin('leap', this.move === 'doubleHop' ? .55 : .83);
    } else if (spec.family === 'lob') {
      this.begin('toss', 1.05); // arc, then a short bounce/fuse on the marked spot
    } else {
      b.telegraphMesh!.visible = false;
      const rush = spec.family === 'rush';
      this.audio.playSfx(fighterCue(b.kind, 'strike'), { gain: 1.05 });
      if (!rush) this.vfx.spawnSlash(b.x, .3, b.z, b.facing, VEGGIES[b.kind].accentColor, 2.5, false);
      this.begin(rush ? 'charge' : 'attack', Math.max(.18, d / (rush ? (this.move === 'bull' ? 18 : 13) : 10)));
    }
  }

  update(dt: number, p: Position, cameraX: number, halfWidth: number): void {
    const b = this.b;
    if (b.hp <= b.maxHp / 2 && b.bossPhase === 1) {
      b.bossPhase = 2;
      this.audio.playSfx(`vocals/boss-${b.kind}-call`);
      this.vfx.spawnShockwaveRing(b.x, b.z, '#ffbe0b', .5, 2.5, .4);
      if (b.kind === 'celery') this.summon();
    }
    if (b.state !== 'leap' && (b.y > 0 || b.vy !== 0)) {
      b.vy -= 28 * dt; b.y += b.vy * dt;
      if (b.y <= 0) {
        b.y = b.vy = 0;
        this.vfx.spawnHitBurst(b.x, 0, b.z, '#e7bf7b', 8);
      }
    }
    const dx = p.x - b.x, dz = p.z - b.z, distance = Math.hypot(dx, dz);
    b.stateTimer -= dt;
    if (b.state === 'stunned' || b.state === 'recover') {
      if (b.state === 'stunned') {
        b.x += b.vx * dt; b.z += b.vz * dt;
        b.vx *= Math.pow(.02, dt); b.vz *= Math.pow(.02, dt);
      }
      if (b.stateTimer <= 0 && b.y === 0) { b.state = 'chase'; b.attackTimer = .05; }
    } else if (b.state === 'chase') {
      b.facing = dx >= 0 ? 1 : -1;
      if (b.y > 0) return; // entrance or knock-up, never start a tell in mid-air
      b.attackTimer -= dt;
      const next = b.attackTimer <= 0 ? chooseBossMove(b.kind, this.move, distance, b.bossPhase === 2, Math.random()) : null;
      if (next) {
        this.move = next;
        this.beatsLeft = TECHNIQUES[next].beats;
        if (next === 'bull') {
          // Back into a visible corner of the current fight, then plant and snort.
          const margin = Math.max(1, Math.min(7.5, halfWidth - 1.6));
          const left = Math.max(this.arena.bounds.minX + .4, cameraX - margin);
          const right = Math.min(this.arena.bounds.maxX - .4, cameraX + margin);
          b.targetX = Math.abs(left - p.x) > Math.abs(right - p.x) ? left : right;
          b.targetZ = this.arena.backZ(b.targetX) + 1.4;
          this.begin('retreat', Math.max(.30, Math.hypot(b.targetX - b.x, b.targetZ - b.z) / 13));
        } else {
          this.warn(p);
        }
      } else if (distance > 1.8) {
        const stride = Math.min(distance, b.speed * (distance > 6 ? 1.85 : 1.25) * dt);
        b.x += dx / distance * stride; b.z += dz / distance * stride;
        b.walkPhase += dt * 9;
      }
    } else if (b.state === 'windup') {
      const spec = TECHNIQUES[this.move!];
      this.steamTime -= dt;
      if (spec.family === 'rush' && this.steamTime <= 0) {
        this.vfx.spawnSteamPuff(b.x, .4, b.z, '#ffe0a3'); this.steamTime = .25;
      }
      (b.telegraphMesh!.material as THREE.MeshBasicMaterial).opacity = .64 + .22 * Math.cos(b.stateTimer * 12);
      if (b.stateTimer <= 0) this.release(p);
    } else {
      const t = clamp(1 - b.stateTimer / this.duration, 0, 1);
      if (b.state === 'toss') {
        const flight = Math.min(1, t / .72);
        const handX = this.fromX + b.facing * .8;
        this.pod!.position.set(handX + (b.targetX - handX) * flight,
          (b.scale * 1.15 - .44) * (1 - flight) + Math.sin(Math.PI * flight) * 3.8 + .44,
          this.fromZ + .1 + (b.targetZ - this.fromZ - .1) * flight);
        this.pod!.rotation.z = flight * Math.PI * 2;
        this.pod!.scale.setScalar(1 + Math.max(0, t - .72) * 1.6);
        if (t === 1) this.impact(p, b.targetX, b.targetZ);
      } else {
        b.x = this.fromX + (b.targetX - this.fromX) * t;
        b.z = this.fromZ + (b.targetZ - this.fromZ) * t;
        if (b.state === 'retreat') {
          b.facing = dx >= 0 ? 1 : -1; b.walkPhase += dt * 16;
          if (t === 1) this.warn(p);
        } else if (b.state === 'leap') {
          b.y = 4 * t * (1 - t) * (this.move === 'doubleHop' ? 2.2 : 4.3);
          if (t === 1) this.impact(p, b.x, b.z);
        } else {
          const spec = TECHNIQUES[this.move!];
          if (this.move === 'roll') b.bodyMesh.rotation.z = -b.facing * t * Math.PI * 4;
          if (!b.hasDealtHit && Math.hypot(p.x - b.x, p.z - b.z) < spec.radius && p.y < 1.5) {
            b.hasDealtHit = true;
            this.hit(Math.round(b.damage * spec.power), b.facing * 7);
          }
          if (t === 1) this.finishBeat(p);
        }
      }
    }
    b.x = clamp(b.x, this.arena.bounds.minX, this.arena.bounds.maxX);
    b.z = clamp(b.z, this.arena.backZ(b.x), this.arena.bounds.maxZ);
  }
}
