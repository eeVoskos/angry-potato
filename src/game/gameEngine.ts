import * as THREE from 'three';
import { PaperPuppet } from '../art/paperPuppet';
import { TOOL_CENTER, TOOL_SIZE, weaponPose, type Point } from '../art/weaponPose';
import { StageFilm } from '../ui/stageFilm';
import { buildPaintedArena, type PaintedArena } from '../world/paintedArena';
import { CAMERA_Z, floorFrame, STAGE_PITCH } from '../world/stageFloor';
import { canFrameEncounter, encounterTarget, LANDMARKS, TRAIL, trailCameraFrame } from '../data/trail';
import { MobHealthBar } from './mobHealthBar';
import {
  createGroundRingTexture,
  createPickupTexture,
  createPotatoTexture,
  createShadowTexture,
  createShieldTexture,
  createVeggieTexture,
  createWeaponTexture,
  createWeaponArm,
  createWeaponHand,
  type PotatoMood,
} from '../art/spriteFactory';
import type { AudioManager } from '../audio/audioManager';
import { ALL_VEGGIE_KINDS, CAMPAIGN_LEVELS, ENDLESS_LEVEL_CONFIG, VEGGIES } from '../data/levels';
import { WEAPONS } from '../data/weapons';
import type { InputManager } from '../input/inputManager';
import type { SaveManager } from '../storage/saveManager';
import type {
  GameMode,
  HudSnapshot,
  InputState,
  LevelDef,
  RunSummary,
  ScreenId,
  VeggieKind,
  WeaponId,
} from '../types';
import { VfxSystem } from './vfxSystem';
import { BLAST_RADIUS, blastDamage, HEAVY_COST, HEAVY_RELEASE, MAX_STAMINA, STAMINA_PER_SECOND } from './combatBalance';
import { BossFight } from './bossFight';
import { Knockout } from './knockout';
import { stageTrack, fighterCue } from '../data/audioManifest';
import { MOB, lockAim, mobStrike, mobTravel, ranged, type Aim } from './mobCombat';
import { MobShots, mobInk } from './mobShots';
import { TECHNIQUES } from '../data/bossMoves';

interface PlayerEntity {
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  weaponPivot: THREE.Group;
  weaponMesh: THREE.Mesh;
  upperArm: THREE.Mesh;
  forearm: THREE.Mesh;
  shieldMesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  angerRingMesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  anger: number;
  angerWasFull: boolean;
  stamina: number;
  staminaDelay: number;
  heavyReleased: boolean;
  mood: PotatoMood;
  attackTimer: number;
  attackDuration: number;
  attackType: 'none' | 'light' | 'heavy' | 'explosion';
  comboStep: number;
  comboResetTimer: number;
  swingHitSet: Set<number>;
  dodgeTimer: number;
  dodgeCooldown: number;
  invulnTimer: number;
  hurtTimer: number;
  blocking: boolean;
  walkPhase: number;
  steamTimer: number;
}

export interface EnemyEntity {
  id: number;
  kind: VeggieKind;
  isBoss: boolean;
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  healthBar: MobHealthBar | null;
  telegraphMesh: THREE.Mesh | null;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  scale: number;
  attackCooldown: number;
  attackTimer: number;
  state: 'entering' | 'chase' | 'windup' | 'attack' | 'leap' | 'charge' | 'stunned' | 'dying' | 'retreat' | 'recover' | 'toss';
  stateTimer: number;
  targetX: number;
  targetZ: number;
  hurtFlash: number;
  walkPhase: number;
  bossPhase: 1 | 2;
  hasDealtHit: boolean;
  aim: Aim | null;
}

interface PickupEntity {
  id: number;
  kind: 'butter' | 'popsicle';
  mesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  x: number;
  z: number;
  healAmount: number;
  age: number;
  maxAge: number;
}

export interface EngineCallbacks {
  getScreen: () => ScreenId;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRunComplete: (summary: RunSummary) => void;
  onPauseRequested: () => void;
}

const GRAVITY = 28;
const PLAYER_SPEED = 6.8;
const PLAYER_JUMP_VY = 11.4;
const PLAYER_MAX_HP = 120;

export class GameEngine {
  private container: HTMLElement;
  private audio: AudioManager;
  private input: InputManager;
  private save: SaveManager;
  private callbacks: EngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private cameraHeight = floorFrame(12).cameraY;
  private heldCameraX: number | null = null;
  private vfx: VfxSystem;

  private arena: PaintedArena | null = null;
  private entitiesGroup = new THREE.Group();
  private mobShots = new MobShots();
  private player: PlayerEntity | null = null;
  private enemies: EnemyEntity[] = [];
  private pickups: PickupEntity[] = [];
  private nextEntityId = 1;

  private activeMode: GameMode = 'campaign';
  private activeLevel: LevelDef = CAMPAIGN_LEVELS[0];
  private activeWeaponId: WeaponId = 'sword';

  private phase: 'showcase' | 'playing' | 'paused' | 'boss-ko' | 'celebrating' | 'dying' | 'ended' = 'showcase';
  private elapsedSec = 0;
  private hitStopTimer = 0;
  private shakeIntensity = 0;
  private knockout: Knockout | null = null;

  private kills = 0;
  private spawnedCount = 0;
  private spawnTimer = 0;
  private wave = 1;
  private trailLeg = 0;
  private openGates = 0;
  private combo = 0;
  private maxCombo = 0;
  private comboDecayTimer = 0;
  private bossSpawned = false;
  private bossEntity: EnemyEntity | null = null;
  private bossFight: BossFight | null = null;

  private bannerText: string | null = null;
  private bannerSubtext: string | null = null;
  private bannerTimer = 0;

  private celebrateTimer = 0;
  private pendingSummary: RunSummary | null = null;

  private rafId = 0;
  private lastFrameTime = performance.now();
  private hudThrottle = 0;

  private shadowTexture: THREE.CanvasTexture;
  private ringTexture: THREE.CanvasTexture;
  private film: StageFilm | null = null;

