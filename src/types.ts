import type { Loadout } from './data/heroes';
import type { Language } from './i18n/index';
export type GameMode = 'campaign' | 'endless';

export type WeaponId = 'sword' | 'bat' | 'axe' | 'mace' | 'hammer';

export type VeggieKind =
  | 'carrot'
  | 'parsnip'
  | 'onion'
  | 'sprout'
  | 'broccoli'
  | 'radish'
  | 'turnip'
  | 'pepper'
  | 'eggplant'
  | 'celery';

export type ArenaTheme =
  | 'garden'
  | 'pantry'
  | 'cellar'
  | 'meadow'
  | 'forest'
  | 'backyard'
  | 'greenhouse'
  | 'volcano'
  | 'castle'
  | 'waterpark'
  | 'colosseum';

export type ControlScheme = 'auto' | 'gamepad' | 'keyboard' | 'touch';
export type EffectiveControlScheme = 'gamepad' | 'keyboard' | 'touch';

export type GamepadAction =
  | 'light'
  | 'heavy'
  | 'jump'
  | 'block'
  | 'dodge'
  | 'explosion'
  | 'pause';

export type GamepadProfile = 'xbox' | 'nintendo' | '8bitdo_raw' | '8bitdo_compact';
export type GamepadLayoutPreset = 'auto' | GamepadProfile;

export type GamepadBindings = Record<GamepadAction, number>;
export type GamepadOverrides = Partial<Record<GamepadProfile, Partial<GamepadBindings>>>;

export type ScreenId =
  | 'title'
  | 'exit-confirm'
  | 'story-map'
  | 'story-brawl'
  | 'credits'
  | 'level-select'
  | 'weapon-select'
  | 'playing'
  | 'paused'
  | 'victory'
  | 'defeat'
  | 'settings';

export type HeavyStyle = 'thrust' | 'homerun' | 'whirlwind' | 'stunslam' | 'quake';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  tagline: string;
  heavyName: string;
  heavyDescription: string;
  heavyStyle: HeavyStyle;
  unlockAfterLevel: number; // 0 = unlocked by default
  damage: number;
  heavyDamage: number;
  speed: number; // swings per second multiplier (higher = faster)
  range: number; // world units
  arcDeg: number; // sweep angle in degrees
  knockback: number;
  stunDuration: number; // seconds on heavy
  statsDisplay: {
    damage: number; // 1-5
    speed: number; // 1-5
    reach: number; // 1-5
    knockback: number; // 1-5
  };
  accentColor: string;
  hitSound: 'hit_slice' | 'hit_bat' | 'hit_heavy';
}

export interface VeggieStats {
  kind: VeggieKind;
  name: string;
  pluralName: string;
  bossName: string;
  bossSubtitle: string;
  hp: number;
  speed: number;
  damage: number;
  scale: number;
  attackCooldown: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  bossHp: number;
  bossDamage: number;
  bossScale: number;
  bossSpeed: number;
  bossTaunt: string;
}

export interface LevelDef {
  id: number; // 1..10
  name: string;
  subtitle: string;
  theme: ArenaTheme;
  enemyKind: VeggieKind;
  killTarget: number; // Total regular enemies distributed along the campaign route.
  maxConcurrent: number;
  spawnInterval: number;
  unlocksWeapon?: WeaponId;
  skyTop: string;
  skyBottom: string;
  floorColor: string;
  floorAccent: string;
  ambientHex: number;
  sunHex: number;
  isFinalWaterslide?: boolean;
}

export interface SaveData {
  language: Language;
  highestUnlockedLevel: number; // 1..10
  completedLevels: number[];
  completedStoryStages: string[]; // Authored stage IDs; Waterpark keeps its original numeric records.
  unlockedWeapons: WeaponId[];
  selectedWeapon: WeaponId;
  selectedControl: ControlScheme;
  gamepadPreset: GamepadLayoutPreset;
  gamepadOverrides: GamepadOverrides;
  gamepadMenuSwaps: GamepadMenuSwaps;
  kidModeUnlockAll: boolean;
  endlessBestKills: number;
  endlessBestWave: number;
  volumes: {
    master: number;
    music: number;
    sfx: number;
  };
}

export type GamepadMenuSwaps = Partial<Record<string, true>>;

export interface InputState {
  moveX: number; // -1..1
  moveZ: number; // -1..1 (down = +1, up = -1)
  lightAttackPressed: boolean;
  heavyAttackPressed: boolean;
  jumpPressed: boolean;
  blockHeld: boolean;
  dodgePressed: boolean;
  explosionPressed: boolean;
  pausePressed: boolean;
}

export interface MenuInputEvent {
  type: 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back' | 'prevTab' | 'nextTab';
  source: EffectiveControlScheme;
}

export interface HudSnapshot {
  party: (Loadout & {hp:number; maxHp:number; anger:number; stamina:number; revive:number; trigger:string})[];
  mode: GameMode;
  levelNumber: number;
  levelName: string;
  hp: number;
  maxHp: number;
  anger: number; // 0..100
  angerReady: boolean;
  stamina: number;
  kills: number;
  killTarget: number; // 0 in endless
  trailLeg: number;
  trailOpen: boolean;
  encounterLeft: number;
  landmark: string;
  enemyPlural: string;
  wave: number;
  combo: number;
  maxCombo: number;
  elapsedSec: number;
  bossActive: boolean;
  bossName: string;
  bossSubtitle: string;
  bossHp: number;
  bossMaxHp: number;
  weaponId: WeaponId;
  activeControls: EffectiveControlScheme;
  gamepadName: string | null;
  explosionButton: string;
  bannerText: string | null;
  bannerSubtext: string | null;
}

export interface RunSummary {
  won: boolean;
  mode: GameMode;
  trailLeg: number;
  levelId: number;
  levelName: string;
  kills: number;
  wave: number;
  maxCombo: number;
  elapsedSec: number;
  newlyUnlockedWeapon: WeaponId | null;
  newlyUnlockedLevel: number | null;
  isFinalWaterslideVictory: boolean;
  isNewEndlessRecord: boolean;
}
