import * as THREE from 'three';
import { createHeroRig, poseHeroRig, poseHeroWeapon, type HeroRig } from '../art/heroRig';
import { KetchupLayer } from '../art/ketchupLayer';
import { createGroundRingTexture, type PotatoMood } from '../art/spriteFactory';
import { familyTexture } from '../art/familyCast';
import { comicMeat, comicTexture } from '../art/comicArt';
import type { HeroId as HeroLook } from '../data/heroes';
import { heroVoice } from '../data/audioManifest';
import type { AudioManager } from '../audio/audioManager';
import { HEAVY_RELEASE } from '../game/combatBalance';
import { spawnWeaponTrail } from '../game/weaponCombat';
import { KETCHUP } from '../game/ketchupDrops';
import { Knockout } from '../game/knockout';
import { VfxSystem } from '../game/vfxSystem';
import { chapterCamera, disposeMeshes, HEIGHT_PIXELS, LANE_PIXELS, paperParts, PIXELS, plane, REAR_FOOT_ROW, texture, worldZ } from './chapterScene';
import { EXPLOSION_RADIUS_X, EXPLOSION_RADIUS_Z, SEAT_COLORS, VIEW_HEIGHT, VIEW_WIDTH, type BrawlLevel, type FightView, type HeroView, type MeatKind, type MeatView, type Slot } from './contracts';
import { MeatActor } from './meatActors';
import { burgerArt, chickenArt, colonelArt, rollingBaronArt, stackerArt } from './meatCutouts';
import { kitchenCutout, meatSheet, type CrewPose } from './rescueCast';
import type { PaintedLane } from './paintedLane';
import { chickenKickMarker, colonelSlamMarker } from './poultryTells';
import { SeatMarkers } from './seatMarkers';
import { Smokehouse } from './smokehouse';
import { hasStoryPanorama, StoryPanorama } from './storyPanorama';
import { t } from '../i18n/index';

interface PaperActor {
  id: number;
  z: number;
  parts: THREE.Mesh[];
}
interface HeroActor extends PaperActor {
  rig: HeroRig;
  seatRing: ReturnType<typeof plane>;
  look: HeroLook;
  hp: number;
  anger: number;
  progress: number;
  action?: HeroView['action'];
  frame: number;
}

class Cutouts {
  private readonly meats = new Map<MeatKind, THREE.CanvasTexture>();
  private readonly crew = new Map<string, THREE.CanvasTexture>();
  readonly alley = {
    guard: texture(burgerArt('guard')), open: texture(burgerArt('open')),
    barrel: texture(rollingBaronArt()), shove: texture(stackerArt(true)),
  };
  standing(kind: MeatKind) {
    if (!this.meats.has(kind)) this.meats.set(kind, texture(meatSheet(kind)));
    return this.meats.get(kind)!;
  }
  kitchen(m: Pick<MeatView, 'kind' | 'stage'>, pose: CrewPose) {
    const key = `${m.stage}/${m.kind}/${pose}`;
    const existing = this.crew.get(key);
    if (existing) return existing;
    const sheet = kitchenCutout(m, pose);
    if (!sheet) return undefined;
    const map = texture(sheet);
    this.crew.set(key, map);
    return map;
  }
  readonly poultry = {
    chicken: { cocked: texture(chickenArt('cocked')), airborne: texture(chickenArt('kick')), marker: texture(chickenKickMarker()) },
    colonel: { airborne: texture(colonelArt(true)), marker: texture(colonelSlamMarker()) },
  };
  dispose() {
    for (const map of this.meats.values()) map.dispose();
    for (const map of this.crew.values()) map.dispose();
    for (const pose of Object.values(this.poultry)) for (const map of Object.values(pose)) map.dispose();
    for (const map of Object.values(this.alley)) map.dispose();
  }
}

// The main game already stops rendering on the chapter screen. Borrow its
// canvas for this shot and put it back where the main resize handler expects.
function borrowCanvas(placeholder: HTMLCanvasElement, gl: THREE.WebGLRenderer) {
  const canvas = gl.domElement;
  const home = document.createComment('Waterpark canvas');
  const originalClass = canvas.className, label = canvas.getAttribute('aria-label');
  const ratio = gl.getPixelRatio(), size = gl.getSize(new THREE.Vector2());
  canvas.replaceWith(home);
  placeholder.replaceWith(canvas);
  canvas.className = placeholder.className;
  canvas.setAttribute('aria-label', placeholder.getAttribute('aria-label') ?? t('Battlefield'));
  return () => {
    canvas.replaceWith(placeholder);
    home.replaceWith(canvas);
    canvas.className = originalClass;
    if (label === null) canvas.removeAttribute('aria-label');
    else canvas.setAttribute('aria-label', label);
    gl.setDrawingBufferSize(canvas.parentElement?.clientWidth || size.x, canvas.parentElement?.clientHeight || size.y, ratio);
  };
}

