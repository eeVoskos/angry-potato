import type {
  ControlScheme,
  GamepadAction,
  GamepadBindings,
  GamepadLayoutPreset,
  GamepadOverrides,
  GamepadProfile,
  SaveData,
  WeaponId,
} from '../types';
import { defaultBindings, PROFILE_NAMES, resolvedBindings } from '../input/gamepadLayout.ts';
import { DEFAULT_LANGUAGE, isLanguage, type Language } from '../i18n/index.ts';

const STORAGE_KEY = 'angry_potato_save_v1';

const LEGACY_PRESETS = {
  // Standard W3C / Xbox layout (A=South, B=East, X=West, Y=North, LT=6, RT=7)
  xbox: {
    light: 2, // X
    heavy: 3, // Y
    jump: 0, // A
    block: 1, // B
    dodge: 6, // LT
    explosion: 7, // RT
    pause: 9, // Start
  },
  // Nintendo / Switch printed face letters on positional standard mapping
  // (physical X=North(3), Y=West(2), A=East(1), B=South(0), LT=6, RT=7)
  nintendo: {
    light: 3, // X (top)
    heavy: 2, // Y (left)
    jump: 1, // A (right)
    block: 0, // B (bottom)
    dodge: 6, // LT / ZL
    explosion: 7, // RT / ZR
    pause: 9, // Plus / Start
  },
  // 8BitDo D-Input / raw non-standard HID on macOS (mapping === "")
  // (A=0, B=1, X=3, Y=4, LB=6, RB=7, LT=8, RT=9, Select=10, Start=11)
  '8bitdo_raw': {
    light: 3, // X
    heavy: 4, // Y
    jump: 0, // A
    block: 1, // B
    dodge: 8, // LT
    explosion: 9, // RT
    pause: 11, // Start
  },
} satisfies Record<'xbox' | 'nintendo' | '8bitdo_raw', GamepadBindings>;

type StoredSave = Partial<SaveData> & { gamepadBindings?: Partial<GamepadBindings> };
type PadConfig = Pick<SaveData, 'gamepadPreset' | 'gamepadOverrides'>;

function loadPadConfig(parsed: StoredSave): PadConfig {
  const preset = parsed.gamepadPreset;
  const overrides: GamepadOverrides = {};
  const actions = Object.keys(defaultBindings('xbox')) as GamepadAction[];
  const valid = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;
  if (parsed.gamepadOverrides) {
    for (const profile of Object.keys(PROFILE_NAMES) as GamepadProfile[]) {
      const stored = parsed.gamepadOverrides[profile];
      if (!stored) continue;
      const clean: Partial<GamepadBindings> = {};
      for (const action of actions) if (valid(stored[action])) clean[action] = stored[action];
      if (profile === '8bitdo_raw') {
        // A saved remap can occupy a button moved by the new stock layout.
        // Keep the explicit assignment and give the displaced action a free button.
        const defaults = defaultBindings(profile);
        const claimed = new Set(Object.values(clean));
        const displaced = actions.filter(action => clean[action] === undefined && claimed.has(defaults[action]));
        const free = Object.values(defaults).filter(index => !claimed.has(index) &&
          !actions.some(action => clean[action] === undefined && defaults[action] === index));
        for (const action of displaced) clean[action] = free.shift();
      }
      overrides[profile] = clean;
    }
    return { gamepadPreset: preset && Object.hasOwn(PROFILE_NAMES, preset) ? preset : 'auto', gamepadOverrides: overrides };
  }
  const legacy = preset === 'nintendo' || preset === '8bitdo_raw' ? preset : 'xbox';
  const old = { ...LEGACY_PRESETS[legacy] };
  for (const action of actions) {
    const index = parsed.gamepadBindings?.[action];
    if (valid(index)) old[action] = index;
  }
  // Old saves wrote a full Xbox binding table even when the player had never
  // touched Controls. Only pin an old layout if it held an actual remap.
  if (actions.some(a => old[a] !== LEGACY_PRESETS[legacy][a])) {
    overrides[legacy] = old;
    return { gamepadPreset: legacy, gamepadOverrides: overrides };
  }
  return { gamepadPreset: 'auto', gamepadOverrides: overrides };
}

