import * as THREE from 'three';
import type { AudioManager } from '../audio/audioManager';
import { bossMoveInRange, chooseBossMove, REPERTOIRE, TECHNIQUES, type BossMove } from '../data/bossMoves';
import { VEGGIES } from '../data/levels';
import { bossSound } from '../data/audioManifest';
import { createGroundRingTexture, createShieldTexture } from '../art/spriteFactory';
import type { PaintedArena } from '../world/paintedArena';
import type { EnemyEntity } from './gameEngine';
import type { VfxSystem } from './vfxSystem';
import { mobInk } from './mobShots';
import { hitSegment } from './mobCombat';
import { ENEMY_GRIP } from '../art/equipmentArt';

interface Position { x: number; y: number; z: number }
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// One fight owns its aim, follow-up beats and thrown pod. All clocks use
// simulation time, so pause/hit-stop freeze the tells and hazards together.
export class BossFight<T extends Position> {
  move: BossMove | null = null;
  private beatsLeft = 0;
  private duration = 0;
  private fromX = 0;
  private fromZ = 0;
  private steamTime = 0;
  private pod: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  private readonly podStart = new THREE.Vector3();
  private readonly axeHand = new THREE.Vector3();
  private shield: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  private laneInk: THREE.CanvasTexture | null = null;
  private readonly ringInk: THREE.Texture;
  private readonly struck = new Set<T>();
  private raidTurn = 0;
  private phaseMovePending = false;

  get hasRaidShield() {
    return this.carrotRaid && this.b.bossPhase === 1 &&
      (this.b.state === 'chase' || this.b.state === 'windup' || this.b.state === 'toss');
  }

  get reservesThreat() {
    return this.b.state === 'chase' ? this.carrotRaid && this.b.attackTimer <= .18 :
      ['windup', 'leap', 'charge', 'attack', 'toss', 'retreat'].includes(this.b.state);
  }

  get guarding() {
    return this.b.state === 'windup' && !!this.move && (!!TECHNIQUES[this.move].shield || this.move === 'captainParry');
  }
  get axeOut() { return this.move === 'raidAxe' && this.pod?.visible === true; }
  get progress() { return this.duration > 0 ? 1 - this.b.stateTimer / this.duration : 0; }
  private get axePlantHeight() { return (this.pod?.geometry.parameters.height ?? 1.9) * .54; }

  private get raidShieldIsSeparate() {
    const material = this.b.bodyMesh.material;
    return this.carrotRaid && material instanceof THREE.MeshBasicMaterial && material.map?.userData.comicFighter;
  }

