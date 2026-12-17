import * as THREE from 'three';
import type { WeaponId } from '../types';
import { createSteamAnimation, poseHeroWeapon, type HeroPose } from './heroPose';
import { PaperPuppet } from './paperPuppet';
import {
  createGroundRingTexture, createPotatoTexture, createShadowTexture, createShieldTexture,
  createWeaponArm, createWeaponHand, createWeaponTexture, type PotatoMood,
} from './spriteFactory';
import { TOOL_CENTER, TOOL_SIZE } from './weaponPose';
import { COMIC_CELL_SIZE, COMIC_FOOT_ROW, COMIC_GRIP } from './comicArt';
import type { HeroId } from '../data/heroes';

export { poseHeroRig, poseHeroWeapon, type HeroPose } from './heroPose';

// Add rig.root to the scene. Coordinates are Waterpark world units relative
// to that root; scale/position the root to fit a different stage or camera.
export interface HeroRig {
  readonly weaponId: WeaponId;
  readonly usesComicCels?: boolean;
  readonly bodySupport: number;
  readonly shoulderU?: number;
  root: THREE.Group;
  group: THREE.Group;
  bodyMesh: THREE.Mesh<PaperPuppet, THREE.MeshBasicMaterial>;
  weaponPivot: THREE.Group;
  weaponMesh: THREE.Mesh;
  legacyArms?: { upper: THREE.Mesh; forearm: THREE.Mesh };
  shieldMesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  angerRingMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  setMood(mood: PotatoMood, frame?: number): void;
  // Cutaways can finish airborne puffs while the KO director poses the actor.
  updateSteam(dt: number, pose?: HeroPose): void;
  dispose(): void;
}

// Supply cached body sheets on the same 2.2-unit square, including the
// alternate fighter's flaming 'furious' sheet. The provider retains ownership.
export type HeroBodyTexture = (mood: PotatoMood, frame?: number) => THREE.Texture;
const BODY_SIZE = 2.2;
export const COMIC_HERO_SUPPORT = (COMIC_FOOT_ROW / COMIC_CELL_SIZE - .5) * BODY_SIZE;

function paperMaterial(texture: THREE.Texture) {
  return new THREE.MeshBasicMaterial({
    map: texture, transparent: true, alphaTest: .05, side: THREE.DoubleSide,
  });
}

function groundPlane(width: number, depth: number, texture: THREE.Texture, y: number, opacity: number) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshBasicMaterial({
    map: texture, transparent: true, opacity, depthWrite: false,
  }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

function createSteam(root: THREE.Group) {
  // Waterpark's .55s puffs, emitted at most once per .14s. Recycle four
  // circles per fighter; a puff stays where it was emitted as the hero moves.
  const geometry = new THREE.CircleGeometry(.18, 12);
  const puffs = Array.from({ length: 4 }, () => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ transparent: true }));
    mesh.visible = false;
    root.add(mesh);
    return mesh;
  });
  return createSteamAnimation(puffs);
}

export function createHeroRig(weaponId: WeaponId, bodyTexture: HeroBodyTexture = createPotatoTexture): HeroRig {
  const root = new THREE.Group();
  const group = new THREE.Group();
  const shadowMesh = groundPlane(1.7, .8, createShadowTexture(), .04, .45);
  const angerRingMesh = groundPlane(2.5, 2.5, createGroundRingTexture('#ff3b30'), .06, 0);
  root.add(shadowMesh, angerRingMesh, group);

  let mood: PotatoMood = 'grumpy';
  let cel: number | undefined;
  const initialBody = bodyTexture(mood);
  const hero = initialBody.userData.comicHero as HeroId | undefined;
  const grip = hero ? COMIC_GRIP[hero] : undefined;
  const bodyMesh = new THREE.Mesh(new PaperPuppet(BODY_SIZE), paperMaterial(initialBody));
  const artworkScale = hero ? Number(initialBody.userData.displayScale ?? 1) : 1;
  const bodySupport = hero ? COMIC_HERO_SUPPORT * artworkScale : 1.05;
  bodyMesh.position.y = bodySupport;
  bodyMesh.scale.setScalar(artworkScale);
  group.add(bodyMesh);

  // The grip point on the weapon drawing sits at the wrist's local origin.
  // For comic cels the original hand ink masks the handle.
  const weaponPivot = new THREE.Group();
  const weaponMesh = new THREE.Mesh(new THREE.PlaneGeometry(TOOL_SIZE, TOOL_SIZE), paperMaterial(createWeaponTexture(weaponId)));
  weaponMesh.position.set(TOOL_CENTER.x, TOOL_CENTER.y, 0);
  weaponPivot.add(weaponMesh);
  bodyMesh.add(weaponPivot);
  let legacyArms: HeroRig['legacyArms'];
  if (!hero) {
    const limb = (size: number, texture: THREE.Texture) => new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({ map: texture, alphaTest: .22, side: THREE.DoubleSide }),
    );
    const fingers = limb(.42, createWeaponHand());
    fingers.position.z = .04;
    weaponPivot.add(fingers);
    const upper = limb(1, createWeaponArm());
    const forearm = new THREE.Mesh(upper.geometry, upper.material);
    legacyArms = { upper, forearm };
    bodyMesh.add(upper, forearm);
  }

  const shieldMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.35), paperMaterial(createShieldTexture()));
  shieldMesh.position.set(.72, .95, .24);
  shieldMesh.visible = false;
  group.add(shieldMesh);

  const updateSteam = createSteam(root);
  // Capture ownership before callers attach badges / slashes or disarm the
  // hero for a KO. All maps (including an alternate body) belong to providers.
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse(child => {
    if (child instanceof THREE.Mesh) {
      geometries.add(child.geometry);
      materials.add(child.material);
    }
  });
  const rig: HeroRig = {
    root, group, bodyMesh, weaponPivot, weaponMesh, legacyArms, shieldMesh,
    shadowMesh, angerRingMesh, weaponId, updateSteam, usesComicCels: Boolean(hero), bodySupport, shoulderU: grip?.shoulderU,
    setMood(next, frame) {
      if (next === mood && frame === cel) return;
      bodyMesh.material.map = bodyTexture(next, frame);
      mood = next;
      cel = frame;
    },
    dispose() {
      root.removeFromParent();
      weaponMesh.removeFromParent(); // May have been tossed out of the body hierarchy.
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      geometries.clear();
      materials.clear();
    },
  };
  poseHeroWeapon(rig, 0);
  return rig;
}