const DEFAULT_SAVE: SaveData = {
  language: DEFAULT_LANGUAGE,
  highestUnlockedLevel: 1,
  completedLevels: [],
  completedStoryStages: [],
  unlockedWeapons: ['sword'],
  selectedWeapon: 'sword',
  selectedControl: 'auto',
  gamepadPreset: 'auto',
  gamepadOverrides: {},
  gamepadMenuSwaps: {},
  kidModeUnlockAll: false,
  endlessBestKills: 0,
  endlessBestWave: 0,
  volumes: {
    master: 0.85,
    music: 0.55,
    sfx: 0.9,
  },
};

export class SaveManager {
  private data: SaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): SaveData {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_SAVE);
      const parsed = JSON.parse(raw) as StoredSave;
      const unlockedWeapons: WeaponId[] = Array.isArray(parsed.unlockedWeapons)
        ? Array.from(new Set<WeaponId>(['sword', ...parsed.unlockedWeapons]))
        : ['sword'];
      const highestUnlockedLevel = Math.min(
        10,
        Math.max(1, Number(parsed.highestUnlockedLevel) || 1)
      );
      const completedLevels = Array.isArray(parsed.completedLevels)
        ? Array.from(new Set(parsed.completedLevels.filter((n) => typeof n === 'number')))
        : [];
      const selectedWeapon: WeaponId =
        parsed.selectedWeapon && unlockedWeapons.includes(parsed.selectedWeapon)
          ? parsed.selectedWeapon
          : 'sword';
      return {
        language: isLanguage(parsed.language) ? parsed.language : DEFAULT_LANGUAGE,
        highestUnlockedLevel,
        completedLevels,
        completedStoryStages: Array.isArray(parsed.completedStoryStages)
          ? [...new Set(parsed.completedStoryStages.filter(id => typeof id === 'string'))] : [],
        unlockedWeapons,
        selectedWeapon,
        selectedControl: parsed.selectedControl ?? 'auto',
        ...loadPadConfig(parsed),
        gamepadMenuSwaps: Object.fromEntries(Object.entries(parsed.gamepadMenuSwaps ?? {})
          .filter(([key, enabled]) => key.startsWith('["') && enabled === true)),
        kidModeUnlockAll: Boolean(parsed.kidModeUnlockAll),
        endlessBestKills: Number(parsed.endlessBestKills) || 0,
        endlessBestWave: Number(parsed.endlessBestWave) || 0,
        volumes: {
          master: clamp01(parsed.volumes?.master ?? DEFAULT_SAVE.volumes.master),
          music: clamp01(parsed.volumes?.music ?? DEFAULT_SAVE.volumes.music),
          sfx: clamp01(parsed.volumes?.sfx ?? DEFAULT_SAVE.volumes.sfx),
        },
      };
    } catch {
      return structuredClone(DEFAULT_SAVE);
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota / private mode issues
    }
  }

  getData(): SaveData {
    return this.data;
  }

  isLevelUnlocked(levelId: number): boolean {
    if (this.data.kidModeUnlockAll) return true;
    return levelId <= this.data.highestUnlockedLevel;
  }

  isLevelCompleted(levelId: number): boolean {
    return this.data.completedLevels.includes(levelId);
  }

  recordStoryStageVictory(id: string): void {
    if (this.data.completedStoryStages.includes(id)) return;
    this.data.completedStoryStages.push(id);
    this.persist();
  }

  isWeaponUnlocked(weaponId: WeaponId): boolean {
    if (this.data.kidModeUnlockAll) return true;
    return this.data.unlockedWeapons.includes(weaponId);
  }

  setSelectedWeapon(weaponId: WeaponId): void {
    if (!this.isWeaponUnlocked(weaponId)) return;
    this.data.selectedWeapon = weaponId;
    this.persist();
  }

  setControlScheme(scheme: ControlScheme): void {
    this.data.selectedControl = scheme;
    this.persist();
  }

  setLanguage(language: Language): void {
    this.data.language = language;
    this.persist();
  }

  setGamepadPreset(preset: GamepadLayoutPreset): void {
    this.data.gamepadPreset = preset;
    this.persist();
  }

  setGamepadBinding(profile: GamepadProfile, action: GamepadAction, buttonIndex: number): void {
    const bindings = resolvedBindings(profile, this.data.gamepadOverrides);
    const defaults = defaultBindings(profile);
    const changes: Partial<GamepadBindings> = { ...this.data.gamepadOverrides[profile] };
    for (const other of Object.keys(bindings) as GamepadAction[]) {
      if (other !== action && bindings[other] === buttonIndex) changes[other] = bindings[action];
    }
    changes[action] = buttonIndex;
    for (const key of Object.keys(changes) as GamepadAction[]) {
      if (changes[key] === defaults[key]) delete changes[key];
    }
    this.data.gamepadOverrides[profile] = changes;
    this.persist();
  }

  resetKeys(): void {
    this.data.gamepadPreset = 'auto';
    this.data.gamepadOverrides = {};
    this.data.gamepadMenuSwaps = {};
    this.persist();
  }

  setGamepadMenuSwap(key: string, swapped: boolean): void {
    if (swapped) this.data.gamepadMenuSwaps[key] = true;
    else delete this.data.gamepadMenuSwaps[key];
    this.persist();
  }

  setKidModeUnlockAll(enabled: boolean): void {
    this.data.kidModeUnlockAll = enabled;
    this.persist();
  }

  setVolume(channel: keyof SaveData['volumes'], value: number): void {
    this.data.volumes[channel] = clamp01(value);
    this.persist();
  }

  recordCampaignVictory(
    levelId: number,
    weaponReward?: WeaponId
  ): { newlyUnlockedLevel: number | null; newlyUnlockedWeapon: WeaponId | null } {
    if (!this.data.completedLevels.includes(levelId)) {
      this.data.completedLevels.push(levelId);
      this.data.completedLevels.sort((a, b) => a - b);
    }

    let newlyUnlockedLevel: number | null = null;
    if (levelId < 10 && this.data.highestUnlockedLevel < levelId + 1) {
      this.data.highestUnlockedLevel = levelId + 1;
      newlyUnlockedLevel = levelId + 1;
    }

    let newlyUnlockedWeapon: WeaponId | null = null;
    if (weaponReward && !this.data.unlockedWeapons.includes(weaponReward)) {
      this.data.unlockedWeapons.push(weaponReward);
      newlyUnlockedWeapon = weaponReward;
    }

    this.persist();
    return { newlyUnlockedLevel, newlyUnlockedWeapon };
  }

  recordEndlessRun(kills: number, wave: number): boolean {
    let isRecord = false;
    if (kills > this.data.endlessBestKills) {
      this.data.endlessBestKills = kills;
      isRecord = true;
    }
    if (wave > this.data.endlessBestWave) {
      this.data.endlessBestWave = wave;
      isRecord = true;
    }
    if (isRecord) this.persist();
    return isRecord;
  }

  resetProgress(): void {
    const language = this.data.language;
    const volumes = { ...this.data.volumes };
    const selectedControl = this.data.selectedControl;
    const gamepadPreset = this.data.gamepadPreset;
    const gamepadOverrides = this.data.gamepadOverrides;
    const gamepadMenuSwaps = this.data.gamepadMenuSwaps;
    this.data = {
      ...structuredClone(DEFAULT_SAVE),
      language,
      volumes,
      selectedControl,
      gamepadPreset,
      gamepadOverrides,
      gamepadMenuSwaps,
    };
    this.persist();
  }
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0.8));
}
