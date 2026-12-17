import * as THREE from 'three';
import { PaperPuppet } from '../art/paperPuppet';
import { createHeroRig, poseHeroRig, poseHeroWeapon, type HeroRig } from '../art/heroRig';
import { KetchupLayer } from '../art/ketchupLayer';
import { StageFilm } from '../ui/stageFilm';
import { WaterslideFilm } from '../ui/waterslideFilm';
import { easyKillingEnabled } from './debugSettings';
import { buildPaintedArena, type PaintedArena } from '../world/paintedArena';
import { CAMERA_Z, floorFrame, STAGE_PITCH } from '../world/stageFloor';
import { canFrameEncounter, encounterTarget, LANDMARKS, TRAIL, trailCameraFrame } from '../data/trail';
import { CARROT_WAVES } from '../data/carrotRaid';
import { VEGGIE_CREWS, VEGGIE_SHOTS, veggieRoleStats, veggieWaveRole, type VeggieRole } from '../data/veggieRoles';
import { MobHealthBar } from './mobHealthBar';
import { KETCHUP, KetchupDrops } from './ketchupDrops';
import {
  createGroundRingTexture,
  createShadowTexture,
  createVeggieTexture,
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
import { BLAST_RADIUS, blastDamage, DODGE, FRONT_GUARD_DAMAGE, GUARD, HEAVY_COST, HEAVY_RELEASE, hpAfterGuard, MAX_STAMINA, PLAYER_MAX_HP,
  STAMINA_PER_SECOND, SWING } from './combatBalance';
import { GRAVITY, HERO_MOTION, PLAYER_JUMP_VY, PLAYER_SPEED } from './heroMotion';
import { heavyReleaseVelocity, inWeaponReach, spawnWeaponTrail, weaponStrike } from './weaponCombat';
import { BossFight } from './bossFight';
import { Knockout } from './knockout';
import { MOB_FALL_SECONDS, MOB_FALL_SPIN_RATE } from './koTiming';
import { stageTrack, bossSound, fighterCue } from '../data/audioManifest';
import { MOB, hitSegment, lockAim, mobStrike, mobTravel, ranged, type Aim } from './mobCombat';
import { MobShots, mobInk, shotReach } from './mobShots';
import { BOSS_MOVE_NAMES, TECHNIQUES } from '../data/bossMoves';
import { familyTexture, familyPortrait } from '../art/familyCast';
import { COMIC_CELL_SIZE, COMIC_FOOT_ROW, comicEnemyScale } from '../art/comicArt';
import { EnemyWeapon } from '../art/enemyWeapon';
import { veggieWeapon } from '../data/enemyEquipment';
import type { HeroId } from '../data/heroes';
import { heroVoice } from '../data/audioManifest';
import { PartyInput, type PartyMenuFrame } from '../meat/partyInput';
import type { Slot } from '../meat/contracts';
import type { PartyDraft } from '../ui/partyLineup';
import { seatBadge } from '../meat/seatMarkers';
import { t } from '../i18n/index';

interface PlayerEntity extends HeroRig {
  slot: Slot;
  hero: HeroId;
  revive: number;
  marker?: THREE.Mesh;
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
}

export interface EnemyEntity {
  id: number;
  kind: VeggieKind;
  isBoss: boolean;
  role?: VeggieRole;
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  weapon?: EnemyWeapon;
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
  hitSeats: Set<Slot>;
  aim: Aim | null;
}

export interface EngineCallbacks {
  getScreen: () => ScreenId;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRunComplete: (summary: RunSummary) => void;
  onPauseRequested: () => void;
  onSeatsChanged: () => void;
}


export class GameEngine {
  private container: HTMLElement;
  private audio: AudioManager;
  private input: InputManager;
  private save: SaveManager;
  private callbacks: EngineCallbacks;

  readonly renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private cameraHeight = floorFrame(12).cameraY;
  private heldCameraX: number | null = null;
  private vfx: VfxSystem;

  private arena: PaintedArena | null = null;
  private entitiesGroup = new THREE.Group();
  private mobShots = new MobShots();
  private players: PlayerEntity[] = [];
  private get player() { return this.players[0]; }
  private partyInput?: PartyInput;
  private draft?: PartyDraft;
  private padConfig: ReturnType<SaveManager['getData']>;
  private revives = 0;
  private get standing() { return this.players.filter(p => p.hp > 0); }
  get localSlot() { return this.partyInput?.keyboardSlot; }
  get hasParty() { return !!this.partyInput; }
  get missingPlayers() { return this.partyInput?.snapshot().filter(s => !s.connected).map(s => `P${s.slot}`).join(', '); }
  private enemies: EnemyEntity[] = [];
  private readonly ketchupDrops = new KetchupDrops();
  private readonly ketchupLayer: KetchupLayer;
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
  private carrotWave = 0;
  private raidTotal = 0;
  private openGates = 0;
  private combo = 0;
  private maxCombo = 0;
  private comboDecayTimer = 0;
  private bossSpawned = false;
  private bossEntity: EnemyEntity | null = null;
  private bossFight: BossFight<PlayerEntity> | null = null;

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
  private film: StageFilm | WaterslideFilm | null = null;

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
    this.padConfig = save.getData();
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.add(this.entitiesGroup);
    this.ketchupLayer = new KetchupLayer(this.scene);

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
    // The co-op chapter borrows this same canvas and owns its viewport until it returns.
    if (this.renderer.domElement.parentElement === this.container) this.renderer.setSize(w, h, false);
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

  startRun(mode: GameMode, levelId: number, weaponId: WeaponId, draft?: PartyDraft): void {
    this.activeMode = mode;
    this.activeWeaponId = weaponId;
    this.activeLevel =
      mode === 'endless'
        ? ENDLESS_LEVEL_CONFIG
        : CAMPAIGN_LEVELS.find((l) => l.id === levelId) ?? CAMPAIGN_LEVELS[0];

    this.clearLevelEntities();
    this.loadArena(this.activeLevel, mode === 'campaign');
    if (mode === 'campaign' && draft) {
      this.draft = draft;
      this.partyInput = new PartyInput(draft.roster);
      this.padConfig = this.save.getData();
      this.input.setGameplayInputEnabled(false);
      for (const {slot} of draft.roster) this.spawnPlayer(draft.workshop.shown[slot], draft.workshop.heroes[slot], slot, draft.roster.length > 1);
    } else this.spawnPlayer(weaponId);
    this.revives = Math.min(2, this.players.length - 1);
    if (mode === 'campaign') this.players.forEach((p, i) => {
      p.x = TRAIL.startX + i * .65;
      p.z = [0.5, 1.6, -.6, 2.6][i];
    });

    this.phase = 'playing';
    this.elapsedSec = 0;
    this.hitStopTimer = 0;
    this.shakeIntensity = 0;
    this.kills = 0;
    this.spawnedCount = 0;
    this.spawnTimer = 0.55;
    this.wave = 1;
    this.trailLeg = 0;
    this.carrotWave = 0;
    this.raidTotal = this.activeMode === 'campaign' && this.activeLevel.id === 1
      ? CARROT_WAVES.reduce((sum, wave) => sum + wave.counts[this.players.length - 1], 0)
      : 0;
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

    if (mode === 'campaign' && this.activeLevel.isFinalWaterslide) this.audio.stopMusic();
    else this.playTrailMusic();
    this.audio.preloadFighter(this.activeLevel.enemyKind, true);

    if (mode === 'campaign') {
      this.bannerText = this.bannerSubtext = null;
      this.bannerTimer = 0;
      if (this.activeLevel.isFinalWaterslide) {
        const { master, sfx } = this.save.getData().volumes;
        this.film = new WaterslideFilm(this.container, master * sfx, 'opening');
      } else {
        this.film = new StageFilm(this.container, this.activeLevel, this.audio, mood => familyPortrait(this.player.hero, mood));
      }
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
      this.input.setGameplayInputEnabled(true);
      this.audio.pauseMusic();
    } else if (this.phase === 'paused' && !paused) {
      if (this.partyInput) {
        this.partyInput.poll(false);
        this.input.setGameplayInputEnabled(false);
        this.padConfig = this.save.getData();
      }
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
    this.ketchupDrops.clear();
    this.ketchupLayer.clear();
    this.knockout = null;
    this.container.parentElement?.classList.remove('showing-ko');
    this.bossFight?.dispose();
    this.bossFight = null;
    this.film?.close();
    this.film = null;
    this.vfx.clear();
    this.releasePartyInput();
    for (const p of this.players) p.dispose();
    while (this.entitiesGroup.children.length > 0) {
      const child = this.entitiesGroup.children[0];
      this.disposeEntity(child);
    }
    this.players = [];
    this.enemies = [];
    this.bossEntity = null;
  }

  private releasePartyInput(): void {
    if (!this.partyInput) return;
    if (this.draft) this.draft.roster = this.partyInput.snapshot();
    this.partyInput.dispose();
    this.partyInput = undefined;
    this.draft = undefined;
    this.input.setGameplayInputEnabled(true);
  }

  private spawnPlayer(weaponId: WeaponId, hero: HeroId = 'angry', slot: Slot = 1, showSeat = false): void {
    const rig = createHeroRig(weaponId, (mood, frame) => familyTexture(hero, mood, frame));
    this.entitiesGroup.add(rig.root);
    const marker = showSeat ? new THREE.Mesh(new THREE.PlaneGeometry(.78,.65),
      new THREE.MeshBasicMaterial({map:seatBadge(slot), transparent:true, depthTest:false})) : undefined;
    if (marker) { marker.renderOrder = 50; this.entitiesGroup.add(marker); }
    this.players.push({
      ...rig,
      slot, hero, marker, revive:0,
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
    });
    poseHeroWeapon(rig, this.elapsedSec);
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
    endlessScale = 1,
    role?: VeggieRole
  ): EnemyEntity {
    const stats = VEGGIES[kind];
    const kit = role && veggieRoleStats(kind, role);
    const chief = isBoss && kind === 'carrot' && this.phase !== 'showcase';
    this.audio.preloadFighter(kind, isBoss);
    const scale = isBoss ? stats.bossScale : kit ? kit.scale : stats.scale;
    const maxHp = Math.round((isBoss ? (chief ? 540 : stats.bossHp) * (1 + .45 * Math.max(0, this.players.length-1))
      : kit ? kit.hp : stats.hp) * endlessScale);
    const damage = Math.round((isBoss ? (chief ? 19 : stats.bossDamage) : kit ? kit.damage : stats.damage) * (0.9 + endlessScale * 0.1));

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
      map: createVeggieTexture(kind, isBoss, 'normal', chief ? 'chief' : role),
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide,
    });
    const spriteSize = 2.05 * scale;
    const comic = bodyMat.map?.userData.comicFighter;
    const artworkScale = comic && bodyMat.map ?
      comicEnemyScale(bodyMat.map, spriteSize, isBoss ? 'boss' : role === 'bruiser' ? 'bruiser' : 'regular') : 1;
    const bodyMesh = new THREE.Mesh(new PaperPuppet(spriteSize), bodyMat);
    bodyMesh.scale.setScalar(artworkScale);
    bodyMesh.position.y = spriteSize * artworkScale * (comic ? COMIC_FOOT_ROW / COMIC_CELL_SIZE - .5 : .48);
    group.add(bodyMesh);
    const equipment = veggieWeapon(kind, isBoss, role);
    const weapon = comic && equipment ? new EnemyWeapon(equipment, bodyMesh, spriteSize) : undefined;
    if (weapon) weapon.pose(bodyMat.map!.image as HTMLCanvasElement, 'held');

    const healthBar = isBoss ? null : new MobHealthBar(scale);
    if (healthBar) this.entitiesGroup.add(healthBar);

    const telegraphMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      map: isBoss || (!role && kind === 'onion') || role === 'bruiser' ||
        (role === 'thrower' && VEGGIE_SHOTS[kind].motion === 'lob') ? this.ringTexture : mobInk('lane'),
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
      role,
      group,
      bodyMesh,
      shadowMesh,
      weapon,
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
      speed: isBoss ? (chief ? 4.7 : stats.bossSpeed) : kit ? kit.speed : stats.speed,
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
      hitSeats: new Set(),
      aim: null,
    };
  }

  private pickEnemyKind(escort?: VeggieRole): VeggieKind {
    if (this.activeMode === 'endless') {
      const unlockedPoolCount = Math.min(ALL_VEGGIE_KINDS.length, 2 + this.wave);
      return ALL_VEGGIE_KINDS[Math.floor(Math.random() * unlockedPoolCount)];
    }
    if (escort && this.activeLevel.isFinalWaterslide) {
      return ALL_VEGGIE_KINDS[this.spawnedCount % ALL_VEGGIE_KINDS.length];
    }
    return this.activeLevel.enemyKind;
  }

  private enterFromSide(kind: VeggieKind, isBoss: boolean, side: 1 | -1, hpScale: number, role?: VeggieRole): EnemyEntity {
    const arena = this.arena!;
    const size = isBoss ? VEGGIES[kind].bossScale : role ? veggieRoleStats(kind, role).scale : VEGGIES[kind].scale;
    // Start beyond the actual viewport, even when the arena wall or a closed
    // trail gate is visible. Leave room for the whole sprite and its shadow.
    const x = this.camera.position.x + side * (this.camera.right + 1.4 * size + .6 + Math.random());
    const rear = arena.backZ(x);
    const lane = (this.spawnedCount * .618034 + Math.random() * .12) % 1;
    const z = isBoss ? Math.max(rear, this.player!.z) : rear + 1 + lane * (arena.bounds.maxZ - rear - 2);
    const enemy = this.createEnemyEntity(kind, x, z, isBoss, hpScale, role);
    enemy.facing = side === 1 ? -1 : 1;
    enemy.state = 'entering';
    this.poseEnemy(enemy, 0);
    this.enemies.push(enemy);
    return enemy;
  }

  private spawnRegularEnemy(escort?: VeggieRole): void {
    const endless = this.activeMode === 'endless';
    const endlessScale = endless ? 1 + (this.wave - 1) * 0.14 : 1;
    const leg = endless ? this.wave - 1 : this.trailLeg;
    const index = endless ? this.spawnedCount :
      this.spawnedCount - (leg ? encounterTarget(this.campaignTotal, leg - 1) : 0);
    // The skaters and pit racers still make an occasional pass in their
    // home stage after players have met the crew's armored guards.
    const home = this.activeLevel.enemyKind;
    const racer = !endless && !escort && leg > 0 && (home === 'sprout' || home === 'radish') && index % 9 === 7;
    const kind = this.pickEnemyKind(escort);
    const role = escort ?? (racer ? undefined : veggieWaveRole(leg, Math.max(0, index)));
    this.enterFromSide(kind, false, this.spawnedCount % 2 === 0 ? 1 : -1, endlessScale, role);
    this.spawnedCount++;
  }

  private spawnRaidCarrot(escort?: VeggieRole): void {
    const wave = CARROT_WAVES[this.carrotWave];
    const lead = 'lead' in wave ? wave.lead : undefined;
    const index = this.spawnedCount - this.raidTarget(this.carrotWave - 1);
    const role = escort ?? (lead && index === 0 ? lead : wave.roster[(index - Number(!!lead)) % wave.roster.length]);
    const scale = this.activeMode === 'endless' ? 1 + (this.wave - 1) * .14 : 1;
    this.enterFromSide('carrot', false, this.spawnedCount % 2 === 0 ? 1 : -1, scale, role);
    this.spawnedCount++;
  }

  private raidTarget(wave = this.carrotWave): number {
    return CARROT_WAVES.slice(0, wave + 1).reduce((sum, group) => sum + group.counts[this.players.length - 1], 0);
  }

  private get campaignTotal(): number {
    return this.raidTotal || this.activeLevel.killTarget + 5 * Math.max(0, this.players.length - 1);
  }

  private spawnBoss(kind: VeggieKind): void {
    const stats = VEGGIES[kind];
    const chief = kind === 'carrot';
    const endlessScale = this.activeMode === 'endless' ? 0.8 + this.wave * 0.18 : 1;
    const boss = this.enterFromSide(kind, true, this.wave % 2 ? 1 : -1, endlessScale);
    this.bossSpawned = true;
    this.bossEntity = boss;
    this.bossFight = new BossFight(boss, this.arena!, this.audio, this.vfx,
      (amount, knock, victim) => this.damagePlayer(victim, amount, knock),
       () => chief ? this.spawnRaidCarrot('thrower') : this.spawnRegularEnemy('thrower'), () => this.standing, chief);
    if (chief) {
      this.spawnRaidCarrot('guard');
      this.spawnRaidCarrot('guard');
    } else if (this.activeMode === 'campaign') {
      this.spawnRegularEnemy('guard');
      if (this.players.length > 1) this.spawnRegularEnemy('thrower');
    }

    this.audio.playSfx(bossSound(kind, 'entrance'), { pitchJitter: .02, gain: 1.1 });
    this.audio.playMusic(stageTrack(this.activeLevel.theme, true), true);

    this.showBanner(chief ? 'THE CARROT CHIEFTAIN' : stats.bossName,
      chief ? 'Dodge the axe. Swing while he pulls it free!' : '', chief ? 2.3 : 1.4);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.55);
  }

  private playTrailMusic(): void {
    this.audio.playMusic(stageTrack(this.activeLevel.theme), true);
    this.audio.prepareMix(stageTrack(this.activeLevel.theme, true));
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

      const screen = this.callbacks.getScreen();
      if (screen === 'story-brawl') return;
      const inMenu = this.phase !== 'playing' && screen;
      const party = this.partyInput?.poll(false, false, this.padConfig);
      if (this.draft && this.partyInput && party?.seats.some((s,i) => this.draft!.roster[i]?.connected !== s.connected)) {
        this.draft.roster = this.partyInput.snapshot();
        if (this.phase === 'paused') this.callbacks.onSeatsChanged();
      }
      const inputState = this.input.pollFrame(rawDt, inMenu);
      // Confirm on a map node can hand our canvas to the co-op stage during this poll.
      if (inMenu && this.callbacks.getScreen() === 'story-brawl') return;
      if (inMenu && this.phase === 'playing') return; // Menu confirm belongs to the menu, even when it resumes a fight.

      if (this.phase === 'playing') {
        if (inputState.pausePressed || party?.seats.some(s => !s.connected || party.inputs[s.slot]?.pause)) {
          this.setPaused(true);
          this.callbacks.onPauseRequested();
          return;
        }
        this.updatePlaying(rawDt, inputState, party);
      } else if (this.phase === 'showcase') {
        this.updateShowcase(rawDt);
      } else if (this.phase === 'celebrating') {
        const skip = inputState.jumpPressed || inputState.lightAttackPressed ||
          party?.seats.some(s => party.inputs[s.slot]?.jump || party.inputs[s.slot]?.light);
        this.updateCelebration(rawDt, Boolean(skip));
      } else if (this.phase === 'boss-ko' || this.phase === 'dying') {
        this.updateKnockout(rawDt);
      }

      this.ketchupLayer.sync(this.ketchupDrops.items);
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
      poseHeroWeapon(this.player, this.elapsedSec);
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

  private updateCelebration(dt: number, skip: boolean): void {
    if (this.film) {
      if (!this.film.update(dt, skip)) return;
      this.film.close();
      this.film = null;
      this.audio.playMusic('victory_fanfare', false);
      this.celebrateTimer = 0;
    }
    this.elapsedSec += dt;
    this.celebrateTimer -= dt;
    this.arena?.update(dt, this.elapsedSec);
    this.vfx.update(dt);

    for (const p of this.standing) {
      p.setMood('happy');
      poseHeroWeapon(p, this.elapsedSec);
      p.updateSteam(dt);
      const hop = Math.abs(Math.sin(this.elapsedSec * 7.5)) * 1.45;
      p.group.position.set(p.x, hop, p.z);
      p.group.rotation.z = Math.sin(this.elapsedSec * 12) * 0.14;
      p.shadowMesh.position.set(p.x, 0.04, p.z);
      if (Math.random() < dt * 3.5) {
        this.vfx.spawnConfettiBurst(p.x, 1.5, p.z, 12);
      }
    }
    this.updateCamera(dt);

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
    for (const p of this.players) if (p.marker) p.marker.visible = false;
    this.releasePartyInput();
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
    for (const p of this.players) {
      p.updateSteam(dt);
      if (this.phase !== 'boss-ko' || p.y <= 0) continue;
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
      else if (!enemy.isBoss && this.activeMode === 'campaign' && this.phase === 'boss-ko') {
        if (enemy.state !== 'retreat') enemy.facing = enemy.x < knockout.actor.x ? -1 : 1;
        enemy.state = 'retreat';
        enemy.x += enemy.facing * dt * 13;
        enemy.walkPhase += dt * 24;
        this.poseEnemy(enemy, dt);
      }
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
      this.ketchupDrops.spawn(boss.x, boss.z);
      this.phase = 'playing';
      this.container.parentElement?.classList.remove('showing-ko');
      this.showBanner('WAVE {wave}!', 'Giant Veggie defeated! Grab the ketchup!', 2.8);
      this.playTrailMusic();
    } else {
      this.phase = 'celebrating';
      this.celebrateTimer = 1.1;
      if (!this.activeLevel.isFinalWaterslide) this.audio.playMusic('victory_fanfare', false);
      if (this.pendingSummary?.newlyUnlockedWeapon) this.audio.playSfx('weapon_unlock');
      this.vfx.spawnConfettiBurst(boss.x, 1.2, boss.z, 25);
      if (this.player) {
        this.player.bodyMesh.visible = true;
        this.player.bodyMesh.rotation.z = 0;
        this.player.group.scale.set(this.player.facing, 1, 1);
        this.player.shieldMesh.visible = this.player.angerRingMesh.visible = false;
      }
      if (this.activeLevel.isFinalWaterslide) {
        const { master, sfx } = this.save.getData().volumes;
        this.film = new WaterslideFilm(this.container, master * sfx);
      }
    }
    this.emitHud();
  }

  private updatePlaying(dt: number, input: InputState, party?: PartyMenuFrame): void {
    const touch = party ? this.input.takeTouch() : undefined;
    const controls = this.players.map(p => {
      const keys = party?.inputs[p.slot];
      if (!keys) return input;
      const t = p.slot === this.localSlot ? touch : undefined;
      return {moveX:t?.moveX || t?.moveZ ? t.moveX : keys.x, moveZ:t?.moveX || t?.moveZ ? t.moveZ : keys.z,
        jumpPressed:keys.jump || !!t?.jumpPressed, dodgePressed:keys.dodge || !!t?.dodgePressed,
        lightAttackPressed:keys.light || !!t?.lightAttackPressed, heavyAttackPressed:keys.heavy || !!t?.heavyAttackPressed,
        blockHeld:keys.block || !!t?.blockHeld, explosionPressed:keys.explosion || !!t?.explosionPressed, pausePressed:false};
    });
    if (this.film) {
      if (this.film.update(dt, controls.some(c => c.jumpPressed || c.lightAttackPressed))) {
        this.film.close();
        this.film = null;
        if (this.activeLevel.isFinalWaterslide) this.playTrailMusic();
      }
      return;
    }
    // Read aim before starting a swing or testing a hit. A hit-stop holds
    // the swing clock, but the player can already turn the held pose around.
    this.players.forEach((p,i) => {
      if (!p.hp || p.dodgeTimer > 0 || Math.abs(controls[i].moveX) <= .12) return;
      p.facing = controls[i].moveX > 0 ? 1 : -1;
      p.group.scale.x = p.facing * Math.abs(p.group.scale.x);
    });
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

    const down = this.players.filter(p => !p.hp);
    const helped = new Set<PlayerEntity>();
    if (this.revives && down.length) for (const [i, ally] of this.players.entries()) {
      const help = party?.inputs[ally.slot]?.interact || (ally.slot === this.localSlot && this.input.touch.reviveHeld);
      if (!help || !ally.hp || ally.y > 0 || ally.attackTimer > 0 || ally.dodgeTimer > 0) continue;
      let nearest: PlayerEntity | undefined;
      let distance = 1.65;
      for (const p of down) {
        const d = Math.hypot(ally.x-p.x, ally.z-p.z);
        if (d <= distance) { nearest = p; distance = d; }
      }
      if (nearest) {
        helped.add(nearest);
        // Help takes precedence over the default top-face Explosion shortcut.
        controls[i].explosionPressed = false;
      }
    }
    for (const [i,p] of this.players.entries()) {
      if (p.hp) {
        this.updatePlayer(p, dt, controls[i]);
      } else if (this.revives) {
        p.revive = helped.has(p) ? p.revive + dt : 0;
        if (p.revive >= 1.5) { this.revives--; this.revivePlayer(p); }
      }
      p.marker?.position.set(p.x,p.y+(p.hp ? 2.45 : 1.65),p.z+.1);
      if (this.phase !== 'playing') return;
    }
    this.updateSpawning(dt);
    this.updateEnemies(dt);
    if (this.phase === 'playing' && this.player && this.arena)
      this.mobShots.update(dt, this.standing, this.arena, (damage, knock, p) => this.damagePlayer(p, damage, knock));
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

  private updatePlayer(p: PlayerEntity, dt: number, input: InputState): void {
    const weapon = WEAPONS[p.weaponId];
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
      this.triggerPotatoExplosion(p);
      if (this.phase === 'playing') p.updateSteam(dt);
      return;
    }

    // 2. Dodge roll
    if (input.dodgePressed && p.dodgeCooldown <= 0 && p.dodgeTimer <= 0 && p.attackType !== 'explosion') {
      p.dodgeTimer = DODGE.duration;
      p.dodgeCooldown = DODGE.cooldown;
      p.invulnTimer = Math.max(p.invulnTimer, DODGE.invuln);
      p.attackTimer = 0;
      p.attackType = 'none';
      const dirX = Math.abs(input.moveX) > 0.1 || Math.abs(input.moveZ) > 0.1 ? input.moveX : p.facing;
      const dirZ = Math.abs(input.moveX) > 0.1 || Math.abs(input.moveZ) > 0.1 ? input.moveZ : 0;
      const mag = Math.hypot(dirX, dirZ) || 1;
      p.vx = (dirX / mag) * HERO_MOTION.dodgeSpeedX;
      p.vz = (dirZ / mag) * HERO_MOTION.dodgeSpeedZ;
      this.audio.playSfx('dodge', { pitchJitter: 0.1 });
      this.vfx.spawnHitBurst(p.x, p.y, p.z, '#f5ebe0', 5);
    }

    // 3. Shield block
    p.blocking =
      input.blockHeld && p.dodgeTimer <= 0 && p.attackTimer <= 0 && p.y <= 0.05;

    // 4. Jump
    if (input.jumpPressed && p.y <= 0.05 && p.dodgeTimer <= 0) {
      p.vy = PLAYER_JUMP_VY;
      this.audio.playSfx('jump', { pitchJitter: 0.08 });
    }

    // 5. Light & Heavy Attacks (Castle Crashers combos!)
    if (p.attackTimer <= 0 && p.dodgeTimer <= 0 && !p.blocking) {
      if (input.heavyAttackPressed && p.stamina >= HEAVY_COST) {
        this.startPlayerAttack(p, 'heavy');
      } else if (input.lightAttackPressed) {
        this.startPlayerAttack(p, 'light');
      }
    }

    // 6. Movement
    let rollRemaining = 0;
    if (p.dodgeTimer > 0) {
      p.dodgeTimer -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      rollRemaining = p.dodgeTimer / DODGE.duration;
    } else {
      const speedMul = p.blocking ? HERO_MOTION.guardRatio : p.attackTimer > 0 ? HERO_MOTION.swingRatio : 1;
      const moveX = input.moveX * PLAYER_SPEED * speedMul;
      const moveZ = input.moveZ * PLAYER_SPEED * HERO_MOTION.depthRatio * speedMul;

      p.x += (moveX + p.vx) * dt;
      p.z += (moveZ + p.vz) * dt;
      p.vx *= Math.pow(HERO_MOTION.velocityAfterOneSecond, dt);
      p.vz *= Math.pow(HERO_MOTION.velocityAfterOneSecond, dt);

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
    const span = 2 * Math.max(1, this.camera.right - TRAIL.edgeInset);
    for (const ally of this.players) {
      if (ally !== p && ally.hp) p.x = Math.max(ally.x-span, Math.min(ally.x+span, p.x));
    }
    p.z = Math.max(this.arena?.backZ(p.x) ?? bounds.minZ, Math.min(bounds.maxZ, p.z));

    // Active attack tick
    if (p.attackTimer > 0) {
      p.attackTimer -= dt;
      const progress = 1 - Math.max(0, p.attackTimer) / Math.max(0.01, p.attackDuration);
      this.animateAndResolvePlayerAttack(p, progress, weapon);
      if (this.phase !== 'playing') return;
      if (p.attackTimer <= 0) {
        p.attackType = 'none';
      }
    }

    poseHeroRig(p, {
      x: p.x, y: p.y, z: p.z, facing: p.facing, anger: p.anger,
      walkPhase: p.walkPhase, attackType: p.attackType, comboStep: p.comboStep,
      attackProgress: p.attackTimer > 0 ? 1 - p.attackTimer / p.attackDuration : 0,
      blocking: p.blocking, hurt: p.hurtTimer > 0, rollRemaining, invulnTimer: p.invulnTimer,
    }, this.elapsedSec, dt);
  }

  private startPlayerAttack(p: PlayerEntity, type: 'light' | 'heavy'): void {
    if (type === 'heavy' && p.stamina < HEAVY_COST) return;
    const weapon = WEAPONS[p.weaponId];

    p.attackType = type;
    p.swingHitSet.clear();

    if (type === 'light') {
      p.comboStep = (p.comboStep % 3) + 1;
      p.comboResetTimer = SWING.comboWindow;
      p.attackDuration = SWING.lightDuration / weapon.speed;
      p.attackTimer = p.attackDuration;
      p.vx += p.facing * HERO_MOTION.lightStep;
      this.audio.playSfx('swing_light', { pitchJitter: 0.14 });
      if (p.comboStep === 3) this.audio.playSfx(heroVoice(p.hero,'effort'));
      spawnWeaponTrail(this.vfx, p, 'light', p.x, p.y, p.z, p.facing);
    } else {
      p.comboStep = 0;
      p.attackDuration = SWING.heavyDuration / weapon.speed;
      p.attackTimer = p.attackDuration;
      p.stamina -= HEAVY_COST;
      p.staminaDelay = p.attackDuration + SWING.rechargeDelay;
      p.heavyReleased = false;
    }
  }

  private releaseHeavy(p: PlayerEntity, weapon: (typeof WEAPONS)[WeaponId]): void {
    p.heavyReleased = true;
    this.audio.playSfx('swing_heavy', { pitchJitter: 0.08 });
    p.vx = heavyReleaseVelocity(weapon.heavyStyle, p.facing, p.vx);
    spawnWeaponTrail(this.vfx, p, 'heavy', p.x, p.y, p.z, p.facing);
    if (weapon.heavyStyle === 'quake') this.shakeIntensity = Math.max(this.shakeIntensity, 0.42);
  }

  private animateAndResolvePlayerAttack(p: PlayerEntity, progress: number, weapon: (typeof WEAPONS)[WeaponId]): void {
    if (p.attackType !== 'light' && p.attackType !== 'heavy') return;

    if (p.attackType === 'heavy') {
      if (progress < HEAVY_RELEASE) return;
      if (!p.heavyReleased) this.releaseHeavy(p, weapon);
    }

    // Active hit window
    if (progress < SWING.lightContact || progress > (p.attackType === 'heavy' ? SWING.heavyEnd : SWING.lightEnd)) return;

    const isHeavy = p.attackType === 'heavy';
    const strike = weaponStrike(weapon, isHeavy, p.comboStep);

    for (const enemy of this.enemies) {
      if (!this.isCombatTarget(enemy) || p.swingHitSet.has(enemy.id)) continue;
      if (p.y > enemy.y + enemy.scale * 1.6 || enemy.y > p.y + 2) continue;

      const dx = enemy.x - p.x;
      const dz = enemy.z - p.z;
      if (inWeaponReach(strike, dx * p.facing, dz, enemy.scale)) {
        p.swingHitSet.add(enemy.id);
        const launchY =
          isHeavy && weapon.heavyStyle === 'homerun'
            ? 8.5
            : p.y > 0.3 || p.comboStep === 3
              ? 5.2
              : 2.2;

        this.damageEnemy(p, enemy, strike.damage, Math.sign(dx || p.facing) * strike.knockback, launchY,
          (dz / (Math.abs(dz) + 1)) * 2.5, strike.stun, isHeavy);
      }
    }
  }

  private triggerPotatoExplosion(p: PlayerEntity): void {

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
        this.damageEnemy(p, enemy, dmg, dirX * 14, 9.5, dirZ * 8, enemy.isBoss ? 2.0 : 1.0, true, true);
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
    p: PlayerEntity,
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
    const oneHit = easyKillingEnabled();
    if (!oneHit && (enemy.role === 'guard' && enemy.state === 'chase' ||
        enemy.isBoss && this.bossFight?.hasRaidShield && !isHeavy) && !fromExplosion &&
        (p.x - enemy.x) * enemy.facing > 0) {
      this.audio.playSfx('fighters/raid-block', { gain: .86 });
      this.vfx.spawnHitBurst(enemy.x, 1, enemy.z, '#cce7ef', 5);
      if (!isHeavy) {
        dmg = Math.ceil(dmg * FRONT_GUARD_DAMAGE);
        enemy.hp = Math.max(0, enemy.hp - dmg);
        enemy.healthBar?.setHealth(enemy.hp, enemy.maxHp);
        if (!enemy.hp) this.killEnemy(enemy, Math.sign(kbX));
        return;
      }
    }
    if (!oneHit && !enemy.isBoss && !enemy.role && enemy.kind === 'eggplant' && enemy.state === 'windup' && !isHeavy && !fromExplosion &&
        (p.x - enemy.x) * enemy.facing > 0) {
      this.audio.playSfx('shield_block', { gain: .65 });
      this.vfx.spawnHitBurst(enemy.x, 1, enemy.z, '#cce7ef', 5);
      return;
    }
    if (enemy.isBoss && enemy.state === 'recover') dmg = Math.round(dmg * 1.2);
    if (!oneHit && enemy.isBoss && this.bossFight?.guarding && !isHeavy && !fromExplosion &&
        (p.x - enemy.x) * enemy.facing > 0) {
      dmg = Math.max(1, Math.round(dmg * .3));
      this.audio.playSfx('shield_block');
      this.vfx.spawnHitBurst(enemy.x, 1, enemy.z, '#b8eaff', 5);
    }
    enemy.hp = oneHit ? 0 : Math.max(0, enemy.hp - dmg);
    enemy.hurtFlash = 0.18;
    if (!enemy.isBoss && !fromExplosion) this.audio.playSfx(`vocals/mob-${enemy.kind}-hurt`);

    const resist = enemy.isBoss ? 0.14 : enemy.role === 'bruiser' ? .5 : .86;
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

    const weapon = WEAPONS[p.weaponId];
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
    if (isHeavy && !fromExplosion) {
      this.addPlayerAnger(p, 2);
    }

    if (enemy.hp <= 0) {
      this.killEnemy(enemy, Math.sign(kbX));
    }
  }

  private killEnemy(enemy: EnemyEntity, hitDirection = 0): void {
    if (enemy.state === 'dying') return;
    enemy.hp = 0;
    enemy.state = 'dying';
    enemy.stateTimer = MOB_FALL_SECONDS;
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
    this.ketchupDrops.roll(enemy.x, enemy.z, this.players);
  }

  private onBossDefeated(boss: EnemyEntity, direction: number): void {
    this.bossFight?.dispose();
    this.bossFight = null;
    const stats = VEGGIES[boss.kind];
    const mat = boss.bodyMesh.material as THREE.MeshBasicMaterial;
    mat.map = createVeggieTexture(boss.kind, true, 'hurt', boss.kind === 'carrot'
      ? (boss.bossPhase === 2 ? 'chief-bare' : 'chief') : undefined);
    mat.color.setHex(0xffffff);
    this.knockout = new Knockout(boss, {
      kind: 'boss', outSound: bossSound(boss.kind, 'out'),
      rolls: ['onion', 'sprout', 'radish', 'turnip'].includes(boss.kind),
      color: stats.primaryColor,
      accent: stats.accentColor,
    }, direction, this.arena!);
    for (const p of this.standing) {
      p.attackType = 'none';
      p.blocking = false;
      p.attackTimer = p.dodgeTimer = p.vx = p.vz = 0;
      p.vy = Math.min(0, p.vy);
      p.bodyMesh.visible = true;
      p.shieldMesh.visible = false;
      p.bodyMesh.rotation.z = p.group.rotation.z = 0;
      p.facing = boss.x >= p.x ? 1 : -1;
      p.group.scale.set(p.facing, 1, 1);
      p.bodyMesh.geometry.pose(0, 0, 0);
      poseHeroWeapon(p, this.elapsedSec);
    }
    this.beginKnockout('boss-ko');
    if (this.activeMode === 'endless') return;

    // Campaign Level Victory!
    const { newlyUnlockedLevel, newlyUnlockedWeapon } = this.save.recordCampaignVictory(
      this.activeLevel.id,
      this.activeLevel.unlocksWeapon
    );

    // Escorts flee during the boss KO. A KO'd regular finishes its own fall.
    for (const e of this.enemies) {
      if (e.id !== boss.id && e.state !== 'dying') {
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

  private damagePlayer(p: PlayerEntity, amount: number, knockX: number): void {
    if (!p.hp || this.phase !== 'playing' || p.invulnTimer > 0) return;

    if (p.blocking) {
      p.hp = hpAfterGuard(p.hp, amount);
      p.vx = knockX * 0.4;
      p.invulnTimer = GUARD.protection;
      this.addPlayerAnger(p, GUARD.anger);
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
      this.onPlayerDefeated(p);
      return;
    }

    // Taking damage fills the Anger Meter! (~3-4 solid hits fills it to 100%)
    this.addPlayerAnger(p, Math.round(22 + amount * 0.95));

    this.audio.playSfx('player_hurt', { pitchJitter: 0.1 });
    this.audio.playSfx(heroVoice(p.hero, 'hurt'));
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.36);
    this.vfx.spawnHitBurst(p.x, p.y, p.z, '#d4a373', 8);
  }

  private addPlayerAnger(p: PlayerEntity, amount: number): void {
    p.anger = Math.min(100, p.anger + amount);
    if (p.anger >= 100 && !p.angerWasFull) {
      p.angerWasFull = true;
      this.audio.playSfx('anger_full', { pitchJitter: 0 });
      this.vfx.spawnComicPop(p.x, p.y + 1.2, p.z, 'MAX ANGER!', '#ff3b30', 2.1);
    }
  }

  private revivePlayer(p: PlayerEntity) {
    p.hp = Math.ceil(p.maxHp * .35);
    p.invulnTimer = 2;
    p.revive = p.vx = p.vy = p.vz = p.y = 0;
    p.bodyMesh.rotation.z = 0;
    this.audio.playSfx('pickup_heal');
    this.vfx.spawnComicPop(p.x, 1, p.z, t('P{slot} is back!', { slot: p.slot }), '#94efa9', 1.4);
  }

  private onPlayerDefeated(p: PlayerEntity): void {
    if (this.phase !== 'playing') return;
    if (this.standing.length) {
      p.attackType = 'none';
      p.blocking = p.shieldMesh.visible = p.angerRingMesh.visible = false;
      p.attackTimer = p.dodgeTimer = p.y = p.revive = 0;
      p.group.position.set(p.x,0,p.z);
      p.bodyMesh.visible = true;
      p.bodyMesh.rotation.z = -1.35;
      p.setMood('dazed');
      this.audio.playSfx('player_ko');
      this.audio.playSfx(heroVoice(p.hero, 'ko'));
      return;
    }
    this.bossFight?.interrupt();

    const isRecord =
      this.activeMode === 'endless' ? this.save.recordEndlessRun(this.kills, this.wave) : false;

    p.hp = 0;
    p.blocking = false;
    p.shieldMesh.visible = p.angerRingMesh.visible = false;
    p.attackTimer = p.invulnTimer = p.dodgeTimer = 0;
    p.attackType = 'none';
    p.setMood('hurt');
    this.knockout = new Knockout(p, {
      kind: 'hero', weapon: p.weaponMesh, setMood: p.setMood,
    }, Math.sign(p.vx) || -p.facing, this.arena!);
    poseHeroWeapon(p, this.elapsedSec); // The detached tool falls; the empty hand relaxes.
    this.beginKnockout('dying');
    this.audio.playSfx('player_ko', { pitchJitter: 0.02, gain: 1.25 });
    this.audio.playSfx(heroVoice(p.hero, 'ko'));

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

    if (this.activeMode === 'campaign' && this.raidTotal) {
      this.updateCarrotRaid(dt, aliveNonBoss);
    } else if (this.activeMode === 'campaign') {
      if (!this.bossSpawned) {
        const target = encounterTarget(this.campaignTotal, this.trailLeg);
        if (this.spawnedCount === 0) {
          if (this.heldCameraX !== null) {
            for (let i = 0; i < Math.min(4, target); i++) this.spawnRegularEnemy();
          }
          return;
        }
        if (this.kills >= target) {
          if (this.enemies.length) return;
          if (this.openGates === this.trailLeg) {
            this.arena?.openGate(this.trailLeg);
            this.openGates++;
            this.heldCameraX = null;
            this.mobShots.clear();
            this.audio.playSfx('ui_select', { gain: .65 });
          }
          const back = Math.min(...this.standing.map(p => p.x));
          if (back >= TRAIL.arrivals[this.trailLeg] && (this.trailLeg === 2 || canFrameEncounter(back, this.camera.right, this.trailLeg + 1))) {
            for (const p of this.players) if (!p.hp) {
              p.x = back; p.z = this.standing[0].z; this.revivePlayer(p);
            }
            this.revives = Math.min(2, this.players.length - 1);
            if (this.trailLeg === 2) {
              this.spawnBoss(this.activeLevel.enemyKind);
            } else {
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

  private updateCarrotRaid(dt: number, alive: number): void {
    if (this.bossSpawned) return;
    const target = this.raidTarget();
    if (this.kills >= target) {
      if (this.enemies.length) return; // Hold the camera through the last fall.
      if (this.carrotWave === 2) {
        this.carrotWave++;
        this.mobShots.clear();
        this.spawnTimer = .7;
        return;
      }
      if (this.openGates === this.trailLeg) {
        this.arena!.openGate(this.trailLeg);
        this.openGates++;
        this.heldCameraX = null;
        this.mobShots.clear();
        this.audio.playSfx('ui_select', { gain: .65 });
      }
      const back = Math.min(...this.standing.map(p => p.x));
      if (back < TRAIL.arrivals[this.trailLeg] ||
          (this.trailLeg < 2 && !canFrameEncounter(back, this.camera.right, this.trailLeg + 1))) return;
      for (const p of this.players) if (!p.hp) {
        p.x = back;
        p.z = this.standing[0].z;
        this.revivePlayer(p);
      }
      this.revives = Math.min(2, this.players.length - 1);
      if (this.trailLeg === 2) this.spawnBoss('carrot');
      else {
        this.trailLeg++;
        this.carrotWave++;
        this.spawnTimer = 0;
      }
      return;
    }
    if (this.heldCameraX === null || this.spawnedCount >= target || alive >= 5 + this.players.length * 2) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    const start = this.raidTarget(this.carrotWave - 1);
    if (this.spawnedCount === start) {
      const wave = CARROT_WAVES[this.carrotWave];
      this.showBanner(wave.title, wave.hint, 2.2);
      for (let i = 0; i < Math.min(target - start, this.players.length + 2); i++) this.spawnRaidCarrot();
    } else this.spawnRaidCarrot();
    this.spawnTimer = .37;
  }

  private updateEnemies(dt: number): void {
    const bounds = this.arena?.bounds ?? { minX: -12, maxX: 12, minZ: -5.5, maxZ: 5.5 };

    const attackLimit = this.bossFight?.reservesThreat && this.activeMode === 'campaign' ? 1 :
      this.players.length >= 3 || this.activeLevel.id >= 5 || this.wave >= 3 ? 3 : 2;
    let engaged = this.enemies.filter(e => !e.isBoss && (e.state === 'windup' || e.state === 'attack' || e.state === 'charge')).length;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.phase !== 'playing') break;
      const e = this.enemies[i];
      const kit = e.role ? veggieRoleStats(e.kind, e.role) : MOB[e.kind];
      const shot = e.role === 'thrower' || (!e.role && ranged(e.kind)) ? e.kind : null;
      const projectile = shot ? VEGGIE_SHOTS[shot] : null;
      const big = e.role === 'bruiser';
      const legacyHop = !e.role && e.kind === 'onion';
      const crew = VEGGIE_CREWS[e.kind];
      const standing = this.standing;
      if (!standing.length) break;
      const p = standing.reduce((near, h) => Math.hypot(h.x-e.x,h.z-e.z) < Math.hypot(near.x-e.x,near.z-e.z) ? h : near);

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
        this.bossFight?.update(dt, p, this.camera.position.x, this.camera.right, this.activeMode === 'endless' || engaged <= 1);
        this.poseEnemy(e, dt);
        continue;
      }

      if ((e.y > 0 || e.vy !== 0) && !((legacyHop || big && crew.leap) && e.state === 'attack')) {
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
          e.stateTimer = kit.action;
          e.telegraphMesh!.visible = legacyHop || big;
          if (!legacyHop && !big) this.audio.playSfx(shot === 'carrot' ? 'fighters/raid-throw' :
            fighterCue(e.kind, 'strike'), { gain: .78 });
          if (shot) {
            this.mobShots.fire(shot, e.aim!, e.damage, this.entitiesGroup);
          }
        }
      } else if (e.state === 'attack') {
        const aim = e.aim!, duration = kit.action;
        const before = 1 - e.stateTimer / duration;
        e.stateTimer = Math.max(0, e.stateTimer - dt);
        const t = 1 - e.stateTimer / duration;
        const previous = { x: e.x, z: e.z };
        const impactAt = big && crew.leap ? .8 : .5;
        const leap = Math.min(1, t / impactAt);
        const shortGuard = e.role === 'guard' && (e.kind === 'onion' || e.kind === 'radish' || e.kind === 'sprout' || ranged(e.kind));
        const travel = big ? (crew.leap ? crew.reach * leap : .78 * Math.sin(Math.min(1, t * 1.7) * Math.PI / 2)) :
          shortGuard ? .9 * Math.sin(t * Math.PI / 2) : mobTravel(e.kind, t, aim.distance);
        e.x = Math.max(bounds.minX, Math.min(bounds.maxX, aim.from.x + aim.ux * travel));
        e.z = Math.max(this.arena!.backZ(e.x), Math.min(bounds.maxZ, aim.from.z + aim.uz * travel));
        if (!shot && !big && (e.kind === 'carrot' || e.kind === 'parsnip') && before < .20 && t >= .20) {
          this.vfx.spawnSlash(e.x, .05, e.z, e.facing, e.kind === 'carrot' ? '#ffc670' : '#aadfeb',
            e.kind === 'carrot' ? 2.35 : 1.95);
        }
        if (legacyHop) {
          e.y = 2.3 * Math.sin(Math.PI * Math.min(1, t / .85));
          if (before < .85 && t >= .85) {
            e.telegraphMesh!.visible = false;
            this.audio.playSfx(fighterCue('onion', 'strike'), { gain: .78 });
            this.vfx.spawnShockwaveRing(e.x, e.z, '#df92c9', .2, 1.55, .28);
          }
        }
        if (big && crew.leap) e.y = 2.05 * Math.sin(leap * Math.PI);
        if (!shot && !big && e.kind === 'broccoli' && before < .6 && t >= .6) {
          e.hitSeats.clear();
          this.audio.playSfx(fighterCue('broccoli', 'strike'), { gain: .55 });
        }
        const shove = big && before < impactAt && t >= impactAt;
        if (shove) {
          e.telegraphMesh!.visible = false;
          this.audio.playSfx(e.kind === 'carrot' ? 'fighters/raid-clap' : fighterCue(e.kind, 'strike'), { gain: .92 });
          this.vfx.spawnShockwaveRing(e.targetX, e.targetZ, crew.bright, .2, crew.shove, .28);
        }
        for (const victim of standing) {
          if (shot || e.hitSeats.has(victim.slot)) continue;
          const hit = big ? shove && victim.y < 1.35 && Math.hypot(victim.x - e.targetX, victim.z - e.targetZ) < crew.shove
            : shortGuard ? before < .37 && t >= .37 && victim.y < 1.35 &&
              hitSegment(victim, aim.from, { x: aim.from.x + aim.ux * kit.range, z: aim.from.z + aim.uz * kit.range }, .78)
            : mobStrike(e.kind, aim, previous, e, victim, before, t);
          if (!hit) continue;
          e.hitSeats.add(victim.slot);
          this.damagePlayer(victim, e.damage, e.facing * (big || e.kind === 'turnip' ? 13 : e.kind === 'radish' ? 10 : 5));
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
        const radius = ready ? kit.stance : Math.max(kit.stance, 3.6 + (e.id % 3) * .55);
        const angle = e.id * 2.39996 + .35 * Math.sin(this.elapsedSec + e.id);
        const offsetX = shot ? -e.facing * radius : Math.cos(angle) * radius;
        const offsetZ = e.kind === 'celery' ? Math.sin(angle) * 1.5 :
          shot ? Math.sin(this.elapsedSec * 2 + angle) * 2.8 : Math.sin(angle) * radius;
        const sideRoom = Math.max(.5, this.camera.right - 1.1);
        const stayInShot = shot || this.heldCameraX !== null;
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
          e.hitSeats.clear();
          const mark = e.telegraphMesh!;
          if (big) {
            e.targetX = THREE.MathUtils.clamp(e.x + e.aim.ux * crew.reach, bounds.minX, bounds.maxX);
            e.targetZ = THREE.MathUtils.clamp(e.z + e.aim.uz * crew.reach, this.arena!.backZ(e.targetX), bounds.maxZ);
            mark.position.set(e.targetX, .07, e.targetZ);
            mark.scale.setScalar(crew.shove * 256 / 104);
            this.audio.playSfx(e.kind === 'carrot' ? 'fighters/raid-clap-tell' : fighterCue(e.kind, 'boss'), { gain: .55 });
          } else if (shot && projectile?.motion === 'lob') {
            const reach = shotReach(shot, e.aim);
            mark.position.set(e.x + e.aim.ux * reach, .07, e.z + e.aim.uz * reach);
            mark.scale.setScalar(projectile.radius * 256 / 104);
          } else if (legacyHop) {
            mark.position.set(p.x, .07, p.z);
            mark.scale.set(3.8, 3.8, 1);
          } else {
            const length = projectile ? projectile.range :
              !e.role && e.kind === 'radish' ? dist + 1.6 : !e.role && e.kind === 'sprout' ? dist + .6 : kit.range;
            mark.rotation.set(-Math.PI / 2, -Math.atan2(e.aim.uz, e.aim.ux), 0, 'YXZ');
            mark.position.set(e.x + e.aim.ux * length / 2, .07, e.z + e.aim.uz * length / 2);
            mark.scale.set(length, projectile ? projectile.radius * 2.15 :
              e.role === 'guard' ? 1.8 : 1.05, 1);
            if (shot === 'carrot') this.audio.playSfx('fighters/raid-ready', { gain: .40 });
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
    e.group.rotation.z += dt * MOB_FALL_SPIN_RATE * (e.vx >= 0 ? -1 : 1);
    const fade = Math.max(0.01, e.stateTimer / MOB_FALL_SECONDS);
    e.group.scale.setScalar(fade);
    if (e.stateTimer <= 0) {
      this.removeEnemyMeshes(e);
      this.enemies.splice(i, 1);
    }
  }

  private poseEnemy(e: EnemyEntity, dt: number, entryHop = 0): void {
    const bodyMat = e.bodyMesh.material as THREE.MeshBasicMaterial;
    const walking = e.state === 'entering' || e.state === 'chase' || e.state === 'retreat';
    const hurt = e.hurtFlash > 0;
    const costume = e.isBoss && e.kind === 'carrot' && this.phase !== 'showcase'
      ? e.bossPhase === 2 ? 'chief-bare' : e.state === 'recover' && this.bossFight?.move === 'raidAxe' ? 'chief-recover' : 'chief'
      : e.role === 'guard' && e.state !== 'chase' && e.state !== 'entering' ? 'open' : e.role;
    if (hurt) {
      e.hurtFlash -= dt;
      bodyMat.map = createVeggieTexture(e.kind, e.isBoss, 'hurt', costume);
    } else if (e.state === 'windup' || e.state === 'attack' || e.state === 'charge' ||
        (e.isBoss && (e.state === 'toss' || e.state === 'leap'))) {
      const winding = !e.isBoss && (e.state === 'windup' ||
        (e.kind === 'broccoli' && e.stateTimer < .46 && e.stateTimer > .27)) ||
        e.state === 'windup' && costume === 'chief-bare';
      bodyMat.map = createVeggieTexture(e.kind, e.isBoss, winding ? 'windup' : 'attack', costume);
    } else {
      const step = walking ? [1, 2, 3, 2][Math.floor(e.walkPhase / (Math.PI / 2)) % 4] : 0;
      bodyMat.map = createVeggieTexture(e.kind, e.isBoss, 'normal', costume, step);
    }

    const comic = bodyMat.map?.userData.comicFighter;
    const move = e.isBoss && this.bossFight?.move;
    const height = e.y + entryHop;
    const bob = height <= 0.05 && walking ? Math.abs(Math.sin(e.walkPhase)) * (comic ? .025 : .14) : 0;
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
        const t = 1 - e.stateTimer / (e.role ? veggieRoleStats(e.kind, e.role).action : MOB[e.kind].action);
        if (!e.role && e.kind === 'sprout') e.bodyMesh.rotation.z = -2 * Math.PI * t;
        if (e.kind === 'broccoli' && e.role !== 'thrower') lean = .22 * Math.sin(t * Math.PI * 3);
        if (e.kind === 'radish') lean = .34;
        if (e.kind === 'onion') squashY = 1 + .18 * Math.sin(Math.PI * t);
      } else if (e.state === 'windup' && e.kind === 'turnip') squashY = .69;
    }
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
    if (comic) {
      squashY = 1 + (squashY - 1) * .32;
      lean *= .34;
    }
    const squashX = 1 / Math.sqrt(squashY);
    const stride = walking ? Math.sin(e.walkPhase) * (comic ? .27 : 1) : 0;
    (e.bodyMesh.geometry as PaperPuppet).pose(stride, lean + stride * .045, height > .1 && !comic ? .1 : 0);
    if (e.weapon && bodyMat.map) {
      const throwable = !e.isBoss && (e.role === 'thrower' && e.kind === 'carrot' || e.role !== 'guard' && e.kind === 'pepper');
      const separated = e.isBoss && (this.bossFight?.axeOut || e.kind === 'pepper' && e.state === 'toss');
      const swing = e.isBoss ? e.state === 'attack' || e.state === 'charge' && (e.kind === 'carrot' || e.kind === 'turnip') :
        e.state === 'attack' && (e.role !== 'thrower' || e.kind === 'radish' || e.kind === 'turnip');
      const action = e.role ? veggieRoleStats(e.kind, e.role).action : MOB[e.kind].action;
      const progress = e.isBoss && this.bossFight ? this.bossFight.progress : 1 - e.stateTimer / action;
      e.weapon.pose(bodyMat.map.image as HTMLCanvasElement,
        separated || throwable && e.state === 'attack' ? 'away' :
          e.state === 'windup' ? 'tell' : swing ? 'swing' : 'held', progress);
    }
    e.group.position.set(e.x, height + bob, e.z);
    e.group.scale.set(e.facing * squashX, squashY, 1);
    e.group.rotation.z = wobble * (comic ? .35 : 1);
    if (e.healthBar?.visible) {
      const top = e.bodyMesh.position.y + 2.05 * e.scale * e.bodyMesh.scale.y *
        (comic ? Number(bodyMat.map?.userData.displayHeight ?? 1) - (COMIC_FOOT_ROW / COMIC_CELL_SIZE - .5) : .5);
      e.healthBar.position.set(e.x, height + bob + top * squashY + .19, e.z + .08);
    }

    // Crisp telegraph flash tint for bosses winding up an attack
    bodyMat.color.setHex(hurt && comic ? 0xffb7b2 : e.state === 'windup' ? 0xffcf9f : 0xffffff);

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
    if (!this.player) return;
    this.ketchupDrops.update(dt, this.players, (drop, healed) => {
      this.audio.playSfx('pickup_heal', { pitchJitter: 0.06 });
      this.vfx.spawnComicPop(drop.x, 1.0, drop.z, t('+{amount} HP!', { amount: healed }), KETCHUP.color, 1.45);
    });
  }

  private updateCamera(dt: number, subjectX?: number): void {
    const p = this.player;
    const xs = this.standing.map(h => h.x);
    const back = xs.length ? Math.min(...xs) : p?.x ?? 0;
    const front = xs.length ? Math.max(...xs) : back;
    const traveling = this.activeMode === 'campaign';
    const center = traveling ? TRAIL.paintingCenterX : 0;
    const limit = Math.max(0, (traveling ? TRAIL.paintingWidth / 2 : 18) - this.camera.right);
    const trail = traveling && p && !this.bossSpawned && subjectX === undefined
      ? trailCameraFrame(back, this.camera.right, this.trailLeg, this.openGates, this.heldCameraX !== null)
      : null;
    this.heldCameraX = trail?.held ? trail.rightmost : null;
    const focusX = trail?.focusX ??
      Math.max(center - limit, Math.min(center + limit, subjectX ?? (back+front)/2));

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
    if (traveling && p && subjectX === undefined) {
      const room = Math.max(0, this.camera.right - TRAIL.edgeInset);
      this.camera.position.x = Math.min(trail?.rightmost ?? center+limit, back + room, Math.max(front - room, this.camera.position.x));
    }
    this.camera.position.y = this.cameraHeight + shakeY * .35;
  }

  private emitHud(): void {
    const p = this.player;
    const boss = this.bossEntity;
    const bossStats = boss ? VEGGIES[boss.kind] : null;
    const levelEnemyStats = VEGGIES[this.activeLevel.enemyKind];

    this.callbacks.onHudUpdate({
      party:this.players.map(h => ({slot:h.slot, hero:h.hero, weapon:h.weaponId, hp:h.hp,maxHp:h.maxHp,
        anger:h.anger, stamina:h.stamina, revive:h.revive,
        trigger:h.slot === this.localSlot ? 'E' : this.partyInput
          ? this.partyInput.buttonLabel(h.slot, 'explosion', this.padConfig) ?? '' : this.input.buttonLabel('explosion', false)})),
      mode: this.activeMode,
      levelNumber: this.activeLevel.id,
      levelName: this.activeLevel.name,
      hp: p ? p.hp : PLAYER_MAX_HP,
      maxHp: p ? p.maxHp : PLAYER_MAX_HP,
      anger: p ? Math.round(p.anger) : 0,
      angerReady: Boolean(p && p.anger >= 100),
      stamina: p?.stamina ?? MAX_STAMINA,
      kills: this.kills,
      killTarget: this.activeMode === 'campaign' ? this.campaignTotal : 0,
      trailLeg: this.trailLeg,
      trailOpen: this.activeMode === 'campaign' && (this.spawnedCount === 0 || this.openGates > this.trailLeg),
      encounterLeft: Math.max(0, (this.raidTotal ? this.raidTarget() : encounterTarget(this.campaignTotal, this.trailLeg)) - this.kills),
      landmark: this.activeLevel.theme === 'colosseum' ? '' : LANDMARKS[this.activeLevel.theme][Math.min(2, this.openGates)],
      enemyPlural: levelEnemyStats.pluralName,
      wave: this.wave,
      combo: this.combo,
      maxCombo: this.maxCombo,
      elapsedSec: this.elapsedSec,
      bossActive: Boolean(boss && boss.hp > 0),
      bossName: boss?.kind === 'carrot' ? 'THE CARROT CHIEFTAIN' : bossStats?.bossName ?? '',
      bossSubtitle: boss?.state === 'recover' ? 'Opening!' :
        boss && boss.state !== 'chase' && boss.state !== 'stunned' && this.bossFight?.move && this.bossFight.reservesThreat
          ? BOSS_MOVE_NAMES[this.bossFight.move] :
          boss?.kind === 'carrot' ? 'Dodge the axe. Strike while it’s stuck!' : bossStats?.bossSubtitle ?? '',
      bossHp: boss ? boss.hp : 0,
      bossMaxHp: boss ? boss.maxHp : 1,
      weaponId: this.activeWeaponId,
      activeControls: this.input.getEffectiveScheme(),
      gamepadName: this.input.getConnectedGamepadName(),
      explosionButton: (p && this.partyInput?.buttonLabel(p.slot, 'explosion', this.padConfig)) ??
        this.input.buttonLabel('explosion', false),
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
    });
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.clearLevelEntities();
    this.ketchupLayer.dispose();
    this.arena?.dispose();
    this.renderer.dispose();
  }
}
