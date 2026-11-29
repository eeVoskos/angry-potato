import type * as THREE from 'three';
import type { PaperPuppet } from '../art/paperPuppet';
import type { PotatoMood } from '../art/spriteFactory';
import type { AudioManager } from '../audio/audioManager';
import type { PaintedArena } from '../world/paintedArena';
import type { VfxSystem } from './vfxSystem';
import type { SfxId } from '../data/audioManifest';

interface Performer {
  x: number;
  y: number;
  z: number;
  facing: number;
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
}

type Role =
  | { kind: 'hero'; weapon: THREE.Mesh; setMood: (mood: PotatoMood) => void }
  | { kind: 'boss'; rolls: boolean; color: string; accent: string; outSound: SfxId };

const progress = (time: number, start: number, end: number) =>
  Math.max(0, Math.min(1, (time - start) / (end - start)));
const ease = (t: number) => t * t * (3 - 2 * t);
const arc = (t: number) => 4 * t * (1 - t);

// All poses and cues use scene time. A slow frame can cross a cue without
// missing it, and changing levels cannot leave a delayed thump playing.
export class Knockout {
  readonly actor: Performer;
  private readonly role: Role;
  private readonly direction: number;
  private readonly arena: PaintedArena;
  private time = 0;
  private readonly startX: number;
  private readonly startY: number;
  private readonly startZ: number;
  private readonly bodySize: number;
  private readonly weaponStart: { x: number; y: number; z: number; rotation: THREE.Euler; scale: THREE.Vector3 } | null;

  constructor(actor: Performer, role: Role, direction: number, arena: PaintedArena) {
    this.actor = actor;
    this.role = role;
    this.direction = direction;
    this.arena = arena;
    this.startX = actor.x;
    this.startY = Math.max(0, actor.y);
    this.startZ = actor.z;
    this.bodySize = (actor.bodyMesh.geometry as PaperPuppet).parameters.height;
    actor.bodyMesh.visible = true;
    // The finishing pose should still read if the last hit came from a pile-up.
    actor.bodyMesh.renderOrder = 3;
    (actor.bodyMesh.material as THREE.MeshBasicMaterial).depthTest = false;
    this.weaponStart = null;
    if (role.kind === 'hero') {
      // Reuse the equipped weapon. Once loose it must not squash or rotate
      // with Potato, and remains owned by the normal level cleanup.
      actor.group.parent!.attach(role.weapon);
      const { x, y, z } = role.weapon.position;
      this.weaponStart = { x, y, z, rotation: role.weapon.rotation.clone(), scale: role.weapon.scale.clone() };
    }
    actor.group.rotation.z = 0;
    actor.bodyMesh.rotation.z = 0;
  }

  private clampX(x: number): number {
    return Math.max(this.arena.bounds.minX, Math.min(this.arena.bounds.maxX, x));
  }

  private pose(height: number, travel: number, angle: number, squash: number, lean: number, stride: number): void {
    const a = this.actor;
    a.x = this.clampX(this.startX + this.direction * travel);
    a.z = Math.max(this.arena.backZ(a.x), Math.min(this.arena.bounds.maxZ, this.startZ));
    a.y = height;
    a.group.position.set(a.x, a.y, a.z);
    a.group.scale.set(a.facing / Math.sqrt(squash), squash, 1);
    // Rotate about the body's center, adjusting its support height as it
    // topples. The downstage edge of the sprite doesn't swing through the floor.
    a.bodyMesh.rotation.z = -this.direction * a.facing * angle;
    a.bodyMesh.position.y = this.bodySize * Math.hypot(.48 * Math.cos(angle), .36 * Math.sin(angle));
    (a.bodyMesh.geometry as PaperPuppet).pose(stride, lean, height > .15 ? .08 : 0);
    a.shadowMesh.position.set(a.x, .04, a.z);
    const shadow = Math.max(.35, 1 - height * .12);
    a.shadowMesh.scale.set(shadow / Math.sqrt(squash), shadow, 1);
  }