  constructor(
    container: HTMLElement,
    audio: AudioManager,
    input: InputManager,
    save: SaveManager,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.audio = audio;
    this.input = input;
    this.save = save;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.add(this.entitiesGroup);

    this.camera = new THREE.OrthographicCamera(-12, 12, 6, -6, .1, 150);
    this.camera.position.set(0, this.cameraHeight, CAMERA_Z);
    this.camera.rotation.x = -STAGE_PITCH;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.container.appendChild(this.renderer.domElement);

    this.vfx = new VfxSystem(this.scene);
    this.shadowTexture = createShadowTexture();
    this.ringTexture = createGroundRingTexture('#ff3b30');

    this.handleResize();
    window.addEventListener('resize', this.handleResize);

    this.showMenuShowcase(CAMPAIGN_LEVELS[0]);
    this.startLoop();
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);
    const halfHeight = Math.max(6, 5 / Math.max(.5, aspect));
    this.camera.top = halfHeight;
    this.camera.bottom = -halfHeight;
    this.camera.left = -halfHeight * aspect;
    this.camera.right = halfHeight * aspect;
    this.cameraHeight = floorFrame(2 * halfHeight).cameraY;
    this.camera.position.y = this.cameraHeight;
    this.camera.position.z = CAMERA_Z;
    this.arena?.setViewHeight(2 * halfHeight, this.camera.right * 2);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.activeMode === 'campaign' && (this.phase === 'playing' || this.phase === 'paused')) {
      // Reframe around Potato on rotation; never move him to fit a smaller shot.
      this.updateCamera(1);
    }
  };

  showMenuShowcase(level: LevelDef = CAMPAIGN_LEVELS[0], weaponId?: WeaponId): void {
    this.phase = 'showcase';
    this.clearLevelEntities();
    this.loadArena(level);
    this.activeWeaponId = weaponId ?? this.save.getData().selectedWeapon;
    this.spawnPlayer(this.activeWeaponId);
    if (this.player) {
      this.player.x = -2.2;
      this.player.z = 0.6;
      this.player.facing = 1;
    }
    // Spawn a couple decorative grumpy veggies hopping on the right side for charm!
    this.spawnShowcaseVeggie(level.enemyKind, 3.2, -0.4, false);
    this.spawnShowcaseVeggie(level.enemyKind, 5.1, 1.3, false);
  }

  startRun(mode: GameMode, levelId: number, weaponId: WeaponId): void {
    this.activeMode = mode;
    this.activeWeaponId = weaponId;
    this.activeLevel =
      mode === 'endless'
        ? ENDLESS_LEVEL_CONFIG
        : CAMPAIGN_LEVELS.find((l) => l.id === levelId) ?? CAMPAIGN_LEVELS[0];

    this.clearLevelEntities();
    this.loadArena(this.activeLevel, mode === 'campaign');
    this.spawnPlayer(weaponId);
    if (mode === 'campaign' && this.player) {
      this.player.x = TRAIL.startX;
    }

    this.phase = 'playing';
    this.elapsedSec = 0;
    this.hitStopTimer = 0;
    this.shakeIntensity = 0;
    this.kills = 0;
    this.spawnedCount = 0;
    this.spawnTimer = 0.55;
    this.wave = 1;
    this.trailLeg = 0;
    this.openGates = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboDecayTimer = 0;
    this.bossSpawned = false;
    this.bossEntity = null;
    this.pendingSummary = null;
    // Settle the new run's camera before placing the opening pack, including
    // a restart from the far end of a trail or a switch into Endless.
    this.updateCamera(1);

    this.playTrailMusic();
    this.audio.preloadFighter(this.activeLevel.enemyKind, true);

    if (mode === 'campaign') {
      this.bannerText = this.bannerSubtext = null;
      this.bannerTimer = 0;
      this.film = new StageFilm(this.container, this.activeLevel, this.audio);
    } else {
      this.showBanner('ENDLESS VEGGIE COLOSSEUM!', 'Survive endless waves & beat your high score!', 3.0);
    }

    if (mode === 'campaign') {
      this.updateSpawning(0);
    } else {
      for (let i = 0; i < 5; i++) this.spawnRegularEnemy();
    }

    this.emitHud();
  }

  setPaused(paused: boolean): void {
    if (this.phase === 'playing' && paused) {
      this.phase = 'paused';
      this.audio.pauseMusic();
    } else if (this.phase === 'paused' && !paused) {
      this.phase = 'playing';
      this.input.clearMenuKeypresses();
      this.audio.resumeMusic();
    }
  }

  private loadArena(level: LevelDef, traveling = false): void {
    if (this.arena) {
      this.scene.remove(this.arena.group);
      this.arena.dispose();
      this.arena = null;
    }
    this.arena = buildPaintedArena(level, traveling);
    this.arena.setViewHeight(this.camera.top - this.camera.bottom, 2 * this.camera.right);
    this.scene.background = this.arena.skyColor;
    this.scene.add(this.arena.group);
  }

  private clearLevelEntities(): void {
    this.audio.resetVocals();
    this.heldCameraX = null;
    this.mobShots.clear();
    this.knockout = null;
    this.container.parentElement?.classList.remove('showing-ko');
    this.bossFight?.dispose();
    this.bossFight = null;
    this.film?.close();
    this.film = null;
    this.vfx.clear();
    while (this.entitiesGroup.children.length > 0) {
      const child = this.entitiesGroup.children[0];
      this.disposeEntity(child);
    }
    this.player = null;
    this.enemies = [];
    this.pickups = [];
    this.bossEntity = null;
  }

  private spawnPlayer(weaponId: WeaponId): void {
    const group = new THREE.Group();

    // Ground shadow
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTexture,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.8), shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.04;
    this.entitiesGroup.add(shadowMesh);

    // Anger aura ring under Potato
    const angerRingMat = new THREE.MeshBasicMaterial({
      map: this.ringTexture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const angerRingMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5), angerRingMat);
    angerRingMesh.rotation.x = -Math.PI / 2;
    angerRingMesh.position.y = 0.06;
    this.entitiesGroup.add(angerRingMesh);

    // Flat paper-cutout hero body
    const bodyMat = new THREE.MeshBasicMaterial({
      map: createPotatoTexture('grumpy'),
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide,
    });
    const bodyMesh = new THREE.Mesh(new PaperPuppet(2.2), bodyMat);
    bodyMesh.position.y = 1.05;
    group.add(bodyMesh);

    // The wrist is the common parent of the handle and the visible fingers.
    // The whole rig follows the body through a flip, roll, jump or blink.
    const weaponPivot = new THREE.Group();
    const weaponMat = new THREE.MeshBasicMaterial({
      map: createWeaponTexture(weaponId),
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide,
    });
    const weaponMesh = new THREE.Mesh(new THREE.PlaneGeometry(TOOL_SIZE, TOOL_SIZE), weaponMat);
    weaponMesh.position.set(TOOL_CENTER.x, TOOL_CENTER.y, 0);
    weaponPivot.add(weaponMesh);
    const limb = (texture: THREE.Texture, size: number) => new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({ map: texture, alphaTest: .22, side: THREE.DoubleSide }),
    );
    const fingers = limb(createWeaponHand(), .42);
    fingers.position.z = .04;
    weaponPivot.add(fingers);
    const upperArm = limb(createWeaponArm(), 1);
    const forearm = limb(createWeaponArm(), 1);
    bodyMesh.add(upperArm, forearm, weaponPivot);

    // Pot-lid Shield
    const shieldMat = new THREE.MeshBasicMaterial({
      map: createShieldTexture(),
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide,
    });
    const shieldMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.35), shieldMat);
    shieldMesh.position.set(0.72, 0.95, 0.24);
    shieldMesh.visible = false;
    group.add(shieldMesh);

    this.entitiesGroup.add(group);

    this.player = {
      group,
      bodyMesh,
      weaponPivot,
      weaponMesh,
      upperArm,
      forearm,
      shieldMesh,
      shadowMesh,
      angerRingMesh,
      x: -4,
      y: 0,
      z: 0.5,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: 1,
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      anger: 0,
      angerWasFull: false,
      stamina: MAX_STAMINA,
      staminaDelay: 0,
      heavyReleased: false,
      mood: 'grumpy',
      attackTimer: 0,
      attackDuration: 0,
      attackType: 'none',
      comboStep: 0,
      comboResetTimer: 0,
      swingHitSet: new Set(),
      dodgeTimer: 0,
      dodgeCooldown: 0,
      invulnTimer: 0,
      hurtTimer: 0,
      blocking: false,
      walkPhase: 0,
      steamTimer: 0,
    };
    this.posePlayerWeapon(this.player, 0);
  }

  private spawnShowcaseVeggie(kind: VeggieKind, x: number, z: number, isBoss: boolean): void {
    const enemy = this.createEnemyEntity(kind, x, z, isBoss);
    enemy.facing = -1;
    this.enemies.push(enemy);
  }

  private createEnemyEntity(
    kind: VeggieKind,
    x: number,
    z: number,
    isBoss: boolean,
    endlessScale = 1
  ): EnemyEntity {
    const stats = VEGGIES[kind];
    this.audio.preloadFighter(kind, isBoss);
    const scale = isBoss ? stats.bossScale : stats.scale;
    const maxHp = Math.round((isBoss ? stats.bossHp : stats.hp) * endlessScale);
    const damage = Math.round((isBoss ? stats.bossDamage : stats.damage) * (0.9 + endlessScale * 0.1));

    const group = new THREE.Group();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTexture,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.55 * scale, 0.72 * scale),
      shadowMat
    );
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(x, 0.03, z);
    this.entitiesGroup.add(shadowMesh);

    const bodyMat = new THREE.MeshBasicMaterial({
      map: createVeggieTexture(kind, isBoss, 'normal'),
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide,
    });
    const spriteSize = 2.05 * scale;
    const bodyMesh = new THREE.Mesh(new PaperPuppet(spriteSize), bodyMat);
    bodyMesh.position.y = spriteSize * 0.48;
    group.add(bodyMesh);

    const healthBar = isBoss ? null : new MobHealthBar(scale);
    if (healthBar) this.entitiesGroup.add(healthBar);

    const telegraphMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      map: isBoss || kind === 'onion' ? this.ringTexture : mobInk('lane'),
      transparent: true, opacity: isBoss ? .75 : .55, depthWrite: false,
    }));
    telegraphMesh.rotation.x = -Math.PI / 2;
    telegraphMesh.position.set(x, .07, z);
    telegraphMesh.visible = false;
    this.entitiesGroup.add(telegraphMesh);

    group.position.set(x, 0, z);
    this.entitiesGroup.add(group);

    return {
      id: this.nextEntityId++,
      kind,
      isBoss,
      group,
      bodyMesh,
      shadowMesh,
      healthBar,
      telegraphMesh,
      x,
      y: 0,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: -1,
      hp: maxHp,
      maxHp,
      speed: isBoss ? stats.bossSpeed : stats.speed,
      damage,
      scale,
      attackCooldown: isBoss ? 1.05 : stats.attackCooldown,
      attackTimer: isBoss ? .15 : 0.6 + Math.random() * 0.6,
      state: 'chase',
      stateTimer: 0,
      targetX: x,
      targetZ: z,
      hurtFlash: 0,
      walkPhase: Math.random() * Math.PI * 2,
      bossPhase: 1,
      hasDealtHit: false,
      aim: null,
    };
  }

  private pickEnemyKind(): VeggieKind {
    if (this.activeMode === 'endless') {
      const unlockedPoolCount = Math.min(ALL_VEGGIE_KINDS.length, 2 + this.wave);
      return ALL_VEGGIE_KINDS[Math.floor(Math.random() * unlockedPoolCount)];
    }
    // Let the first encounter teach this stage's fighter in isolation.
    if (this.trailLeg > 0 && this.activeLevel.mixKinds?.length && Math.random() < .35) {
      return this.activeLevel.mixKinds[
        Math.floor(Math.random() * this.activeLevel.mixKinds.length)
      ];
    }
    return this.activeLevel.enemyKind;
  }

  private enterFromSide(kind: VeggieKind, isBoss: boolean, side: 1 | -1, hpScale: number): EnemyEntity {
    const arena = this.arena!;
    const size = isBoss ? VEGGIES[kind].bossScale : VEGGIES[kind].scale;
    // Start beyond the actual viewport, even when the arena wall or a closed
    // trail gate is visible. Leave room for the whole sprite and its shadow.
    const x = this.camera.position.x + side * (this.camera.right + 1.4 * size + .6 + Math.random());
    const rear = arena.backZ(x);
    const lane = (this.spawnedCount * .618034 + Math.random() * .12) % 1;
    const z = isBoss ? Math.max(rear, this.player!.z) : rear + 1 + lane * (arena.bounds.maxZ - rear - 2);
    const enemy = this.createEnemyEntity(kind, x, z, isBoss, hpScale);
    enemy.facing = side === 1 ? -1 : 1;
    enemy.state = 'entering';
    this.poseEnemy(enemy, 0);
    this.enemies.push(enemy);
    return enemy;
  }

  private spawnRegularEnemy(): void {
    const endlessScale = this.activeMode === 'endless' ? 1 + (this.wave - 1) * 0.14 : 1;
    this.enterFromSide(this.pickEnemyKind(), false, this.spawnedCount % 2 === 0 ? 1 : -1, endlessScale);
    this.spawnedCount++;
  }

  private spawnBoss(kind: VeggieKind): void {
    const stats = VEGGIES[kind];
    const endlessScale = this.activeMode === 'endless' ? 0.8 + this.wave * 0.18 : 1;
    const boss = this.enterFromSide(kind, true, this.wave % 2 ? 1 : -1, endlessScale);
    this.bossSpawned = true;
    this.bossEntity = boss;
    this.bossFight = new BossFight(boss, this.arena!, this.audio, this.vfx,
      (amount, knock) => this.damagePlayer(amount, knock), () => this.spawnRegularEnemy());

    this.audio.playSfx(fighterCue(kind, 'boss'), { pitchJitter: .02, gain: 1.1 });
    this.audio.playSfx(`vocals/boss-${kind}-call`);
    this.audio.playMusic(stageTrack(this.activeLevel.theme, true), true);

    this.showBanner(stats.bossName, '', 1.4);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.55);
  }

  private playTrailMusic(): void {
    this.audio.playMusic(stageTrack(this.activeLevel.theme), true);
    this.audio.prepareMix(stageTrack(this.activeLevel.theme, true));
  }

  private spawnPickup(x: number, z: number, big: boolean): void {
    const kind = big ? 'popsicle' : 'butter';
    const mat = new THREE.MeshBasicMaterial({
      map: createPickupTexture(kind),
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), mat);
    mesh.position.set(x, 0.7, z);
    this.entitiesGroup.add(mesh);

    const shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.85, 0.4),
      new THREE.MeshBasicMaterial({
        map: this.shadowTexture,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      })
    );
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(x, 0.03, z);
    this.entitiesGroup.add(shadowMesh);

    this.pickups.push({
      id: this.nextEntityId++,
      kind,
      mesh,
      shadowMesh,
      x,
      z,
      healAmount: big ? 38 : 22,
      age: 0,
      maxAge: 14,
    });
  }

  private showBanner(text: string, subtext: string, duration = 2.6): void {
    this.bannerText = text;
    this.bannerSubtext = subtext;
    this.bannerTimer = duration;
  }

  private startLoop(): void {
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      const rawDt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;

      const inMenu = this.phase !== 'playing' && this.callbacks.getScreen();
      const inputState = this.input.pollFrame(rawDt, inMenu);

      if (this.phase === 'playing') {
        if (inputState.pausePressed) {
          this.setPaused(true);
          this.callbacks.onPauseRequested();
          return;
        }
        this.updatePlaying(rawDt, inputState);
      } else if (this.phase === 'showcase') {
        this.updateShowcase(rawDt);
      } else if (this.phase === 'celebrating') {
        this.updateCelebration(rawDt);
      } else if (this.phase === 'boss-ko' || this.phase === 'dying') {
        this.updateKnockout(rawDt);
      }

      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private updateShowcase(dt: number): void {
    this.elapsedSec += dt;
    this.arena?.update(dt, this.elapsedSec);
    if (this.player) {
      const bob = Math.abs(Math.sin(this.elapsedSec * 4.2)) * 0.28;
      this.player.group.position.set(this.player.x, bob, this.player.z);
      this.player.shadowMesh.position.set(this.player.x, 0.04, this.player.z);
      this.posePlayerWeapon(this.player, 0);
    }
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const hop = Math.abs(Math.sin(this.elapsedSec * 3.6 + i * 1.4)) * 0.35;
      e.group.position.set(e.x, hop, e.z);
      e.group.scale.x = e.facing;
      e.shadowMesh.position.set(e.x, 0.03, e.z);
    }
    this.camera.position.set(Math.sin(this.elapsedSec * .35) * .8, this.cameraHeight, CAMERA_Z);
  }

  private updateCelebration(dt: number): void {
    if (this.film) {
      if (!this.film.update(dt, false)) return;
      this.film.close();
      this.film = null;
    }
    this.elapsedSec += dt;
    this.celebrateTimer -= dt;
    this.arena?.update(dt, this.elapsedSec);
    this.vfx.update(dt);

    if (this.player) {
      this.setPlayerMood('happy');
      if (this.activeLevel.isFinalWaterslide && this.arena?.waterslideSplashPos) {
        // Joyfully bound toward the waterslide splash pool!
        const target = this.arena.waterslideSplashPos;
        this.player.x += (target.x - this.player.x) * Math.min(1, dt * 1.8);
        this.player.z += (target.z + 2.2 - this.player.z) * Math.min(1, dt * 1.8);
      }
      const hop = Math.abs(Math.sin(this.elapsedSec * 7.5)) * 1.45;
      this.player.group.position.set(this.player.x, hop, this.player.z);
      this.player.group.rotation.z = Math.sin(this.elapsedSec * 12) * 0.14;
      this.player.shadowMesh.position.set(this.player.x, 0.04, this.player.z);
      if (Math.random() < dt * 3.5) {
        this.vfx.spawnConfettiBurst(this.player.x, 1.5, this.player.z, 12);
      }
      this.updateCamera(dt);
    }

    if (this.celebrateTimer <= 0 && this.pendingSummary) {
      const summary = this.pendingSummary;
      this.pendingSummary = null;
      this.phase = 'ended';
      this.callbacks.onRunComplete(summary);
      this.container.parentElement?.classList.remove('showing-ko');
    }
  }

  private beginKnockout(phase: 'dying' | 'boss-ko'): void {
    this.audio.resetVocals();
    this.mobShots.clear();
    for (const e of this.enemies) {
      if (e.telegraphMesh) e.telegraphMesh.visible = false;
      // Survivors in Endless must give a fresh warning after the cutaway.
      if (phase === 'boss-ko' && this.activeMode === 'endless' && !e.isBoss &&
          (e.state === 'windup' || e.state === 'attack')) {
        e.aim = null;
        e.state = 'chase';
        e.attackTimer = e.attackCooldown;
      }
    }
    this.phase = phase;
    this.hitStopTimer = 0;
    this.shakeIntensity = .38;
    this.bannerText = this.bannerSubtext = null;
    this.bannerTimer = 0;
    this.container.parentElement?.classList.add('showing-ko');
    this.audio.stopMusic();
    this.emitHud();
  }

  private updateKnockout(dt: number): void {
    const knockout = this.knockout;
    if (!knockout) return;
    const finished = knockout.update(dt, this.vfx, this.audio);
    if (this.phase === 'boss-ko' && this.player && this.player.y > 0) {
      const p = this.player;
      p.vy -= GRAVITY * dt;
      p.y = Math.max(0, p.y + p.vy * dt);
      p.group.position.set(p.x, p.y, p.z);
      p.shadowMesh.scale.setScalar(Math.max(.45, 1 - p.y * .11));
      if (p.y === 0) p.vy = 0;
    }
    this.arena?.update(dt, this.elapsedSec);
    this.vfx.update(dt);
    this.updateCamera(dt, knockout.actor.x);
    // Finish any minions already knocked out. The surviving crowd cannot
    // attack, spawn or collect a hit while the camera is on the final blow.
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      if (!enemy.isBoss && enemy.state === 'dying') this.updateFallingMob(enemy, i, dt);
    }
    if (!finished) return;
    this.knockout = null;

    if (this.phase === 'dying') {
      const summary = this.pendingSummary!;
      this.pendingSummary = null;
      this.phase = 'ended';
      this.callbacks.onRunComplete(summary);
      this.container.parentElement?.classList.remove('showing-ko');
      return;
    }

    const boss = this.bossEntity!;
    this.removeEnemyMeshes(boss);
    this.enemies.splice(this.enemies.indexOf(boss), 1);
    this.bossEntity = null;
    if (this.activeMode === 'endless') {
      this.kills += 5;
      this.wave++;
      this.audio.preloadFighter(ALL_VEGGIE_KINDS[(this.wave - 1) % ALL_VEGGIE_KINDS.length], true);
      this.bossSpawned = false;
      this.spawnPickup(boss.x, boss.z, true);
      this.phase = 'playing';
      this.container.parentElement?.classList.remove('showing-ko');
      this.showBanner(`WAVE ${this.wave}!`, 'Giant Veggie defeated! Grab the popsicle!', 2.8);
      this.playTrailMusic();
    } else {
      this.phase = 'celebrating';
      this.celebrateTimer = 1.1;
      this.audio.playMusic('victory_fanfare', false);
      if (this.pendingSummary?.newlyUnlockedWeapon) this.audio.playSfx('weapon_unlock');
      this.vfx.spawnConfettiBurst(boss.x, 1.2, boss.z, 25);
      if (this.player) {
        this.player.bodyMesh.visible = true;
        this.player.bodyMesh.rotation.z = 0;
        this.player.group.scale.set(this.player.facing, 1, 1);
        this.player.shieldMesh.visible = this.player.angerRingMesh.visible = false;
      }
      if (this.activeLevel.isFinalWaterslide) this.film = new StageFilm(this.container, this.activeLevel, this.audio, true);
    }
    this.emitHud();
  }

  private updatePlaying(dt: number, input: InputState): void {
    if (this.film) {
      if (this.film.update(dt, input.jumpPressed || input.lightAttackPressed)) {
        this.film.close();
        this.film = null;
      }
      return;
    }
    // Read aim before starting a swing or testing a hit. A hit-stop holds
    // the swing clock, but the player can already turn the held pose around.
    const p = this.player;
    if (p && p.dodgeTimer <= 0 && Math.abs(input.moveX) > .12) {
      p.facing = input.moveX > 0 ? 1 : -1;
      p.group.scale.x = p.facing * Math.abs(p.group.scale.x);
    }
    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      this.updateCamera(dt);
      return;
    }

    this.elapsedSec += dt;
    this.arena?.update(dt, this.elapsedSec);

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
        this.bannerSubtext = null;
      }
    }

    if (this.comboDecayTimer > 0) {
      this.comboDecayTimer -= dt;
      if (this.comboDecayTimer <= 0) {
        this.combo = 0;
      }
    }

    this.updatePlayer(dt, input);
    if (this.phase !== 'playing') return;
    this.updateSpawning(dt);
    this.updateEnemies(dt);
    if (this.phase === 'playing' && this.player && this.arena)
      this.mobShots.update(dt, this.player, this.arena, (damage, knock) => this.damagePlayer(damage, knock));
    if (this.phase !== 'playing') return;
    this.updatePickups(dt);
    this.vfx.update(dt);
    this.updateCamera(dt);

    this.hudThrottle -= dt;
    if (this.hudThrottle <= 0) {
      this.hudThrottle = 0.05;
      this.emitHud();
    }
  }

  private setPlayerMood(mood: PotatoMood): void {
    if (!this.player || this.player.mood === mood) return;
    this.player.mood = mood;
    const mat = this.player.bodyMesh.material as THREE.MeshBasicMaterial;
    mat.map = createPotatoTexture(mood);
    mat.needsUpdate = true;
  }

  private updatePlayer(dt: number, input: InputState): void {
    const p = this.player;
    if (!p) return;
    const weapon = WEAPONS[this.activeWeaponId];
    const bounds = this.arena?.bounds ?? { minX: -12, maxX: 12, minZ: -5.5, maxZ: 5.5 };

    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    p.dodgeCooldown = Math.max(0, p.dodgeCooldown - dt);
    const rechargeTime = Math.max(0, dt - p.staminaDelay);
    p.staminaDelay = Math.max(0, p.staminaDelay - dt);
    p.stamina = Math.min(MAX_STAMINA, p.stamina + rechargeTime * STAMINA_PER_SECOND);
    p.comboResetTimer = Math.max(0, p.comboResetTimer - dt);
    if (p.comboResetTimer <= 0) p.comboStep = 0;

    // 1. POTATO EXPLOSION super power!
    if (input.explosionPressed && p.anger >= 100 && p.attackType !== 'explosion') {
      this.triggerPotatoExplosion();
      return;
    }

    // 2. Dodge roll
    if (input.dodgePressed && p.dodgeCooldown <= 0 && p.dodgeTimer <= 0 && p.attackType !== 'explosion') {
      p.dodgeTimer = 0.24;
      p.dodgeCooldown = 0.62;
      p.invulnTimer = Math.max(p.invulnTimer, 0.3);
      p.attackTimer = 0;
      p.attackType = 'none';
      const dirX = Math.abs(input.moveX) > 0.1 || Math.abs(input.moveZ) > 0.1 ? input.moveX : p.facing;
      const dirZ = Math.abs(input.moveX) > 0.1 || Math.abs(input.moveZ) > 0.1 ? input.moveZ : 0;
      const mag = Math.hypot(dirX, dirZ) || 1;
      p.vx = (dirX / mag) * 14.5;
      p.vz = (dirZ / mag) * 10.5;
      this.audio.playSfx('dodge', { pitchJitter: 0.1 });
      this.vfx.spawnHitBurst(p.x, p.y, p.z, '#f5ebe0', 5);
    }

    // 3. Shield block
    p.blocking =
      input.blockHeld && p.dodgeTimer <= 0 && p.attackTimer <= 0 && p.y <= 0.05;
    p.shieldMesh.visible = p.blocking;

    // 4. Jump
    if (input.jumpPressed && p.y <= 0.05 && p.dodgeTimer <= 0) {
      p.vy = PLAYER_JUMP_VY;
      this.audio.playSfx('jump', { pitchJitter: 0.08 });
    }

    // 5. Light & Heavy Attacks (Castle Crashers combos!)
    if (p.attackTimer <= 0 && p.dodgeTimer <= 0 && !p.blocking) {
      if (input.heavyAttackPressed && p.stamina >= HEAVY_COST) {
        this.startPlayerAttack('heavy');
      } else if (input.lightAttackPressed) {
        this.startPlayerAttack('light');
      }
    }

    // 6. Movement
    if (p.dodgeTimer > 0) {
      p.dodgeTimer -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.bodyMesh.rotation.z = -p.facing * (p.dodgeTimer / 0.24) * Math.PI * 2;
    } else {
      p.bodyMesh.rotation.z = 0;
      const speedMul = p.blocking ? 0.42 : p.attackTimer > 0 ? 0.55 : 1.0;
      const moveX = input.moveX * PLAYER_SPEED * speedMul;
      const moveZ = input.moveZ * PLAYER_SPEED * 0.78 * speedMul;

      p.x += (moveX + p.vx) * dt;
      p.z += (moveZ + p.vz) * dt;
      p.vx *= Math.pow(0.015, dt);
      p.vz *= Math.pow(0.015, dt);

      const moving = Math.hypot(moveX, moveZ) > 0.4;
      if (moving && p.y <= 0.05) {
        p.walkPhase += dt * 15;
      } else {
        p.walkPhase = 0;
      }
    }

    // Gravity
    p.vy -= GRAVITY * dt;
    p.y += p.vy * dt;
    if (p.y < 0) {
      p.y = 0;
      p.vy = 0;
    }

    // Clamp to arena bounds
    const left = this.heldCameraX === null ? bounds.minX :
      Math.max(bounds.minX, this.heldCameraX - this.camera.right + TRAIL.edgeInset);
    p.x = Math.max(left, Math.min(bounds.maxX, p.x));
    p.z = Math.max(this.arena?.backZ(p.x) ?? bounds.minZ, Math.min(bounds.maxZ, p.z));

    // Active attack tick
    if (p.attackTimer > 0) {
      p.attackTimer -= dt;
      const progress = 1 - Math.max(0, p.attackTimer) / Math.max(0.01, p.attackDuration);
      this.animateAndResolvePlayerAttack(progress, weapon);
      if (this.phase !== 'playing') return;
      if (p.attackTimer <= 0) {
        p.attackType = 'none';
      }
    }

    // Mood & Anger Steam visuals
    if (p.hurtTimer > 0) {
      this.setPlayerMood('hurt');
    } else if (p.anger >= 100) {
      this.setPlayerMood('furious');
    } else if (p.anger >= 45) {
      this.setPlayerMood('angry');
    } else {
      this.setPlayerMood('grumpy');
    }

    if (p.anger >= 65) {
      p.steamTimer -= dt;
      if (p.steamTimer <= 0) {
        p.steamTimer = p.anger >= 100 ? 0.14 : 0.34;
        this.vfx.spawnSteamPuff(p.x, p.y, p.z, p.anger >= 100 ? '#ff3b30' : '#ff9f1c');
      }
    }

    // Anger aura ring under Potato
    const ringMat = p.angerRingMesh.material as THREE.MeshBasicMaterial;
    if (p.anger >= 100) {
      const pulse = 1 + Math.sin(this.elapsedSec * 12) * 0.18;
      p.angerRingMesh.scale.set(pulse * 1.15, pulse * 1.15, 1);
      ringMat.opacity = 0.72 + Math.sin(this.elapsedSec * 12) * 0.2;
      p.angerRingMesh.rotation.z += dt * 3.5;
    } else if (p.anger >= 50) {
      ringMat.opacity = ((p.anger - 50) / 50) * 0.3;
    } else {
      ringMat.opacity = 0;
    }
    p.angerRingMesh.position.set(p.x, 0.06, p.z);

    const walkBob = p.y <= 0.05 ? Math.abs(Math.sin(p.walkPhase)) * 0.14 : 0;
    const walkTilt = p.y <= 0.05 ? Math.sin(p.walkPhase) * 0.08 : 0;
    const stretchY = p.y > 0.1 ? 1.08 : 1 - walkBob * 0.25;
    const stretchX = 1 / Math.sqrt(stretchY);
    const swing = p.attackTimer > 0 ? Math.sin((1 - p.attackTimer / p.attackDuration) * Math.PI * 2 - .8) : 0;
    const lean = p.hurtTimer > 0 ? -.16 : p.blocking ? -.09 : swing * .17 + Math.sin(p.walkPhase) * .04;
    (p.bodyMesh.geometry as PaperPuppet).pose(Math.sin(p.walkPhase), lean, p.y > .1 ? .10 : 0);
    this.posePlayerWeapon(p, lean);

    p.group.position.set(p.x, p.y + walkBob, p.z);
    p.group.scale.set(p.facing * stretchX, stretchY, 1);
    if (p.dodgeTimer <= 0) {
      p.group.rotation.z = walkTilt;
    }

    // Invulnerability blink
    p.bodyMesh.visible = p.invulnTimer <= 0 || Math.floor(p.invulnTimer * 18) % 2 === 0;

    // Shadow shrinks smoothly as you jump!
    const shadowScale = Math.max(0.45, 1 - p.y * 0.11);
    p.shadowMesh.position.set(p.x, 0.04, p.z);
    p.shadowMesh.scale.setScalar(shadowScale);
  }

  private posePlayerWeapon(p: PlayerEntity, lean: number): void {
    const progress = p.attackTimer > 0 ? 1 - p.attackTimer / p.attackDuration : 0;
    const pose = weaponPose(p.attackType, WEAPONS[this.activeWeaponId].heavyStyle, progress,
      p.comboStep, Math.sin(this.elapsedSec * 5.5), p.blocking, lean);
    const segment = (mesh: THREE.Mesh, from: Point, to: Point, z: number) => {
      const dx = to.x - from.x, dy = to.y - from.y;
      mesh.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, z);
      mesh.rotation.z = Math.atan2(dy, dx);
      mesh.scale.set(Math.hypot(dx, dy) + .10, .20, 1);
    };
    segment(p.upperArm, pose.shoulder, pose.elbow, .07);
    segment(p.forearm, pose.elbow, pose.hand, .10);
    p.weaponPivot.position.set(pose.hand.x, pose.hand.y, .14);
    p.weaponPivot.rotation.z = pose.angle;
  }

  private startPlayerAttack(type: 'light' | 'heavy'): void {
    const p = this.player;
    if (!p) return;
    if (type === 'heavy' && p.stamina < HEAVY_COST) return;
    const weapon = WEAPONS[this.activeWeaponId];

    p.attackType = type;
    p.swingHitSet.clear();

    if (type === 'light') {
      p.comboStep = (p.comboStep % 3) + 1;
      p.comboResetTimer = 0.72;
      p.attackDuration = 0.28 / weapon.speed;
      p.attackTimer = p.attackDuration;
      p.vx += p.facing * 2.4;
      this.audio.playSfx('swing_light', { pitchJitter: 0.14 });
      if (p.comboStep === 3) this.audio.playSfx('vocals/potato-effort');
      this.vfx.spawnSlash(0, 0, 0, 1, weapon.accentColor, weapon.range * 1.05, false, p.group);
    } else {
      p.comboStep = 0;
      p.attackDuration = 0.70 / weapon.speed;
      p.attackTimer = p.attackDuration;
      p.stamina -= HEAVY_COST;
      p.staminaDelay = p.attackDuration + .18;
      p.heavyReleased = false;
    }
  }

  private releaseHeavy(p: PlayerEntity, weapon: (typeof WEAPONS)[WeaponId]): void {
    p.heavyReleased = true;
    this.audio.playSfx('swing_heavy', { pitchJitter: 0.08 });
    if (weapon.heavyStyle === 'thrust') {
      p.vx = p.facing * 12.5;
      this.vfx.spawnSlash(.5, 0, 0, 1, '#5bc0eb', 3.1, false, p.group);
    } else if (weapon.heavyStyle === 'whirlwind') {
      this.vfx.spawnSlash(p.x, p.y, p.z, p.facing, '#e63946', 3.6, true);
    } else if (weapon.heavyStyle === 'quake') {
      this.vfx.spawnShockwaveRing(p.x + p.facing * 0.9, p.z, '#ffbe0b', 0.5, 4.4, 0.42);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.42);
    } else {
      p.vx += p.facing * 4.5;
      this.vfx.spawnSlash(0, 0, 0, 1, weapon.accentColor, weapon.range * 1.35, false, p.group);
    }
  }

  private animateAndResolvePlayerAttack(progress: number, weapon: (typeof WEAPONS)[WeaponId]): void {
    const p = this.player;
    if (!p || (p.attackType !== 'light' && p.attackType !== 'heavy')) return;

    if (p.attackType === 'heavy') {
      if (progress < HEAVY_RELEASE) return;
      if (!p.heavyReleased) this.releaseHeavy(p, weapon);
    }

    // Active hit window
    if (progress < .22 || progress > (p.attackType === 'heavy' ? .68 : .78)) return;

    const isHeavy = p.attackType === 'heavy';
    const isFull360 = isHeavy && (weapon.heavyStyle === 'whirlwind' || weapon.heavyStyle === 'quake');
    const reach = isHeavy ? weapon.range * (weapon.heavyStyle === 'quake' ? 1.55 : 1.28) : weapon.range;
    const zDepth = isHeavy ? 1.95 : 1.05;

    for (const enemy of this.enemies) {
      if (!this.isCombatTarget(enemy) || p.swingHitSet.has(enemy.id)) continue;
      if (p.y > enemy.y + enemy.scale * 1.6 || enemy.y > p.y + 2) continue;

      const dx = enemy.x - p.x;
      const dz = enemy.z - p.z;
      const dist = Math.hypot(dx, dz * 1.15);

      const inFront = isFull360 || dx * p.facing >= -.18;
      if (inFront && dist <= reach + enemy.scale * 0.55 && Math.abs(dz) <= zDepth + enemy.scale * 0.35) {
        p.swingHitSet.add(enemy.id);
        const comboMul = !isHeavy && p.comboStep === 3 ? 1.35 : 1.0;
        const dmg = Math.round((isHeavy ? weapon.heavyDamage : weapon.damage) * comboMul);
        const kb = weapon.knockback * (isHeavy ? 1.55 : p.comboStep === 3 ? 1.25 : 0.85);
        const stun = isHeavy ? weapon.stunDuration : p.comboStep === 3 ? 0.35 : 0.18;
        const launchY =
          isHeavy && weapon.heavyStyle === 'homerun'
            ? 8.5
            : p.y > 0.3 || p.comboStep === 3
              ? 5.2
              : 2.2;

        this.damageEnemy(enemy, dmg, Math.sign(dx || p.facing) * kb, launchY, (dz / (Math.abs(dz) + 1)) * 2.5, stun, isHeavy);
      }
    }
  }

  private triggerPotatoExplosion(): void {
    const p = this.player;
    if (!p) return;

    p.anger = 0;
    p.angerWasFull = false;
    p.invulnTimer = 1.35;
    p.attackType = 'explosion';
    p.attackDuration = 0.55;
    p.attackTimer = 0.55;

    this.hitStopTimer = 0.11;
    this.shakeIntensity = 1.0;

    this.audio.playSfx('potato_explosion', { pitchJitter: 0.03, gain: 1.25 });
    this.vfx.spawnPotatoExplosion(p.x, p.y, p.z);

    // Finish wounded enemies and make room; a healthy pack survives the blast.
    for (const enemy of this.enemies) {
      if (!this.isCombatTarget(enemy)) continue;
      const dx = enemy.x - p.x;
      const dz = enemy.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= BLAST_RADIUS) {
        const dirX = dx === 0 ? p.facing : dx / (dist || 1);
        const dirZ = dz / (dist || 1);
        const dmg = blastDamage(enemy.maxHp, enemy.isBoss, dist);
        this.damageEnemy(enemy, dmg, dirX * 14, 9.5, dirZ * 8, enemy.isBoss ? 2.0 : 1.0, true, true);
      }
    }

    this.emitHud();
  }

  private isCombatTarget(e: EnemyEntity): boolean {
    if (e.state !== 'entering') return e.state !== 'dying';
    const bounds = this.arena!.bounds;
    return e.x >= bounds.minX && e.x <= bounds.maxX && Math.abs(e.x - this.camera.position.x) <= this.camera.right;
  }

  private damageEnemy(
    enemy: EnemyEntity,
    dmg: number,
    kbX: number,
    launchY: number,
    kbZ: number,
    stunSec: number,
    isHeavy: boolean,
    fromExplosion = false
  ): void {
    if (this.phase !== 'playing' || enemy.state === 'dying') return;
    if (!enemy.isBoss && enemy.kind === 'eggplant' && enemy.state === 'windup' && !isHeavy && !fromExplosion &&
        this.player && (this.player.x - enemy.x) * enemy.facing > 0) {
      this.audio.playSfx('shield_block', { gain: .65 });
      this.vfx.spawnHitBurst(enemy.x, 1, enemy.z, '#cce7ef', 5);
      return;
    }
    if (enemy.isBoss && enemy.state === 'recover') dmg = Math.round(dmg * 1.2);
    if (enemy.isBoss && this.bossFight?.move === 'counter' && enemy.state === 'windup' && !isHeavy &&
        this.player && (this.player.x - enemy.x) * enemy.facing > 0) {
      dmg = Math.max(1, Math.round(dmg * .3));
      this.audio.playSfx('shield_block');
      this.vfx.spawnHitBurst(enemy.x, 1, enemy.z, '#b8eaff', 5);
    }
    enemy.hp = Math.max(0, enemy.hp - dmg);
    enemy.hurtFlash = 0.18;
    if (!enemy.isBoss && !fromExplosion) this.audio.playSfx(`vocals/mob-${enemy.kind}-hurt`);

    const resist = enemy.isBoss ? 0.14 : .86;
    // A non-staggering hit must not steer an armored boss off its marked lane.
    if (!enemy.isBoss || enemy.state !== 'charge' || fromExplosion) {
      enemy.vx = kbX * resist;
      enemy.vz = kbZ * resist;
    }
    if (!enemy.isBoss || fromExplosion) {
      enemy.vy = Math.max(enemy.vy, launchY * resist);
    }

    // Bosses have real super-armor during attacks so they can't be effortlessly stun-locked!
    // Only Potato Explosion (or heavy mace/hammer stun while chasing) briefly staggers a boss.
    const canStunBoss =
      fromExplosion ||
      (stunSec >= 1.2 && enemy.state === 'chase');

    if (!enemy.isBoss || canStunBoss) {
      if (enemy.isBoss) this.bossFight?.interrupt();
      const remainingStun = enemy.state === 'stunned' ? enemy.stateTimer : 0;
      enemy.state = 'stunned';
      enemy.stateTimer = Math.max(remainingStun, stunSec * (enemy.isBoss ? .45 : .94));
      if (enemy.telegraphMesh) enemy.telegraphMesh.visible = false;
    }

    enemy.healthBar?.setHealth(enemy.hp, enemy.maxHp);

    // Combo & Juice
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboDecayTimer = 2.6;

    const weapon = WEAPONS[this.activeWeaponId];
    if (!fromExplosion) {
      this.audio.playSfx(isHeavy ? 'hit_heavy' : weapon.hitSound, { pitchJitter: 0.12 });
      this.hitStopTimer = Math.max(this.hitStopTimer, isHeavy ? 0.048 : 0.024);
      this.shakeIntensity = Math.max(this.shakeIntensity, isHeavy ? 0.35 : 0.14);
    }

    const vegColor = VEGGIES[enemy.kind].primaryColor;
    this.vfx.spawnHitBurst(enemy.x, enemy.y, enemy.z, vegColor, isHeavy ? 14 : 7);

    const words = isHeavy ? ['MASHED!', 'BONK!', 'SMASH!', 'CRUNCH!'] : ['POW!', 'WHACK!', 'ZAP!'];
    if (isHeavy || this.combo % 4 === 0) {
      this.vfx.spawnComicPop(
        enemy.x,
        enemy.y + enemy.scale * 0.5,
        enemy.z,
        words[Math.floor(Math.random() * words.length)],
        isHeavy ? '#ffbe0b' : '#ff595e',
        isHeavy ? 1.85 : 1.35
      );
    }

    // Tiny anger trickle on big combos (main anger still comes from taking damage!)
    if (this.player && isHeavy && !fromExplosion) {
      this.addPlayerAnger(2);
    }

    if (enemy.hp <= 0) {
      this.killEnemy(enemy, Math.sign(kbX));
    }
  }

  private killEnemy(enemy: EnemyEntity, hitDirection = 0): void {
    if (enemy.state === 'dying') return;
    enemy.hp = 0;
    enemy.state = 'dying';
    enemy.stateTimer = 0.42;
    if (enemy.healthBar) enemy.healthBar.visible = false;
    if (enemy.telegraphMesh) enemy.telegraphMesh.visible = false;

    if (enemy.isBoss) {
      const away = Math.sign(enemy.x - (this.player?.x ?? enemy.x));
      this.onBossDefeated(enemy, hitDirection || away || -enemy.facing);
      return;
    }
    this.audio.playSfx(fighterCue(enemy.kind, 'out'), { gain: .82 });
    this.vfx.spawnHitBurst(enemy.x, enemy.y, enemy.z, VEGGIES[enemy.kind].primaryColor, 14);
    this.vfx.spawnComicPop(
      enemy.x,
      enemy.y + 0.8,
      enemy.z,
      'SPLAT!',
      '#8ac926',
      1.55
    );

    this.kills++;
    const hpRatio = this.player ? this.player.hp / this.player.maxHp : 1;
    const dropChance = hpRatio < 0.55 ? 0.25 : hpRatio < 0.8 ? 0.11 : 0.05;
    if (Math.random() < dropChance) {
      this.spawnPickup(enemy.x, enemy.z, hpRatio < 0.45 && Math.random() < 0.45);
    }
  }

  private onBossDefeated(boss: EnemyEntity, direction: number): void {
    this.bossFight?.dispose();
    this.bossFight = null;
    const stats = VEGGIES[boss.kind];
    const mat = boss.bodyMesh.material as THREE.MeshBasicMaterial;
    mat.map = createVeggieTexture(boss.kind, true, 'hurt');
    mat.color.setHex(0xffffff);
    this.knockout = new Knockout(boss, {
      kind: 'boss', outSound: fighterCue(boss.kind, 'out'),
      rolls: ['onion', 'sprout', 'radish', 'turnip'].includes(boss.kind),
      color: stats.primaryColor,
      accent: stats.accentColor,
    }, direction, this.arena!);
    const p = this.player;
    if (p) {
      p.attackType = 'none';
      p.blocking = false;
      p.attackTimer = p.dodgeTimer = p.vx = p.vz = 0;
      p.vy = Math.min(0, p.vy);
      p.bodyMesh.visible = true;
      p.shieldMesh.visible = false;
      p.bodyMesh.rotation.z = p.group.rotation.z = 0;
      p.facing = boss.x >= p.x ? 1 : -1;
      p.group.scale.set(p.facing, 1, 1);
      (p.bodyMesh.geometry as PaperPuppet).pose(0, 0, 0);
      this.posePlayerWeapon(p, 0);
    }
    this.beginKnockout('boss-ko');
    if (this.activeMode === 'endless') return;

    // Campaign Level Victory!
    const { newlyUnlockedLevel, newlyUnlockedWeapon } = this.save.recordCampaignVictory(
      this.activeLevel.id,
      this.activeLevel.unlocksWeapon
    );

    // Clear any remaining minions
    for (const e of this.enemies) {
      if (e.id !== boss.id && e.state !== 'dying') {
        e.state = 'dying';
        e.stateTimer = 0.3;
        if (e.healthBar) e.healthBar.visible = false;
      }
    }

    const isFinale = Boolean(this.activeLevel.isFinalWaterslide);

    this.pendingSummary = {
      won: true,
      mode: 'campaign',
      trailLeg: this.trailLeg,
      levelId: this.activeLevel.id,
      levelName: this.activeLevel.name,
      kills: this.kills + 1,
      wave: 1,
      maxCombo: this.maxCombo,
      elapsedSec: this.elapsedSec,
      newlyUnlockedWeapon,
      newlyUnlockedLevel,
      isFinalWaterslideVictory: isFinale,
      isNewEndlessRecord: false,
    };
  }

  private damagePlayer(amount: number, knockX: number): void {
    const p = this.player;
    if (!p || this.phase !== 'playing' || p.invulnTimer > 0) return;

    if (p.blocking) {
      const reduced = Math.max(2, Math.round(amount * 0.25));
      p.hp = Math.max(1, p.hp - reduced);
      p.vx = knockX * 0.4;
      p.invulnTimer = 0.32;
      this.addPlayerAnger(12);
      this.audio.playSfx('shield_block', { pitchJitter: 0.1 });
      this.vfx.spawnComicPop(p.x, p.y + 0.5, p.z, 'CLANG!', '#5bc0eb', 1.3);
      return;
    }

    p.hp = Math.max(0, p.hp - amount);
    p.hurtTimer = 0.35;
    p.invulnTimer = 0.72;
    p.vx = knockX;
    p.vy = Math.max(p.vy, 3.8);
    this.combo = 0;

    if (p.hp <= 0) {
      this.onPlayerDefeated();
      return;
    }

    // Taking damage fills the Anger Meter! (~3-4 solid hits fills it to 100%)
    this.addPlayerAnger(Math.round(22 + amount * 0.95));

    this.audio.playSfx('player_hurt', { pitchJitter: 0.1 });
    this.audio.playSfx('vocals/potato-hurt');
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.36);
    this.vfx.spawnHitBurst(p.x, p.y, p.z, '#d4a373', 8);
  }

  private addPlayerAnger(amount: number): void {
    const p = this.player;
    if (!p) return;
    p.anger = Math.min(100, p.anger + amount);
    if (p.anger >= 100 && !p.angerWasFull) {
      p.angerWasFull = true;
      this.audio.playSfx('anger_full', { pitchJitter: 0 });
      this.vfx.spawnComicPop(p.x, p.y + 1.2, p.z, 'MAX ANGER!', '#ff3b30', 2.1);
    }
  }

  private onPlayerDefeated(): void {
    const p = this.player;
    if (!p || this.phase !== 'playing') return;
    this.bossFight?.interrupt();

    const isRecord =
      this.activeMode === 'endless' ? this.save.recordEndlessRun(this.kills, this.wave) : false;

    p.hp = 0;
    p.blocking = false;
    p.shieldMesh.visible = p.angerRingMesh.visible = false;
    p.attackTimer = p.invulnTimer = p.dodgeTimer = 0;
    p.attackType = 'none';
    this.setPlayerMood('hurt');
    this.knockout = new Knockout(p, {
      kind: 'hero', weapon: p.weaponMesh, setMood: mood => this.setPlayerMood(mood),
    }, Math.sign(p.vx) || -p.facing, this.arena!);
    this.posePlayerWeapon(p, 0); // The detached tool falls; the empty hand relaxes.
    this.beginKnockout('dying');
    this.audio.playSfx('player_ko', { pitchJitter: 0.02, gain: 1.25 });
    this.audio.playSfx('vocals/potato-ko');

    this.pendingSummary = {
      won: false,
      mode: this.activeMode,
      trailLeg: this.trailLeg,
      levelId: this.activeLevel.id,
      levelName: this.activeLevel.name,
      kills: this.kills,
      wave: this.wave,
      maxCombo: this.maxCombo,
      elapsedSec: this.elapsedSec,
      newlyUnlockedWeapon: null,
      newlyUnlockedLevel: null,
      isFinalWaterslideVictory: false,
      isNewEndlessRecord: isRecord,
    };
  }

  private updateSpawning(dt: number): void {
    const aliveNonBoss = this.enemies.filter((e) => !e.isBoss && e.state !== 'dying').length;

    if (this.activeMode === 'campaign') {
      if (!this.bossSpawned) {
        const target = encounterTarget(this.activeLevel.killTarget, this.trailLeg);
        if (this.spawnedCount === 0) {
          if (this.heldCameraX !== null) {
            for (let i = 0; i < Math.min(4, target); i++) this.spawnRegularEnemy();
          }
          return;
        }
        if (this.kills >= target) {
          if (this.openGates === this.trailLeg) {
            this.arena?.openGate(this.trailLeg);
            this.openGates++;
            this.heldCameraX = null;
            this.audio.playSfx('ui_select', { gain: .65 });
          }
          if (this.player && this.player.x >= TRAIL.arrivals[this.trailLeg]) {
            if (this.trailLeg === 2) {
              this.spawnBoss(this.activeLevel.enemyKind);
            } else if (canFrameEncounter(this.player.x, this.camera.right, this.trailLeg + 1)) {
              this.trailLeg++;
              for (let i = 0; i < 3; i++) this.spawnRegularEnemy();
              this.spawnTimer = this.activeLevel.spawnInterval;
            }
          }
          return;
        }
        const remainingToSpawn = target - this.spawnedCount;
        if (remainingToSpawn > 0 && aliveNonBoss < this.activeLevel.maxConcurrent) {
          this.spawnTimer -= dt;
          if (this.spawnTimer <= 0) {
            this.spawnRegularEnemy();
            this.spawnTimer = this.activeLevel.spawnInterval * (0.75 + Math.random() * 0.45);
          }
        }
      }
    } else {
      // Endless mode: every 20 kills summons a Giant Veggie Mini-Boss!
      const bossThreshold = this.wave * 20;
      if (!this.bossSpawned && this.kills >= bossThreshold) {
        const bossKind = ALL_VEGGIE_KINDS[(this.wave - 1) % ALL_VEGGIE_KINDS.length];
        this.spawnBoss(bossKind);
        return;
      }
      const maxSimultaneous = Math.min(15, 8 + this.wave);
      if (!this.bossSpawned && aliveNonBoss < maxSimultaneous) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawnRegularEnemy();
          this.spawnTimer = Math.max(.48, .95 - this.wave * .06);
        }
      }
    }
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    if (!p) return;
    const bounds = this.arena?.bounds ?? { minX: -12, maxX: 12, minZ: -5.5, maxZ: 5.5 };

    const attackLimit = this.activeLevel.id >= 5 || this.wave >= 3 ? 3 : 2;
    let engaged = this.enemies.filter(e => !e.isBoss && (e.state === 'windup' || e.state === 'attack' || e.state === 'charge')).length;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.phase !== 'playing') break;
      const e = this.enemies[i];

      if (e.state === 'dying') {
        this.updateFallingMob(e, i, dt);
        continue;
      }

      if (e.state === 'entering') {
        // Walk across the edge and into legal combat space before normal AI
        // clamps positions or aims an attack. Follow a scrolling/resized view.
        const insideEdge = this.camera.position.x - e.facing * Math.max(0, this.camera.right - 1.25 * e.scale);
        const target = Math.max(bounds.minX, Math.min(bounds.maxX, insideEdge));
        const remaining = Math.max(0, (target - e.x) * e.facing);
        const step = Math.min(remaining, dt * e.speed * 1.65);
        e.x += e.facing * step;
        e.z = Math.max(this.arena!.backZ(e.x), Math.min(bounds.maxZ, e.z));
        e.walkPhase += step * 3.2;
        if (step >= remaining) e.state = 'chase';
        this.poseEnemy(e, dt, this.arena!.entryHop(e.x, e.facing));
        continue;
      }

      if (e.isBoss) {
        this.bossFight?.update(dt, p, this.camera.position.x, this.camera.right);
        this.poseEnemy(e, dt);
        continue;
      }

      if ((e.y > 0 || e.vy !== 0) && !(e.kind === 'onion' && e.state === 'attack')) {
        e.vy -= GRAVITY * dt;
        e.y += e.vy * dt;
        if (e.y <= 0) e.y = e.vy = 0;
      }

      const dx = p.x - e.x;
      const dz = p.z - e.z;
      const dist = Math.hypot(dx, dz);

      if (e.state === 'stunned') {
        e.stateTimer -= dt;
        e.x += e.vx * dt;
        e.z += e.vz * dt;
        e.vx *= Math.pow(0.02, dt);
        e.vz *= Math.pow(0.02, dt);
        if (e.stateTimer <= 0) {
          e.state = 'chase';
        }
      } else if (e.state === 'windup') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = MOB[e.kind].action;
          e.telegraphMesh!.visible = e.kind === 'onion';
          if (e.kind !== 'onion') this.audio.playSfx(fighterCue(e.kind, 'strike'), { gain: .78 });
          if (e.kind === 'celery' || e.kind === 'pepper') {
            this.mobShots.fire(e.kind, e.aim!, e.damage, this.entitiesGroup);
          }
        }
      } else if (e.state === 'attack') {
        const aim = e.aim!, duration = MOB[e.kind].action;
        const before = 1 - e.stateTimer / duration;
        e.stateTimer = Math.max(0, e.stateTimer - dt);
        const t = 1 - e.stateTimer / duration;
        const previous = { x: e.x, z: e.z };
        const travel = mobTravel(e.kind, t, aim.distance);
        e.x = Math.max(bounds.minX, Math.min(bounds.maxX, aim.from.x + aim.ux * travel));
        e.z = Math.max(this.arena!.backZ(e.x), Math.min(bounds.maxZ, aim.from.z + aim.uz * travel));
        if ((e.kind === 'carrot' || e.kind === 'parsnip') && before < .20 && t >= .20) {
          this.vfx.spawnSlash(e.x, .05, e.z, e.facing, e.kind === 'carrot' ? '#ffc670' : '#aadfeb',
            e.kind === 'carrot' ? 2.35 : 1.95);
        }
        if (e.kind === 'onion') {
          e.y = 2.3 * Math.sin(Math.PI * Math.min(1, t / .85));
          if (before < .85 && t >= .85) {
            e.telegraphMesh!.visible = false;
            this.audio.playSfx(fighterCue('onion', 'strike'), { gain: .78 });
            this.vfx.spawnShockwaveRing(e.x, e.z, '#df92c9', .2, 1.55, .28);
          }
        }
        if (e.kind === 'broccoli' && before < .6 && t >= .6) {
          e.hasDealtHit = false;
          this.audio.playSfx(fighterCue('broccoli', 'strike'), { gain: .55 });
        }
        if (!e.hasDealtHit && mobStrike(e.kind, aim, previous, e, p, before, t)) {
          e.hasDealtHit = true;
          this.damagePlayer(e.damage, e.facing * (e.kind === 'turnip' ? 13 : e.kind === 'radish' ? 10 : 5));
        }
        if (e.stateTimer <= 0) {
          e.state = 'chase';
          e.attackTimer = e.attackCooldown * .95;
          e.aim = null;
          e.y = 0;
        }
      } else {
        // CHASE state
        e.facing = dx >= 0 ? 1 : -1;
        e.attackTimer -= dt;

        // Soft separation from other enemies so crowds spread cleanly like Castle Crashers!
        let sepX = 0;
        let sepZ = 0;
        for (const other of this.enemies) {
          if (other.id === e.id || other.state === 'dying') continue;
          const ox = e.x - other.x;
          const oz = e.z - other.z;
          const od = Math.hypot(ox, oz);
          const minSep = (e.scale + other.scale) * 0.62;
          if (od > 0.001 && od < minSep) {
            const push = (minSep - od) / minSep;
            sepX += (ox / od) * push * 3.2;
            sepZ += (oz / od) * push * 3.2;
          }
        }

        // Spread the mob around the belt. Recovering fighters peel out while
        // another pair closes from different lanes instead of forming a queue.
        const ready = engaged < attackLimit && e.attackTimer <= .18;
        const kit = MOB[e.kind];
        const radius = ready ? kit.stance : Math.max(kit.stance, 3.6 + (e.id % 3) * .55);
        const angle = e.id * 2.39996 + .35 * Math.sin(this.elapsedSec + e.id);
        const offsetX = ranged(e.kind) ? -e.facing * radius : Math.cos(angle) * radius;
        const offsetZ = e.kind === 'celery' ? Math.sin(angle) * 1.5 :
          e.kind === 'pepper' ? Math.sin(this.elapsedSec * 2 + angle) * 2.8 : Math.sin(angle) * radius;
        const sideRoom = Math.max(.5, this.camera.right - 1.1);
        const stayInShot = ranged(e.kind) || this.heldCameraX !== null;
        const flankX = stayInShot
          ? Math.max(this.camera.position.x - sideRoom, Math.min(this.camera.position.x + sideRoom, p.x + offsetX))
          : p.x + offsetX;
        const targetX = Math.max(bounds.minX, Math.min(bounds.maxX, flankX));
        const toX = targetX - e.x;
        const toZ = Math.max(this.arena?.backZ(targetX) ?? bounds.minZ, Math.min(bounds.maxZ, p.z + offsetZ)) - e.z;
        const toDist = Math.hypot(toX, toZ) || 1;

        const moveSpd = e.speed * (dist > 5.5 ? 1.35 : 1) * Math.min(1, toDist * 2);
        e.x += ((toX / toDist) * moveSpd + sepX + e.vx) * dt;
        e.z += ((toZ / toDist) * moveSpd * 0.85 + sepZ + e.vz) * dt;
        e.vx *= Math.pow(0.02, dt);
        e.vz *= Math.pow(0.02, dt);

        e.walkPhase += dt * (e.speed * 3.2);

        if (ready && e.attackTimer <= 0 && e.y < .05 && dist < kit.range &&
            (!stayInShot || Math.abs(e.x - this.camera.position.x) < this.camera.right - .3)) {
          e.state = 'windup';
          e.stateTimer = kit.tell;
          e.aim = lockAim(e, p, e.facing);
          e.vx = e.vz = 0;
          e.hasDealtHit = false;
          const mark = e.telegraphMesh!;
          if (e.kind === 'onion') {
            mark.position.set(p.x, .07, p.z);
            mark.scale.set(3.8, 3.8, 1);
          } else {
            const length = ranged(e.kind) ? (e.kind === 'celery' ? 11 : 8) :
              e.kind === 'radish' ? dist + 1.6 : e.kind === 'sprout' ? dist + .6 : kit.range;
            mark.rotation.set(-Math.PI / 2, -Math.atan2(e.aim.uz, e.aim.ux), 0, 'YXZ');
            mark.position.set(e.x + e.aim.ux * length / 2, .07, e.z + e.aim.uz * length / 2);
            mark.scale.set(length, e.kind === 'carrot' || e.kind === 'turnip' ? 1.9 : 1.05, 1);
          }
          mark.visible = true;
          engaged++;
        }
      }

      e.x = Math.max(bounds.minX, Math.min(bounds.maxX, e.x));
      e.z = Math.max(this.arena?.backZ(e.x) ?? bounds.minZ, Math.min(bounds.maxZ, e.z));

      this.poseEnemy(e, dt);
    }
  }

  private updateFallingMob(e: EnemyEntity, i: number, dt: number): void {
    e.stateTimer -= dt;
    e.y += e.vy * dt;
    e.vy -= GRAVITY * dt;
    e.x += e.vx * dt;
    e.group.position.set(e.x, Math.max(0, e.y), e.z);
    e.group.rotation.z += dt * 11 * (e.vx >= 0 ? -1 : 1);
    const fade = Math.max(0.01, e.stateTimer / 0.42);
    e.group.scale.setScalar(fade);
    if (e.stateTimer <= 0) {
      this.removeEnemyMeshes(e);
      this.enemies.splice(i, 1);
    }
  }

  private poseEnemy(e: EnemyEntity, dt: number, entryHop = 0): void {
    // Hurt flash texture swap
    const bodyMat = e.bodyMesh.material as THREE.MeshBasicMaterial;
    if (e.hurtFlash > 0) {
      e.hurtFlash -= dt;
      bodyMat.map = createVeggieTexture(e.kind, e.isBoss, 'hurt');
    } else if (e.state === 'windup' || e.state === 'attack' || e.state === 'charge') {
      const winding = !e.isBoss && (e.state === 'windup' ||
        (e.kind === 'broccoli' && e.stateTimer < .46 && e.stateTimer > .27));
      bodyMat.map = createVeggieTexture(e.kind, e.isBoss, winding ? 'windup' : 'attack');
    } else {
      bodyMat.map = createVeggieTexture(e.kind, e.isBoss, 'normal');
    }

    // Apply transform & lively paper animation (dramatic crouch squash on windup!)
    const walking = e.state === 'entering' || e.state === 'chase' || e.state === 'retreat';
    const height = e.y + entryHop;
    const bob = height <= 0.05 && walking ? Math.abs(Math.sin(e.walkPhase)) * 0.14 : 0;
    const wobble =
      e.state === 'windup'
        ? e.facing * .12
        : e.state === 'charge'
          ? -e.facing * 0.22
          : Math.sin(e.walkPhase) * 0.06;
    let squashY =
      e.state === 'windup' ? 0.84 : e.state === 'leap' ? 1.16 : e.state === 'attack' ? 1.08 : 1.0;
    let lean = e.state === 'windup' ? -.18 : e.state === 'attack' || e.state === 'charge' ? .24 : e.state === 'stunned' ? -.22 : 0;
    if (!e.isBoss) {
      e.bodyMesh.rotation.z = 0;
      if (e.state === 'attack') {
        const t = 1 - e.stateTimer / MOB[e.kind].action;
        if (e.kind === 'sprout') e.bodyMesh.rotation.z = -2 * Math.PI * t;
        if (e.kind === 'broccoli') lean = .22 * Math.sin(t * Math.PI * 3);
        if (e.kind === 'radish') lean = .34;
        if (e.kind === 'onion') squashY = 1 + .18 * Math.sin(Math.PI * t);
      } else if (e.state === 'windup' && e.kind === 'turnip') squashY = .69;
    }
    const move = e.isBoss && this.bossFight?.move;
    if (move && e.state === 'windup') {
      const family = TECHNIQUES[move].family;
      if (family === 'jump') squashY = .64; // coil up for the leap
      if (family === 'pound') squashY = 1.14; // rear up before the stomp
      if (family === 'rush') lean = .26; // nose down, pawing the ground
      if (family === 'lob') lean = -.27; // draw back the pod
    } else if (e.state === 'recover') {
      squashY = .82;
      lean = .16;
    }
    const squashX = 1 / Math.sqrt(squashY);
    const stride = walking ? Math.sin(e.walkPhase) : 0;
    (e.bodyMesh.geometry as PaperPuppet).pose(stride, lean + stride * .045, height > .1 ? .1 : 0);
    e.group.position.set(e.x, height + bob, e.z);
    e.group.scale.set(e.facing * squashX, squashY, 1);
    e.group.rotation.z = wobble;
    if (e.healthBar?.visible) {
      e.healthBar.position.set(e.x, height + bob + 2.05 * e.scale * squashY + .19, e.z + .08);
    }

    // Crisp telegraph flash tint for bosses winding up an attack
    bodyMat.color.setHex(e.state === 'windup' ? 0xffcf9f : 0xffffff);

    const sScale = Math.max(0.4, 1 - height * 0.08);
    e.shadowMesh.position.set(e.x, 0.03, e.z);
    e.shadowMesh.scale.setScalar(sScale);
  }

  private removeEnemyMeshes(e: EnemyEntity): void {
    this.disposeEntity(e.group);
    this.disposeEntity(e.shadowMesh);
    if (e.healthBar) this.disposeEntity(e.healthBar);
    if (e.telegraphMesh) this.disposeEntity(e.telegraphMesh);
  }

  private disposeEntity(object: THREE.Object3D): void {
    object.removeFromParent();
    object.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) material.dispose(); // Sprite maps are shared across runs.
      }
    });
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const item = this.pickups[i];
      item.age += dt;
      item.mesh.position.y = 0.65 + Math.sin(item.age * 5.2) * 0.16;
      item.mesh.rotation.z = Math.sin(item.age * 3.5) * 0.12;

      const collected = p && Math.hypot(p.x - item.x, p.z - item.z) < 1.35;
      if (collected && p) {
        p.hp = Math.min(p.maxHp, p.hp + item.healAmount);
        this.audio.playSfx('pickup_heal', { pitchJitter: 0.06 });
        this.vfx.spawnComicPop(item.x, 1.0, item.z, `+${item.healAmount} HP!`, '#8ac926', 1.45);
      }

      if (collected || item.age >= item.maxAge) {
        this.disposeEntity(item.mesh);
        this.disposeEntity(item.shadowMesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number, subjectX?: number): void {
    const p = this.player;
    const traveling = this.activeMode === 'campaign';
    const center = traveling ? TRAIL.paintingCenterX : 0;
    const limit = Math.max(0, (traveling ? TRAIL.paintingWidth / 2 : 18) - this.camera.right);
    const trail = traveling && p && !this.bossSpawned && subjectX === undefined
      ? trailCameraFrame(p.x, this.camera.right, this.trailLeg, this.openGates, this.heldCameraX !== null)
      : null;
    this.heldCameraX = trail?.held ? trail.rightmost : null;
    const focusX = trail?.focusX ??
      Math.max(center - limit, Math.min(center + limit, subjectX ?? p?.x ?? 0));

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.005) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.pow(0.001, dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.x += (focusX + shakeX - this.camera.position.x) * Math.min(1, dt * 6.5);
    if (trail && p) {
      const room = Math.max(0, this.camera.right - TRAIL.edgeInset);
      this.camera.position.x = Math.min(trail.rightmost, p.x + room, Math.max(p.x - room, this.camera.position.x));
    }
    this.camera.position.y = this.cameraHeight + shakeY * .35;
  }

  private emitHud(): void {
    const p = this.player;
    const boss = this.bossEntity;
    const bossStats = boss ? VEGGIES[boss.kind] : null;
    const levelEnemyStats = VEGGIES[this.activeLevel.enemyKind];

    this.callbacks.onHudUpdate({
      mode: this.activeMode,
      levelNumber: this.activeLevel.id,
      levelName: this.activeLevel.name,
      hp: p ? p.hp : PLAYER_MAX_HP,
      maxHp: p ? p.maxHp : PLAYER_MAX_HP,
      anger: p ? Math.round(p.anger) : 0,
      angerReady: Boolean(p && p.anger >= 100),
      stamina: p?.stamina ?? MAX_STAMINA,
      kills: this.kills,
      killTarget: this.activeMode === 'campaign' ? this.activeLevel.killTarget : 0,
      trailLeg: this.trailLeg,
      trailOpen: this.activeMode === 'campaign' && (this.spawnedCount === 0 || this.openGates > this.trailLeg),
      encounterLeft: Math.max(0, encounterTarget(this.activeLevel.killTarget, this.trailLeg) - this.kills),
      landmark: this.activeLevel.theme === 'colosseum' ? '' : LANDMARKS[this.activeLevel.theme][Math.min(2, this.openGates)],
      enemyPlural: levelEnemyStats.pluralName,
      wave: this.wave,
      combo: this.combo,
      maxCombo: this.maxCombo,
      elapsedSec: this.elapsedSec,
      bossActive: Boolean(boss && boss.hp > 0),
      bossName: bossStats?.bossName ?? '',
      bossSubtitle: bossStats?.bossSubtitle ?? '',
      bossHp: boss ? boss.hp : 0,
      bossMaxHp: boss ? boss.maxHp : 1,
      weaponId: this.activeWeaponId,
      activeControls: this.input.getEffectiveScheme(),
      gamepadName: this.input.getConnectedGamepadName(),
      explosionButton: this.input.buttonLabel('explosion', false),
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
    });
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.clearLevelEntities();
    this.arena?.dispose();
    this.renderer.dispose();
  }
}