  private showShield() {
    const b = this.b;
    if (!this.shield) {
      this.shield = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({
        map: createShieldTexture(), transparent: true, side: THREE.DoubleSide, alphaTest: .05,
        color: this.raidShieldIsSeparate ? '#caa875' : '#ffffff',
      }));
      b.group.add(this.shield);
    }
    this.shield.position.set((this.raidShieldIsSeparate ? -.32 : .55) * b.scale, .9 * b.scale, .22);
    this.shield.visible = true;
  }

  constructor(
    private readonly b: EnemyEntity,
    private readonly arena: PaintedArena,
    private readonly audio: AudioManager,
    private readonly vfx: VfxSystem,
    private readonly hit: (damage: number, knock: number, victim: T) => void,
    private readonly summon: () => void,
    private readonly fighters: () => T[],
    private readonly carrotRaid = false,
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
    const b = this.b;
    if (!this.pod) {
      const size = this.carrotRaid ? 2.05 * b.scale * b.bodyMesh.scale.x * .92 : 1.3;
      const geometry = new THREE.PlaneGeometry(size, size);
      if (this.carrotRaid) geometry.translate(size * (.5 - ENEMY_GRIP.u), size * (ENEMY_GRIP.v - .5), 0);
      this.pod = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
        map: mobInk(b.kind), transparent: true, depthWrite: false, side: THREE.DoubleSide,
      }));
      b.group.parent!.add(this.pod);
    }
    this.pod.visible = !b.weapon || b.kind !== 'carrot' && b.kind !== 'pepper';
    this.pod.scale.setScalar(1);
    this.pod.rotation.z = 0;
    this.podStart.set(b.x + b.facing * .8, b.scale * 1.15, b.z + .1);
    this.pod.position.copy(this.podStart);
  }

  private axeGrip(): THREE.Vector3 {
    const b = this.b;
    if (!b.weapon) return this.axeHand.set(b.x + b.facing * .8, b.scale * 1.15, b.z + .1);
    b.weapon.mesh.getWorldPosition(this.axeHand);
    return b.group.parent!.worldToLocal(this.axeHand);
  }

  private warn(p: Position): void {
    const b = this.b, move = this.move!, spec = TECHNIQUES[move];
    b.targetX = p.x;
    b.targetZ = p.z;
    b.facing = p.x >= b.x ? 1 : -1;
    b.vx = b.vz = 0;
    this.struck.clear();
    this.steamTime = 0;
    const mark = b.telegraphMesh!;
    (mark.material as THREE.MeshBasicMaterial).map = spec.family === 'zone'
      ? createGroundRingTexture(move === 'vents' ? '#f27543' : '#e1a3cf') : this.ringInk;
    mark.visible = true;
    mark.rotation.set(-Math.PI / 2, 0, 0, 'YXZ');
    // The bright rim in the 256px ring sprite is at radius 104px.
    const diameter = spec.radius * 256 / 104;
    mark.scale.set(diameter, diameter, 1);
    if (spec.family === 'zone' || move === 'cinderCross') {
      const side = this.beatsLeft % 2 ? -1 : 1;
      const step = move === 'vents' ? 2.7 : 1.1;
      b.targetX = clamp(p.x + side * step, this.arena.bounds.minX, this.arena.bounds.maxX);
      b.targetZ = clamp(p.z - side * step * .55, this.arena.backZ(b.targetX), this.arena.bounds.maxZ);
    }
    mark.position.set(b.targetX, .08, b.targetZ);
    if (spec.family === 'pound') {
      b.targetX = b.x; b.targetZ = b.z;
      mark.position.set(b.x, .08, b.z);
    } else if (spec.family === 'rush' || spec.family === 'sweep') {
      const dx = p.x - b.x, dz = p.z - b.z;
      const distance = Math.hypot(dx, dz);
      const ux = distance > .01 ? dx / distance : b.facing, uz = distance > .01 ? dz / distance : 0;
      const reach = spec.family === 'rush' ? Math.min(spec.reach ?? 14, distance + (move === 'overroll' ? 4.3 : 2.3)) :
        spec.reach ?? Math.min(3.6, distance + .35);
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
    if (spec.shield) this.showShield();
    this.audio.playSfx(this.carrotRaid ? 'fighters/raid-ready' : bossSound(b.kind, 'tell'), { gain: .85, pitchJitter: .025 });
    this.begin('windup', spec.tell);
  }

  private finishBeat(p: Position): void {
    const b = this.b;
    b.y = b.vy = b.vx = b.vz = 0;
    b.bodyMesh.rotation.z = 0;
    b.telegraphMesh!.visible = false;
    const stuckAxe = this.move === 'raidAxe' && this.pod;
    if (stuckAxe) {
      stuckAxe.position.y = this.axePlantHeight;
      stuckAxe.rotation.z = Math.PI - .35;
    } else if (this.pod) this.pod.visible = false;
    if (--this.beatsLeft > 0) {
      this.warn(p);
    } else {
      this.begin('recover', TECHNIQUES[this.move!].recovery);
      this.vfx.spawnSteamPuff(b.x, 0, b.z, '#ffedbb');
    }
  }

  private impact(p: Position, x: number, z: number): void {
    const b = this.b, spec = TECHNIQUES[this.move!];
    const tint = VEGGIES[b.kind].primaryColor;
    this.audio.playSfx(this.move === 'raidAxe' ? 'fighters/raid-stick' : bossSound(b.kind, 'impact'), { gain: 1.1 });
    this.vfx.spawnShockwaveRing(x, z, tint, .35, spec.radius, .35);
    this.vfx.spawnHitBurst(x, .15, z, tint, 12);
    if (spec.family === 'zone') {
      for (let i = -1; i <= 1; i++) this.vfx.spawnSteamPuff(x + i * .68, .2, z, tint);
    }
    for (const victim of this.fighters()) {
      if (Math.hypot(victim.x - x, victim.z - z) <= spec.radius && victim.y < 1.25)
        this.hit(Math.round(b.damage * spec.power), Math.sign(victim.x - x || b.facing) * 7.2, victim);
    }
    this.finishBeat(p);
  }

  private release(p: Position): void {
    const b = this.b, spec = TECHNIQUES[this.move!];
    if (this.shield) this.shield.visible = false;
    const d = Math.hypot(b.targetX - b.x, b.targetZ - b.z);
    if (spec.family === 'pound' || spec.family === 'zone') {
      this.impact(p, b.targetX, b.targetZ);
    } else if (spec.family === 'jump') {
      this.begin('leap', this.move === 'bellflower' ? .62 : this.move === 'rigging' ? .96 : .83);
    } else if (spec.family === 'lob') {
      if (this.move === 'raidAxe') {
        this.podStart.copy(this.axeGrip());
        this.audio.playSfx('fighters/raid-throw', { gain: 1.05 });
      }
      this.pod!.position.copy(this.podStart);
      this.pod!.visible = true;
      this.begin('toss', this.move === 'raidAxe' ? .64 : this.move === 'volley' ? .50 : .68);
    } else {
      const rush = spec.family === 'rush';
      if (this.carrotRaid) b.telegraphMesh!.visible = false;
      else (b.telegraphMesh!.material as THREE.MeshBasicMaterial).opacity = .40;
      this.audio.playSfx(bossSound(b.kind, 'impact'), { gain: 1.05 });
      if (!rush || this.carrotRaid || b.kind === 'turnip') {
        this.vfx.spawnSlash(b.x, .3, b.z, b.facing, VEGGIES[b.kind].accentColor, 2.5, false);
      }
      this.begin(rush ? 'charge' : 'attack', Math.max(.18, d / (spec.pace ?? (rush ? 13 : 10))));
    }
  }

  update(dt: number, p: Position, cameraX: number, halfWidth: number, mayAttack = true): void {
    const b = this.b;
    if (b.hp <= b.maxHp / 2 && b.bossPhase === 1) {
      b.bossPhase = 2;
      this.vfx.spawnShockwaveRing(b.x, b.z, '#ffbe0b', .5, 2.5, .4);
      if (!this.carrotRaid) {
        this.phaseMovePending = this.move !== null;
        this.summon();
      }
      if (this.carrotRaid) {
        this.raidTurn = 0;
        this.summon();
      }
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
      if (b.state === 'recover' && this.axeOut && this.pod && b.stateTimer < .34) {
        const retrieve = clamp(1 - b.stateTimer / .34, 0, 1);
        this.pod.position.set(b.targetX, this.axePlantHeight, b.targetZ).lerp(this.axeGrip(), retrieve);
        this.pod.position.y += Math.sin(Math.PI * retrieve) * .8;
        this.pod.rotation.z = (Math.PI - .35) * (1 - retrieve);
      }
      if (b.stateTimer <= 0 && b.y === 0) {
        if (this.pod) this.pod.visible = false;
        b.state = 'chase';
        b.attackTimer = .05;
      }
    } else if (b.state === 'chase') {
      b.facing = dx >= 0 ? 1 : -1;
      if (b.y > 0) return; // entrance or knock-up, never start a tell in mid-air
      b.attackTimer -= dt;
      const raidMoves: readonly BossMove[] = b.bossPhase === 2 ? ['raidCleave', 'bull', 'raidAxe'] : ['raidAxe', 'jab', 'raidAxe'];
      const raidMove = raidMoves[this.raidTurn % raidMoves.length];
      const enraged = REPERTOIRE[b.kind].enraged;
      const next = !mayAttack || b.attackTimer > 0 ? null : this.carrotRaid
        ? distance <= (TECHNIQUES[raidMove].family === 'sweep' ? 4.0 : 11) ? raidMove : null
        : this.phaseMovePending ? bossMoveInRange(enraged, distance) ? enraged : null
          : chooseBossMove(b.kind, this.move, distance, b.bossPhase === 2, Math.random());
      if (next) {
        if (this.carrotRaid) this.raidTurn++;
        this.phaseMovePending = false;
        this.move = next;
        this.beatsLeft = TECHNIQUES[next].beats;
        if (next === 'bull' || next === 'gateCrash' || next === 'starting') {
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
        const stride = Math.min(distance, b.speed * (distance > 6 ? 1.85 : 1.25) * (this.carrotRaid && b.bossPhase === 2 ? 1.26 : 1) * dt);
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
        const flight = Math.min(1, t);
        const arrow = this.move === 'volley';
        const axe = this.move === 'raidAxe';
        const landingY = axe ? this.axePlantHeight : .44;
        const start = this.podStart;
        this.pod!.position.set(start.x + (b.targetX - start.x) * flight,
          (start.y - landingY) * (1 - flight) + Math.sin(Math.PI * flight) * (arrow ? 1.2 : 3.8) + landingY,
          start.z + (b.targetZ - start.z) * flight);
        this.pod!.rotation.z = arrow ? (b.facing === 1 ? -.18 : Math.PI + .18) :
          flight * (axe ? Math.PI * 3 - .35 : Math.PI * 2);
        if (t === 1) this.impact(p, b.targetX, b.targetZ);
      } else {
        const spec = TECHNIQUES[this.move!];
        const previous = { x: b.x, z: b.z };
        const progress = b.state === 'charge' && spec.skid ? 1 - (1 - t) ** 2 : t;
        b.x = this.fromX + (b.targetX - this.fromX) * progress;
        b.z = this.fromZ + (b.targetZ - this.fromZ) * progress;
        if (b.state === 'retreat') {
          b.facing = dx >= 0 ? 1 : -1; b.walkPhase += dt * 16;
          if (t === 1) this.warn(p);
        } else if (b.state === 'leap') {
          b.y = 4 * t * (1 - t) * (spec.height ?? 4.3);
          if (t === 1) this.impact(p, b.x, b.z);
        } else {
          if (spec.spin) b.bodyMesh.rotation.z = -b.facing * t * Math.PI * 2 * spec.spin;
          if (this.move === 'smokeDash' || this.move === 'waveRun' || spec.skid) {
            this.steamTime -= dt;
            if (this.steamTime <= 0) {
              this.vfx.spawnSteamPuff(b.x, .2, b.z, this.move === 'waveRun' ? '#8ddbee' : '#ded0c1');
              this.steamTime = .1;
            }
          }
          for (const victim of this.fighters()) {
            if (this.struck.has(victim) || !hitSegment(victim, previous, b, spec.radius) || victim.y >= 1.5) continue;
            this.struck.add(victim);
            this.hit(Math.round(b.damage * spec.power), b.facing * 7, victim);
          }
          if (t === 1) this.finishBeat(p);
        }
      }
    }
    b.x = clamp(b.x, this.arena.bounds.minX, this.arena.bounds.maxX);
    b.z = clamp(b.z, this.arena.backZ(b.x), this.arena.bounds.maxZ);
    if (this.raidShieldIsSeparate) {
      if (this.hasRaidShield) this.showShield();
      else if (this.shield) this.shield.visible = false;
    }
  }
}
