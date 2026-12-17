import type * as THREE from 'three';
import { WEAPONS } from '../data/weapons.ts';
import { HEAVY_RELEASE, SWING } from '../game/combatBalance.ts';
import type { HeroRig } from './heroRig';
import type { PotatoMood } from './spriteFactory';
import { weaponPose, type AttackPose, type Point } from './weaponPose.ts';

export interface HeroPose {
  x: number;
  y: number; // jump height above ground
  z: number;
  facing: number;
  anger: number; // 0..100
  walkPhase?: number; // radians; Waterpark advances at 15/sec on foot
  attackType?: AttackPose;
  attackProgress?: number; // normalized, from windup to recovery
  comboStep?: number; // Waterpark's second light is the upswing
  blocking?: boolean;
  hurt?: boolean;
  rollRemaining?: number; // 1..0 through dodge; zero at rest
  invulnTimer?: number; // remaining seconds to blink
  mood?: PotatoMood; // explicit e.g. 'dazed' / 'happy' for cutaways
}

export function createSteamAnimation(meshes: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>[]) {
  const puffs = meshes.map(mesh => ({ mesh, age: 0, vx: 0, vy: 0, vz: 0 }));
  let timer = 0;
  let next = 0;
  return (dt: number, pose?: HeroPose) => {
    if (pose && pose.anger >= 65) {
      timer -= dt;
      if (timer <= 0) {
        const full = pose.anger >= 100;
        timer = full ? .14 : .34;
        const puff = puffs[next];
        next = (next + 1) % puffs.length;
        puff.mesh.material.color.set(full ? '#ff3b30' : '#ff9f1c');
        puff.mesh.position.set(pose.x + (Math.random() - .5) * .65, pose.y + 1.85, pose.z);
        puff.mesh.rotation.z = 0;
        puff.mesh.visible = true;
        puff.vx = (Math.random() - .5) * .8;
        puff.vy = 2.2 + Math.random() * 1.4;
        puff.vz = (Math.random() - .5) * .5;
        puff.age = 0;
      }
    }
    for (const p of puffs) {
      if (!p.mesh.visible) continue;
      p.age += dt;
      if (p.age >= .55) {
        p.mesh.visible = false;
        continue;
      }
      const t = p.age / .55;
      p.vy += .6 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.z += 2 * dt;
      p.mesh.scale.setScalar(.45 + .90 * t);
      p.mesh.material.opacity = 1 - t;
    }
  };
}

function segment(mesh: THREE.Mesh, from: Point, to: Point, z: number) {
  const dx = to.x - from.x, dy = to.y - from.y;
  mesh.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, z);
  mesh.rotation.z = Math.atan2(dy, dx);
  mesh.scale.set(Math.hypot(dx, dy) + .10, .20, 1);
}

export function poseHeroWeapon(rig: HeroRig, elapsedSec: number, pose?: HeroPose, lean = 0): void {
  const wrist = weaponPose(pose?.attackType ?? 'none', WEAPONS[rig.weaponId].heavyStyle,
    pose?.attackProgress ?? 0, pose?.comboStep ?? 0, Math.sin(elapsedSec * 5.5) * (rig.usesComicCels ? .35 : 1),
    pose?.blocking, lean, rig.shoulderU);
  const { bodyMesh, weaponPivot, shieldMesh, legacyArms } = rig;
  const grips = bodyMesh.material.map?.userData.grips;
  if (grips) {
    bodyMesh.geometry.attachment(grips.weapon.u, grips.weapon.v, weaponPivot.position);
    weaponPivot.position.z = -.035;
    if (pose?.blocking) {
      bodyMesh.geometry.attachment(grips.shield.u, grips.shield.v, shieldMesh.position);
      shieldMesh.position.z = .24;
      bodyMesh.updateMatrix();
      shieldMesh.position.applyMatrix4(bodyMesh.matrix);
    }
  } else if (legacyArms) {
    segment(legacyArms.upper, wrist.shoulder, wrist.elbow, .07);
    segment(legacyArms.forearm, wrist.elbow, wrist.hand, .10);
    weaponPivot.position.set(wrist.hand.x, wrist.hand.y, .14);
  }
  weaponPivot.rotation.z = wrist.angle;
}

const walkCels = [1, 2, 3, 2] as const;

export function heroComicCel(pose: HeroPose): number | undefined {
  if (pose.attackType === 'light' || pose.attackType === 'heavy') {
    const progress = pose.attackProgress ?? 0;
    const release = pose.attackType === 'heavy' ? HEAVY_RELEASE : SWING.lightContact;
    return progress < release ? 4 : progress < .82 ? 5 : undefined;
  }
  if (pose.blocking || pose.y > .05 || pose.rollRemaining) return undefined;
  if (pose.walkPhase) return walkCels[Math.floor(pose.walkPhase / (Math.PI / 2)) % walkCels.length];
}

export function poseHeroRig(rig: HeroRig, pose: HeroPose, elapsedSec: number, dt: number): void {
  const { x, y, z, facing, anger, hurt, blocking } = pose;
  const full = anger >= 100;
  const mood = pose.mood ?? (hurt ? 'hurt' : full ? 'furious' : anger >= 45 ? 'angry' : 'grumpy');
  rig.setMood(mood, rig.usesComicCels ? heroComicCel(pose) : undefined);
  rig.updateSteam(dt, pose);

  const ring = rig.angerRingMesh;
  ring.position.set(x, .06, z);
  if (full) {
    const wave = Math.sin(elapsedSec * 12);
    const pulse = (1 + wave * .18) * 1.15;
    ring.scale.set(pulse, pulse, 1);
    ring.material.opacity = .72 + wave * .20;
    ring.rotation.z += dt * 3.5;
  } else {
    ring.material.opacity = Math.max(0, (anger - 50) / 50) * .30;
  }

  const stride = Math.sin(pose.walkPhase ?? 0);
  const walkingFlex = rig.usesComicCels ? 0 : stride;
  const walkBob = y <= .05 ? Math.abs(walkingFlex) * .14 : 0;
  const stretchY = rig.usesComicCels ? 1 : y > .1 ? 1.08 : 1 - walkBob * .25;
  const attack = pose.attackType ?? 'none';
  const progress = pose.attackProgress ?? 0;
  const swing = attack === 'none' ? 0 : Math.sin(progress * Math.PI * 2 - .8);
  const lean = (hurt ? -.16 : blocking ? -.09 : swing * .17 + walkingFlex * .04) * (rig.usesComicCels ? .45 : 1);
  const roll = pose.rollRemaining ?? 0;
  rig.bodyMesh.geometry.pose(walkingFlex, lean, y > .1 && !rig.usesComicCels ? .10 : 0);
  rig.bodyMesh.rotation.z = -facing * roll * Math.PI * 2;
  poseHeroWeapon(rig, elapsedSec, pose, lean);
  rig.group.position.set(x, y + walkBob, z);
  rig.group.scale.set(facing / Math.sqrt(stretchY), stretchY, 1);
  if (roll <= 0) rig.group.rotation.z = y <= .05 ? walkingFlex * .08 : 0;
  const invuln = pose.invulnTimer ?? 0;
  rig.bodyMesh.visible = invuln <= 0 || Math.floor(invuln * 18) % 2 === 0;
  rig.shieldMesh.visible = !!blocking;
  rig.shadowMesh.position.set(x, .04, z);
  rig.shadowMesh.scale.setScalar(Math.max(.45, 1 - y * .11));
}