const blastFootprint = { radiusX: EXPLOSION_RADIUS_X / PIXELS, radiusZ: EXPLOSION_RADIUS_Z / LANE_PIXELS };

export class BrawlRenderer {
  private readonly scene = new THREE.Scene();
  private readonly camera = chapterCamera();
  private street?: PaintedLane;
  private stageId?: string;
  private readonly markers = new SeatMarkers(this.camera);
  private readonly art = new Cutouts();
  private readonly vfx = new VfxSystem(this.scene, -1900);
  private readonly meats = new Map<number, MeatActor>();
  private readonly heroes = new Map<Slot, HeroActor>();
  private readonly ordered: PaperActor[] = [];
  private readonly hudPortraits = new WeakMap<HTMLCanvasElement, string>();
  private readonly ketchup = new KetchupLayer(this.scene);
  private readonly gl: THREE.WebGLRenderer;
  private readonly audio: AudioManager;
  private readonly returnCanvas: () => void;
  private lastTime: number | null = null;
  private lostAt: number | null = null;
  private frame = 0;
  private knockout: Knockout | null = null;
  private fallenSlot?: Slot;
  private finished = false;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, audio: AudioManager, sharedRenderer: THREE.WebGLRenderer, level: BrawlLevel) {
    this.audio = audio;
    this.gl = sharedRenderer;
    this.returnCanvas = borrowCanvas(canvas, sharedRenderer);
    this.scene.add(this.camera);
    this.scene.background = new THREE.Color('#352735');
    this.setStage(level);
  }

  get defeatFinished(): boolean { return this.finished; }

  setStage(level: BrawlLevel): void {
    if (this.disposed || this.stageId === level.id) return;
    this.street?.dispose();
    this.street = hasStoryPanorama(level.id)
      ? new StoryPanorama(this.camera, this.scene, level)
      : new Smokehouse(this.camera, this.scene);
    this.stageId = level.id;
  }

  showKetchupHeal(x: number, z: number, amount: number): void {
    this.vfx.spawnComicPop(x / PIXELS, 1, worldZ(z), t('+{amount} HP!', { amount }), KETCHUP.color, 1.45);
  }

  heroBody(look: HeroLook, mood: PotatoMood): HTMLCanvasElement {
    return familyTexture(look, mood).image;
  }

  hudPortrait(kind: MeatKind, stage?: string): string {
    const image = comicMeat(kind, stage) ?? this.art.kitchen({ kind, stage }, 'standing')?.image ?? meatSheet(kind);
    let url = this.hudPortraits.get(image);
    if (!url) {
      url = image.toDataURL();
      this.hudPortraits.set(image, url);
    }
    return url;
  }

  private heroActor(h: HeroView, look: HeroLook) {
    let actor = this.heroes.get(h.slot);
    if (actor?.look === look && actor.rig.weaponId === h.weaponId) return actor;
    if (actor) this.removeHero(actor);
    const rig = createHeroRig(h.weaponId, (mood, frame) => familyTexture(look, mood, frame));
    const seatRing = plane(1.75, 1.35, { map: createGroundRingTexture(SEAT_COLORS[h.slot - 1]), opacity: .58 });
    seatRing.rotation.x = -Math.PI / 2;
    seatRing.renderOrder = -1999;
    rig.shadowMesh.renderOrder = -2001;
    rig.angerRingMesh.renderOrder = -1998;
    this.scene.add(rig.root, seatRing);
    const parts = paperParts(rig.group);
    if (rig.usesComicCels) {
      parts.splice(parts.indexOf(rig.weaponMesh), 1);
      parts.splice(parts.indexOf(rig.bodyMesh), 0, rig.weaponMesh);
    }
    actor = { rig, seatRing, look, id: 1000000 + h.slot, z: h.z, parts,
      hp: h.hp, anger: h.anger, progress: 0, frame: this.frame };
    this.heroes.set(h.slot, actor);
    return actor;
  }

  private removeHero(actor: HeroActor) {
    actor.rig.dispose();
    disposeMeshes(actor.seatRing);
  }

  private drawHero(h: HeroView, look: HeroLook, view: FightView, time: number, dt: number) {
    const actor = this.heroActor(h, look);
    const { rig } = actor;
    const x = h.x / PIXELS, y = h.height / HEIGHT_PIXELS, z = worldZ(h.z);
    const down = h.action === 'down';
    if (actor.hp > h.hp && h.action !== 'block') this.audio.playSfx(heroVoice(look, down ? 'ko' : 'hurt'));
    // A ball already in flight can still beat Baron after its owner goes down.
    const terminal = h.slot === this.fallenSlot && view.phase === 'lost';
    actor.z = h.z;
    actor.frame = this.frame;
    let anchorX = h.x - view.cameraLeft;
    let anchorY = REAR_FOOT_ROW + h.z - h.height - (down ? 1.22 : 2.26) * HEIGHT_PIXELS;
    actor.seatRing.position.set(x, .05, z);

    if (terminal) {
      if (!this.knockout) {
        this.audio.stopMusic();
        rig.setMood('hurt');
        rig.shieldMesh.visible = false;
        rig.angerRingMesh.visible = false;
        const source = view.enemies.reduce<MeatView | undefined>((nearest, m) =>
          !nearest || Math.hypot(m.x - h.x, m.z - h.z) < Math.hypot(nearest.x - h.x, nearest.z - h.z) ? m : nearest, undefined);
        const direction = source ? Math.sign(h.x - source.x) || -h.facing : -h.facing;
        rig.group.position.set(x, y, z);
        this.knockout = new Knockout({ x, y, z, facing: h.facing, group: rig.group, bodyMesh: rig.bodyMesh,
          shadowMesh: rig.shadowMesh }, { kind: 'hero', weapon: rig.weaponMesh, setMood: rig.setMood }, direction, {
          bounds: { minX: (view.cameraLeft + 18) / PIXELS, maxX: (view.cameraLeft + VIEW_WIDTH - 18) / PIXELS,
            maxZ: worldZ(180) }, backZ: () => worldZ(0),
        });
        poseHeroWeapon(rig, time);
        // Keep the tossed weapon, hand, etc. visible throughout the cutaway.
        actor.parts.forEach((part, i) => { part.renderOrder = 3 + i; });
      }
      rig.updateSteam(dt);
      if (!this.finished) this.finished = this.knockout.update(dt, this.vfx, this.audio);
      const ko = this.knockout.actor;
      actor.seatRing.position.set(ko.x, .05, ko.z);
      anchorX = ko.x * PIXELS - view.cameraLeft;
      anchorY = REAR_FOOT_ROW + h.z - (ko.y + rig.bodyMesh.position.y * rig.group.scale.y + .95) * HEIGHT_PIXELS;
    } else {
      const action = h.action;
      const attacking = action === 'light' || action === 'heavy' || action === 'explosion';
      rig.bodyMesh.position.y = down ? .53 : rig.bodySupport;
      poseHeroRig(rig, { x, y, z, facing: h.facing, anger: down ? 0 : h.anger,
        walkPhase: down ? 0 : h.walkPhase, attackType: attacking ? action : 'none', attackProgress: h.actionProgress,
        comboStep: h.comboStep, blocking: action === 'block', hurt: action === 'hurt',
        rollRemaining: action === 'dodge' ? 1 - h.actionProgress : 0, invulnTimer: down ? 0 : h.invulnRemaining,
        mood: down ? 'dazed' : undefined }, time, dt);
      if (down) {
        rig.bodyMesh.rotation.z = -1.35;
        rig.group.scale.y = .80;
      }
      const fresh = actor.action !== action || h.actionProgress < actor.progress;
      if ((action === 'light' && fresh) ||
        (action === 'heavy' && h.actionProgress >= HEAVY_RELEASE && (fresh || actor.progress < HEAVY_RELEASE))) {
        spawnWeaponTrail(this.vfx, rig, action, x, y, z, h.facing);
        if (action === 'light' && h.comboStep === 3) this.audio.playSfx(heroVoice(look, 'effort'));
      }
      if (action === 'explosion' && fresh) this.vfx.spawnPotatoExplosion(x, y, z, blastFootprint);
      if (actor.hp > h.hp) {
        if (action === 'block') {
          this.vfx.spawnHitBurst(x + h.facing * .6, y, z, '#b8eaff', 5);
          this.vfx.spawnComicPop(x, y + .5, z, 'CLANG!', '#5bc0eb', 1.3);
        } else this.vfx.spawnHitBurst(x, y, z, '#ff926d', 8);
      }
      if (!down && actor.anger < 100 && h.anger >= 100) this.vfx.spawnComicPop(x, y + 1.2, z, 'MAX ANGER!', '#ff3b30', 2.1);
      if (actor.action === 'down' && !down) this.vfx.spawnShockwaveRing(x, z, '#94efa9', .25, 1.7, .35);
      this.ordered.push(actor);
    }
    this.markers.place(h.slot, anchorX, anchorY, down, h.reviveProgress);
    actor.action = h.action;
    actor.progress = h.actionProgress;
    actor.hp = h.hp;
    actor.anger = h.anger;
  }

  private drawMeat(m: MeatView, time: number, dt: number, left: number) {
    let actor = this.meats.get(m.id);
    if (!actor || actor.kind !== m.kind) {
      actor?.dispose();
      const comic = comicMeat(m.kind, m.stage);
      const crew = comic ? undefined : this.art.kitchen(m, 'standing');
      const poses = (!crew && m.kind === 'chicken') || m.kind === 'colonel' ? this.art.poultry[m.kind] : undefined;
      actor = new MeatActor(m, comic ? comicTexture(comic) : crew ?? this.art.standing(m.kind), this.scene, poses,
        m.alley && !comic ? this.art.alley : undefined,
        crew ? { ready: this.art.kitchen(m, 'ready')!, release: this.art.kitchen(m, 'release')! } : undefined, Boolean(comic));
      this.meats.set(m.id, actor);
    }
    actor.frame = this.frame;
    actor.update(m, time, dt, this.vfx, this.audio, left);
    this.ordered.push(actor);
  }

  draw(view: FightView, timeSeconds: number, looks?: Partial<Record<Slot, HeroLook>>): void {
    if (this.disposed) return;
    const gl = this.gl, canvas = gl.domElement;
    const fit = Math.min(canvas.clientWidth / VIEW_WIDTH, canvas.clientHeight / VIEW_HEIGHT);
    if (!fit) return;
    const density = Math.min(fit * (window.devicePixelRatio || 1), 2);
    const w = Math.max(1, Math.round(VIEW_WIDTH * density)), h = Math.max(1, Math.round(VIEW_HEIGHT * density));
    if (canvas.width !== w || canvas.height !== h || gl.getPixelRatio() !== 1) gl.setDrawingBufferSize(w, h, 1);
    const elapsed = this.lastTime === null ? 0 : Math.max(0, timeSeconds - this.lastTime);
    this.lastTime = timeSeconds;
    this.frame++;
    this.camera.position.x = (view.cameraLeft + VIEW_WIDTH / 2) / PIXELS;
    this.street?.update(view.cameraLeft, timeSeconds);
    this.markers.clear();
    this.ordered.length = 0;
    if (view.phase === 'lost') this.lostAt ??= timeSeconds;
    for (const m of view.enemies) this.drawMeat(m, this.lostAt ?? timeSeconds, elapsed, view.cameraLeft);
    for (const m of view.departures) this.drawMeat(m, timeSeconds, elapsed, view.cameraLeft);
    for (const [id, actor] of this.meats) {
      if (actor.frame === this.frame) continue;
      actor.dispose(this.vfx);
      this.meats.delete(id);
    }
    for (const sticker of this.ketchup.sync(view.pickups, x => x / PIXELS, worldZ)) {
      sticker.ground.renderOrder = -2003; // On the deck, below combat tells and seat rings.
      this.ordered.push(sticker);
    }
    // A final bowling hit can still be resolving after the last potato
    // drops. Capture that potato immediately, before the already-downed
    // teammates are indistinguishable in the eventual 'lost' snapshot.
    if (!this.fallenSlot && view.heroes.length && view.heroes.every(h => h.hp <= 0)) {
      this.fallenSlot = (view.heroes.find(h => (this.heroes.get(h.slot)?.hp ?? 0) > 0) ?? view.heroes[0])?.slot;
    }
    for (const hero of view.heroes) this.drawHero(hero, looks?.[hero.slot] ?? 'angry', view, timeSeconds, elapsed);
    for (const [slot, actor] of this.heroes) {
      if (actor.frame === this.frame) continue;
      this.removeHero(actor);
      this.heroes.delete(slot);
    }
    this.ordered.sort((a, b) => a.z - b.z || a.id - b.id);
    this.ordered.forEach((actor, rank) => {
      actor.parts.forEach((part, i) => { part.renderOrder = -1000 + rank * 10 + i; });
    });
    this.vfx.update(Math.min(.05, elapsed));
    gl.render(this.scene, this.camera);
  }

  resetEncounter(): void {
    this.knockout = null;
    this.fallenSlot = undefined;
    this.finished = false;
    this.lastTime = null;
    this.lostAt = null;
    this.vfx.clear();
    for (const actor of this.meats.values()) actor.dispose();
    for (const actor of this.heroes.values()) this.removeHero(actor);
    this.meats.clear();
    this.heroes.clear();
    this.ordered.length = 0;
    this.ketchup.clear();
    this.markers.clear();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resetEncounter();
    this.vfx.dispose();
    this.street?.dispose();
    this.markers.dispose();
    this.ketchup.dispose();
    this.art.dispose();
    this.scene.clear();
    this.returnCanvas();
  }
}