  update(dt: number, vfx: VfxSystem, audio: AudioManager): boolean {
    const previous = this.time;
    this.time += dt;
    const t = this.time;
    const crossed = (at: number) => previous < at && t >= at;
    const a = this.actor;

    if (this.role.kind === 'boss') {
      const stagger = progress(t, .09, .48);
      const fall = progress(t, .43, .90);
      const rebound = progress(t, .90, 1.23);
      const fold = ease(progress(t, 1.23, 1.45));
      const tilt = .22 * Math.sin(stagger * Math.PI * 2) + 1.37 * ease(fall);
      const rotation = tilt + (this.role.rolls ? Math.PI * 2 * ease(fall) : 0);
      const height = this.startY * (1 - fall * fall) + .32 * arc(fall) + .36 * arc(rebound);
      const squash = 1 - .14 * ease(fall) - .34 * ease(progress(t, .87, .94)) + .23 * arc(rebound) - .22 * fold;
      this.pose(height, this.bodySize * (.08 * stagger + .23 * ease(fall)), rotation, squash,
        -.12 * Math.sin(stagger * Math.PI), Math.sin(stagger * Math.PI * 3));

      if (crossed(.90)) {
        audio.playSfx('hit_heavy', { gain: 1.05, pitchJitter: .03 });
        vfx.spawnShockwaveRing(a.x, a.z, '#ffe1a0', .5, this.bodySize * .85, .38);
        vfx.spawnHitBurst(a.x, 0, a.z, this.role.accent, 8);
      }
      if (crossed(1.45)) {
        a.group.visible = false;
        a.shadowMesh.visible = false;
        audio.playSfx(this.role.outSound, { pitchJitter: .05 });
        vfx.spawnPaperBurst(a.x, .65, a.z, this.role.color, this.role.accent);
      }
      return t >= 1.95;
    }

    const flight = progress(t, .12, .75);
    const impact = arc(progress(t, .75, .97));
    const attempt = ease(progress(t, 1.03, 1.49));
    const flop = ease(progress(t, 1.54, 1.80));
    const effort = attempt - flop;
    const recoil = arc(progress(t, 0, .20));
    const height = this.startY * (1 - flight * flight) + 1.15 * arc(flight);
    const angle = -.18 * recoil + 1.18 * ease(flight) - .93 * effort;
    const squash = 1 + .1 * arc(flight) - .42 * ease(flight) - .18 * impact + .36 * effort;
    this.pose(height, 1.7 * ease(flight) + .23 * ease(progress(t, .75, .99)), angle, squash,
      -.14 * recoil + .14 * effort, Math.sin(flight * Math.PI * 3));

    const weapon = this.role.weapon;
    const start = this.weaponStart!;
    const toss = progress(t, .10, .95);
    const bounce = arc(progress(t, .95, 1.28));
    const rest = ease(progress(t, .95, 1.34));
    const endX = this.clampX(this.startX - this.direction * 1.65);
    const endZ = Math.max(this.arena.backZ(endX) + .75, Math.min(this.arena.bounds.maxZ - .75, a.z + .18));
    weapon.position.set(
      start.x + (endX - start.x) * ease(toss),
      start.y * (1 - toss * toss) + 1.55 * arc(toss) + .08 * toss + .33 * bounce,
      start.z + (endZ - start.z) * toss,
    );
    const layFlat = ease(progress(t, .62, .95));
    weapon.rotation.set(
      start.rotation.x * (1 - layFlat) - Math.PI / 2 * layFlat + .3 * bounce,
      start.rotation.y * (1 - layFlat),
      start.rotation.z + this.direction * (Math.PI * 1.65 * toss + .45 * bounce),
    );
    weapon.scale.x = start.scale.x * (1 - rest) + Math.sign(start.scale.x || 1) * rest;
    weapon.scale.y = start.scale.y * (1 - rest) + rest;

    if (crossed(.75)) {
      audio.playSfx('hit_bat', { gain: .7 });
      vfx.spawnShockwaveRing(a.x, a.z, '#ffe5a6', .25, 1.65, .28);
    }
    if (crossed(.95)) audio.playSfx('shield_block', { gain: .48 });
    if (crossed(1.03)) this.role.setMood('grumpy');
    if (crossed(1.80)) {
      this.role.setMood('dazed');
      audio.playSfx('ui_back', { gain: .6 });
      audio.playMusic('game_over', false);
      vfx.spawnPaperBurst(a.x, 1, a.z, '#ffcb55');
    }
    return t >= 2.46;
  }
}
