import {
  getPotatoPortraitDataUrl,
  getVeggiePortraitDataUrl,
  getWeaponIconDataUrl,
} from '../art/spriteFactory';
import type { AudioManager } from '../audio/audioManager';
import { CAMPAIGN_LEVELS } from '../data/levels';
import { LANDMARKS } from '../data/trail';
import { WEAPON_ORDER, WEAPONS } from '../data/weapons';
import { easyKillingEnabled, setEasyKilling } from '../game/debugSettings';
import type { InputManager } from '../input/inputManager';
import { PROFILE_NAMES } from '../input/gamepadLayout';
import { nextStoryStage, STORY_BRAWL_AREAS, type StoryArea } from '../meat/levels';
import type { BrawlLevel, MeatBossKind } from '../meat/contracts';
import { PartyLineup, type PartyDraft } from './partyLineup';
import { familyPortrait } from '../art/familyCast';
import { createGiantSteakTexture } from '../art/cookoutCast';
import { preloadSmokehouse, smokehousePostcard } from '../meat/smokehouse';
import { meatSheet } from '../meat/rescueCast';
import { arcadeChoice, campScreen, stepMenuFocus, trailScreen, type TrailStop } from './arcadeMenu';
import { animateWeaponPreview, weaponPadlock, weaponStats } from './weaponPreview';
import { bindFullscreen } from './fullscreen';
import { LANGUAGES, setLanguage, t, type Language } from '../i18n/index';
import type { SaveManager } from '../storage/saveManager';
import type {
  ControlScheme,
  GameMode,
  GamepadAction,
  GamepadLayoutPreset,
  MenuInputEvent,
  RunSummary,
  SaveData,
  ScreenId,
  WeaponId,
} from '../types';

export interface MenuCallbacks {
  onLanguageChange: () => void;
  exitToDesktop?: () => void;
  onOpenStoryStage: (area: StoryArea, level: BrawlLevel, party: PartyDraft) => void;
  onStartGame: (mode: GameMode, levelId: number, weaponId: WeaponId, party?: PartyDraft) => void;
  onResumeGame: () => void;
  missingPlayers: () => string | undefined;
  onShowcaseLevel: (levelId: number, weaponId: WeaponId) => void;
}

const STANDARD_SETTINGS_TABS = ['Sound', 'Video', 'Controls', 'Game', 'Language'] as const;
type SettingsTab = typeof STANDARD_SETTINGS_TABS[number] | 'Debug';
const SETTINGS_TABS: readonly SettingsTab[] = import.meta.env.DEV ? [...STANDARD_SETTINGS_TABS, 'Debug'] : STANDARD_SETTINGS_TABS;
const CONTROL_SCHEMES: ControlScheme[] = ['auto', 'keyboard', 'gamepad', 'touch'];
const PAD_PRESETS: GamepadLayoutPreset[] = ['auto', 'xbox', 'nintendo', '8bitdo_raw', '8bitdo_compact'];
const ACTION_ROWS: { action: GamepadAction; label: string; keyboard: string }[] = [
  { action: 'light', label: 'Light attack', keyboard: 'J / Z' },
  { action: 'heavy', label: 'Heavy attack · ϟ', keyboard: 'K / X' },
  { action: 'jump', label: 'Jump', keyboard: 'Space / I' },
  { action: 'block', label: 'Shield', keyboard: 'L' },
  { action: 'dodge', label: 'Roll', keyboard: 'Shift / C' },
  { action: 'explosion', label: 'Explosion', keyboard: 'E / Q / U / Enter' },
  { action: 'pause', label: 'Pause', keyboard: 'Esc / P' },
];

export class MenuSystem {
  private container: HTMLElement;
  private save: SaveManager;
  private audio: AudioManager;
  private input: InputManager;
  private callbacks: MenuCallbacks;

  private screen: ScreenId = 'title';
  private previousScreen: ScreenId = 'title';
  private chosenMode: GameMode = 'campaign';
  private chosenArea: StoryArea | null = null;
  private storyLevel: BrawlLevel | null = null;
  private partyDraft?: PartyDraft;
  private activatingPad?: number;
  private chapterIndex = 0;
  private steakPoster?: string;
  private readonly bossPortraits = new Map<MeatBossKind, string>();
  private chosenLevelId = 1;
  private chosenWeaponId: WeaponId = 'sword';
  private benchWeapon: WeaponId = 'sword';
  private lastSummary: RunSummary | null = null;

  private focusables: HTMLElement[] = [];
  private focusIndex = 0;
  private rebindingAction: GamepadAction | null = null;
  private debugTimer: number | null = null;
  private settingsTab: SettingsTab = 'Sound';
  private menuControllerKey?: string;
  private videoPanel?: AbortController;
  // Back is index zero. Enter each list on its first setting and remember rows across tabs.
  private settingsFocus: Record<SettingsTab, number> = { Sound: 1, Video: 1, Controls: 1, Game: 1, Language: 1, Debug: 1 };

  constructor(
    container: HTMLElement,
    save: SaveManager,
    audio: AudioManager,
    input: InputManager,
    callbacks: MenuCallbacks
  ) {
    this.container = container;
    this.save = save;
    this.audio = audio;
    this.input = input;
    this.callbacks = callbacks;

    this.chosenWeaponId = this.save.getData().selectedWeapon;
    this.chosenLevelId = Math.min(10, this.save.getData().highestUnlockedLevel);
    if (this.save.isLevelCompleted(10)) this.chosenArea = STORY_BRAWL_AREAS[0];
    container.addEventListener('focusin', event => {
      const index = this.focusables.indexOf(event.target as HTMLElement);
      if (index >= 0 && this.focusIndex !== index) {
        this.focusIndex = index;
        this.applyFocusVisuals();
      }
    });

    this.input.onMenuEvent((ev) => this.handleMenuInput(ev));
    this.input.onSchemeChange(() => {
      const status = this.container.querySelector('#pad-description');
      if (status && status.textContent !== this.padDescription()) {
        this.cancelRebind();
        this.render();
      }
    });

    this.render();
  }

  getScreen(): ScreenId {
    return this.screen;
  }

  showScreen(next: ScreenId, summary?: RunSummary): void {
    this.cancelRebind();
    if (next === 'settings') {
      this.previousScreen = this.screen;
    } else if (next === 'credits') {
      this.previousScreen = summary?.isFinalWaterslideVictory ? 'victory' : 'title';
    }
    this.screen = next;
    if (summary) this.lastSummary = summary;
    this.focusIndex = 0;

    if (next === 'title' || next === 'story-map') {
      this.partyDraft = undefined;
      this.chapterIndex = this.chosenArea ? STORY_BRAWL_AREAS.indexOf(this.chosenArea) + 1 : 0;
      this.audio.playMusic('menu_theme', true);
      this.callbacks.onShowcaseLevel(1, this.chosenWeaponId);
    } else if (next === 'level-select') {
      if (!this.chosenArea) this.callbacks.onShowcaseLevel(this.chosenLevelId, this.chosenWeaponId);
    } else if (next === 'weapon-select' && (this.chosenMode === 'endless' || !this.chosenArea)) {
      this.benchWeapon = this.save.isWeaponUnlocked(this.chosenWeaponId) ? this.chosenWeaponId : 'sword';
      const previewLevel = this.chosenMode === 'campaign' ? this.chosenLevelId : 1;
      this.callbacks.onShowcaseLevel(previewLevel, this.chosenWeaponId);
    }

    this.render();
  }

  private cancelRebind(): void {
    this.rebindingAction = null;
    this.input.startButtonCapture(null);
    if (this.debugTimer !== null) {
      window.clearInterval(this.debugTimer);
      this.debugTimer = null;
    }
  }

  private goBack(): void {
    if (this.rebindingAction) {
      this.cancelRebind();
      this.render();
      return;
    }
    this.audio.playSfx('ui_back', { pitchJitter: 0.04 });
    if (this.screen === 'story-map') {
      this.showScreen('title');
    } else if (this.screen === 'exit-confirm') {
      this.cancelExit();
    } else if (this.screen === 'level-select') {
      this.showScreen('story-map');
    } else if (this.screen === 'weapon-select') {
      this.showScreen(this.chosenMode === 'campaign' ? 'level-select' : 'title');
    } else if (this.screen === 'settings' || this.screen === 'credits') {
      this.showScreen(this.previousScreen);
    } else if (this.screen === 'paused') {
      if (this.callbacks.missingPlayers()) return;
      this.screen = 'playing';
      this.render();
      this.callbacks.onResumeGame();
    } else if (this.screen === 'victory' || this.screen === 'defeat') {
      this.showScreen(this.chosenMode === 'campaign' ? 'level-select' : 'title');
    }
  }

  private handleMenuInput(ev: MenuInputEvent): void {
    if (this.screen === 'playing' || this.screen === 'story-brawl') return;
    this.audio.unlock();
    if (this.screen === 'title') {
      this.audio.playMusic('menu_theme', true);
    }

    if (ev.type === 'prevTab' || ev.type === 'nextTab') {
      if (this.screen === 'settings') this.stepSettingsTab(ev.type === 'nextTab' ? 1 : -1);
      return;
    }
    if (this.rebindingAction) {
      if (ev.type === 'back' || ev.type === 'left') this.goBack();
      return;
    }
    if (ev.type === 'back') {
      if (this.screen !== 'title') this.goBack();
      return;
    }

    if (this.focusables.length === 0) return;
    if (this.screen === 'story-map' && (ev.type === 'left' || ev.type === 'right')) {
      this.turnChapter(ev.type === 'left' ? -1 : 1);
      return;
    }
    if (this.screen === 'weapon-select' && (ev.type === 'left' || ev.type === 'right')) {
      this.turnWorkbench(ev.type === 'right' ? 1 : -1);
      return;
    }
    if (this.screen === 'weapon-select' && ev.source === 'gamepad') {
      if (ev.type === 'confirm') {
        const fight = this.container.querySelector<HTMLButtonElement>('#btn-fight');
        if (fight) fight.click();
        else this.audio.playSfx('ui_back'); // Locked: keep showing the unlock requirement.
      }
      return;
    }

    if (ev.type === 'confirm') {
      const active = this.focusables[this.focusIndex];
      this.activatingPad = ev.source === 'gamepad' ? this.input.primaryPadIndex : undefined;
      try { active?.click(); } finally { this.activatingPad = undefined; }
      return;
    }

    let nextIdx = this.focusIndex;
    const currentEl = this.focusables[this.focusIndex];
    if (currentEl instanceof HTMLInputElement && currentEl.type === 'range' && (ev.type === 'left' || ev.type === 'right')) {
      currentEl.valueAsNumber += ev.type === 'right' ? 5 : -5;
      currentEl.dispatchEvent(new Event('input'));
      return;
    }
    if (this.screen === 'settings' && (ev.type === 'left' || ev.type === 'right')) {
      if (currentEl?.dataset.cycle) this.cycleSetting(currentEl.dataset.cycle, ev.type === 'right' ? 1 : -1);
      if ((currentEl?.id === 'btn-fullscreen' || currentEl?.id === 'btn-menu-swap') &&
          currentEl.getAttribute('aria-pressed') !== String(ev.type === 'right')) {
        currentEl.click(); // Left selects Off; right selects On, including on a held D-pad.
      }
      return;
    }

    if (this.screen === 'level-select') {
      const from = currentEl.getBoundingClientRect();
      const horizontal = ev.type === 'left' || ev.type === 'right';
      const sign = ev.type === 'left' || ev.type === 'up' ? -1 : 1;
      let nearest = Infinity;
      this.focusables.forEach((el, i) => {
        const rect = el.getBoundingClientRect();
        const dx = rect.left + rect.width / 2 - from.left - from.width / 2;
        const dy = rect.top + rect.height / 2 - from.top - from.height / 2;
        const along = sign * (horizontal ? dx : dy);
        const across = Math.abs(horizontal ? dy : dx);
        const distance = along + across * 2;
        if (along > 2 && across < along * 1.8 && distance < nearest) {
          nearest = distance;
          nextIdx = i;
        }
      });
    } else nextIdx = stepMenuFocus(this.focusIndex, this.focusables.length, ev.type);

    if (nextIdx !== this.focusIndex) {
      this.focusIndex = nextIdx;
      this.applyFocusVisuals();
      this.focusables[nextIdx].focus({ preventScroll: true });
      this.audio.playSfx('ui_move', { pitchJitter: 0.06 });
    }
  }

  private registerFocusables(preserveCurrent = false): void {
    this.focusables = Array.from(
      this.container.querySelectorAll<HTMLElement>('[data-focusable="true"]:not([disabled])')
    );
    if (this.screen === 'settings') {
      this.focusIndex = Math.min(this.settingsFocus[this.settingsTab], this.focusables.length - 1);
    } else if (!preserveCurrent) {
      const defaultIdx = this.focusables.findIndex(
        (el) => el.dataset.defaultFocus === 'true'
      );
      this.focusIndex = defaultIdx >= 0 ? defaultIdx : 0;
    } else if (this.focusIndex >= this.focusables.length) {
      this.focusIndex = 0;
    }
    this.applyFocusVisuals();
    if (this.screen === 'level-select' || this.screen === 'story-map' || this.screen === 'exit-confirm') {
      this.focusables[this.focusIndex]?.focus({ preventScroll: true });
    }
  }

  private applyFocusVisuals(): void {
    if (this.screen === 'settings') this.settingsFocus[this.settingsTab] = this.focusIndex;
    this.focusables.forEach((el, idx) => {
      const active = idx === this.focusIndex;
      el.classList.toggle('focused', active);
      if (active) {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        const previewLevel = el.dataset.previewLevel;
        if (previewLevel) {
          this.callbacks.onShowcaseLevel(Number(previewLevel), this.chosenWeaponId);
        }
      }
    });
  }

  private render(): void {
    this.videoPanel?.abort();
    this.videoPanel = undefined;
    const restoreRowFocus = this.screen === 'settings' && this.focusables.includes(document.activeElement as HTMLElement);
    if (this.screen === 'playing' || this.screen === 'story-brawl') {
      this.container.innerHTML = '';
      this.focusables = [];
      return;
    }

    switch (this.screen) {
      case 'title':
        this.renderTitle();
        break;
      case 'exit-confirm':
        this.renderExitConfirm();
        break;
      case 'story-map':
        this.renderStoryMap();
        break;
      case 'credits':
        this.renderCredits();
        break;
      case 'level-select':
        this.renderLevelSelect();
        break;
      case 'weapon-select':
        if (this.chosenMode === 'campaign') { this.openLineup(); return; }
        this.renderWeaponSelect(); // Endless retains its solo weapon bench.
        break;
      case 'settings':
        this.renderSettings();
        break;
      case 'paused':
        this.renderPaused();
        break;
      case 'victory':
        this.renderEndDialog(true);
        break;
      case 'defeat':
        this.renderEndDialog(false);
        break;
    }

    this.registerFocusables();
    if (restoreRowFocus) this.focusables[this.focusIndex]?.focus({ preventScroll: true });
  }

  private renderTitle(): void {
    this.container.innerHTML = `
      <div class="arcade-title">
        <div class="title-ink"><h1><span>${t('ANGRY')}</span>${t('POTATO')}</h1>
          <nav class="arcade-choices" aria-label="${t('Main menu')}">
            ${arcadeChoice('btn-mode-campaign', '▶', 'Story', true)}
            ${arcadeChoice('btn-mode-endless', '∞', 'Endless')}
            ${arcadeChoice('btn-settings', '⚙', 'Options')}
            ${arcadeChoice('btn-credits', '★', 'Credits')}
            ${this.callbacks.exitToDesktop ? arcadeChoice('btn-exit-desktop', '⏻', 'Exit to Desktop') : ''}
          </nav>
        </div>
        <small class="title-build"></small>
      </div>`;

    this.container.querySelector('.title-build')!.textContent =
      document.querySelector<HTMLMetaElement>('meta[name="angry-potato-build"]')?.content ?? '';

    this.container.querySelector('#btn-mode-campaign')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playSfx('ui_select');
      this.chosenMode = 'campaign';
      this.showScreen('story-map');
    });

    this.container.querySelector('#btn-mode-endless')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playSfx('ui_select');
      this.chosenMode = 'endless';
      this.showScreen('weapon-select');
    });

    this.container.querySelector('#btn-settings')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playSfx('ui_select');
      this.showScreen('settings');
    });
    this.container.querySelector('#btn-credits')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playSfx('ui_select');
      this.showScreen('credits');
    });
    this.container.querySelector('#btn-exit-desktop')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.showScreen('exit-confirm');
    });
  }

  private cancelExit(): void {
    this.showScreen('title');
    this.container.querySelector<HTMLButtonElement>('#btn-exit-desktop')?.focus({ preventScroll: true });
  }

  private renderExitConfirm(): void {
    this.container.innerHTML = campScreen({
      headline: 'Exit to Desktop?', portrait: getPotatoPortraitDataUrl('grumpy'), portraitAlt: '',
      backdrop: './art/menu/title-scene.jpg',
      actions: arcadeChoice('btn-cancel-exit', '↩', 'Cancel', true) + arcadeChoice('btn-confirm-exit', '⏻', 'Exit to Desktop'),
    });
    this.container.querySelector('#btn-cancel-exit')!.addEventListener('click', () => this.goBack());
    this.container.querySelector('#btn-confirm-exit')!.addEventListener('click', () => this.callbacks.exitToDesktop?.());
  }

  private openStoryArea(area: StoryArea): void {
    this.audio.unlock();
    preloadSmokehouse();
    this.audio.playSfx('ui_select');
    this.audio.playMusic('menu_theme', true);
    this.chosenArea = area;
    this.chosenMode = 'campaign';
    this.storyLevel = nextStoryStage(area, this.save.getData().completedStoryStages);
    this.showScreen('level-select');
  }

  returnFromStory(to: 'levels' | 'story-map' | 'workshop', level: BrawlLevel, party?: PartyDraft): void {
    this.storyLevel = level;
    this.partyDraft = party;
    this.audio.playMusic('menu_theme', true);
    this.showScreen(to === 'workshop' ? 'weapon-select' : to === 'levels' ? 'level-select' : 'story-map');
  }

  private turnChapter(delta: number) {
    const count = 1 + STORY_BRAWL_AREAS.length;
    this.chapterIndex = (this.chapterIndex + delta + count) % count;
    this.audio.playSfx('ui_move');
    for (const card of this.container.querySelectorAll<HTMLButtonElement>('[data-chapter]')) {
      const index = Number(card.dataset.chapter), selected = index === this.chapterIndex;
      card.dataset.active = card.dataset.focusable = card.dataset.defaultFocus = String(selected);
      card.tabIndex = selected ? 0 : -1;
      card.style.setProperty('--offset', String(index - this.chapterIndex));
    }
    this.container.querySelector('.chapter-count')!.textContent = `◀　${this.chapterIndex+1} / ${count}　▶`;
    this.registerFocusables();
  }

  private renderStoryMap(): void {
    const waterparkClears = CAMPAIGN_LEVELS.filter(level => this.save.isLevelCompleted(level.id)).length;
    const cleared = this.save.getData().completedStoryStages;
    const areas = [null, ...STORY_BRAWL_AREAS];
    const chapters = areas.map((area, i) => {
      const selected = i === this.chapterIndex;
      const cover = area ? smokehousePostcard() : './art/arenas/waterpark.jpg';
      const face = area ? this.steakPoster ??= createGiantSteakTexture('growl').image.toDataURL() : getPotatoPortraitDataUrl('happy');
      const count = area ? area.levels.filter(level => cleared.includes(level.id)).length : waterparkClears;
      return `<button type="button" class="chapter-poster" data-chapter="${i}" ${area ? `data-area="${area.id}"` : 'id="btn-waterpark"'}
        data-active="${selected}" data-focusable="${selected}" data-default-focus="${selected}" tabindex="${selected ? 0 : -1}" style="--offset:${i - this.chapterIndex}">
        <img class="chapter-paint" src="${cover}" alt=""><img class="chapter-star" src="${face}" alt="">
        <span class="chapter-number">${t('Chapter {number}', { number: i + 1 })}　·　1–4P</span><span class="chapter-caption">
        <strong></strong><em>${t(area ? 'Follow the checkered napkins' : 'Chase the stolen swim ring')}</em>
        <small>★ ${count} / ${area?.levels.length ?? CAMPAIGN_LEVELS.length} ${t('stages')}</small></span></button>`;
    }).join('');
    this.container.innerHTML = `<section class="arcade-sheet story-map" aria-label="${t('Story map')}">
      <header class="arcade-header"><h2>${t('Story Map')}</h2><button id="btn-back" aria-label="${t('Back to title')}" data-focusable="true">↩</button></header>
      <nav class="chapter-carousel" aria-label="${t('Story chapters')}" aria-roledescription="${t('carousel')}">${chapters}
        <button class="chapter-prev" data-focusable="true" aria-label="${t('Previous area')}">❮</button><button class="chapter-next" data-focusable="true" aria-label="${t('Next area')}">❯</button>
      </nav><div class="chapter-count">◀　${this.chapterIndex+1} / ${areas.length}　▶</div></section>`;
    this.container.querySelector('#btn-back')!.addEventListener('click', () => this.goBack());
    this.container.querySelector('.chapter-prev')!.addEventListener('click', () => this.turnChapter(-1));
    this.container.querySelector('.chapter-next')!.addEventListener('click', () => this.turnChapter(1));
    const carousel = this.container.querySelector<HTMLElement>('.chapter-carousel')!;
    let start: Touch | undefined;
    carousel.addEventListener('touchstart', e => { start = e.touches.length === 1 ? e.touches[0] : undefined; }, { passive: true });
    carousel.addEventListener('touchend', e => {
      if (!start) return;
      const end = Array.from(e.changedTouches).find(t => t.identifier === start!.identifier);
      if (end) {
        const dx = end.clientX - start.clientX, dy = end.clientY - start.clientY;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          e.preventDefault(); // A swipe changes the poster; it doesn't enter the stage map.
          this.turnChapter(dx < 0 ? 1 : -1);
        }
      }
      start = undefined;
    }, { passive: false });
    areas.forEach((area, i) => {
      const card = this.container.querySelector<HTMLButtonElement>(`[data-chapter="${i}"]`)!;
      card.querySelector('strong')!.textContent = t(area?.name ?? 'Waterpark Trail');
      card.onclick = () => {
        if (i !== this.chapterIndex) this.turnChapter(i - this.chapterIndex);
        else if (area) this.openStoryArea(area);
        else { this.chosenArea = null; this.audio.playSfx('ui_select'); this.showScreen('level-select'); }
      };
    });
  }

  private renderCredits(): void {
    const finale = this.previousScreen === 'victory';
    this.container.innerHTML = `
      <section class="arcade-sheet credits-screen" aria-labelledby="credits-heading">
        <div class="credits-postcard">
          <header><div><small>${t('Angry Potato · Credits')}</small><h2 id="credits-heading">${t('Built by me and my kids')}</h2></div>
            <img src="${getPotatoPortraitDataUrl('happy')}" alt=""></header>
          <dl>
            <dt>${t('Stratos')}</dt><dd>${t('Producer & Creative Director')}</dd>
            <dt>${t('Dimitris')}</dt><dd>${t('Art Director & Game Designer')}</dd>
            <dt>${t('Christos')}</dt><dd>${t('Playtester')}</dd>
          </dl>
          <button class="arcade-fight" id="credits-done" type="button" data-focusable="true" data-default-focus="true">
            ${finale ? `${t('Continue')} ▶` : `↩ ${t('Title Screen')}`}</button>
        </div>
      </section>`;
    this.container.querySelector('#credits-done')!.addEventListener('click', () => this.goBack());
  }

  private renderLevelSelect(): void {
    if (this.chosenArea) {
      this.renderStoryLevels(this.chosenArea);
      return;
    }
    const defaultLevelId = this.save.isLevelUnlocked(this.chosenLevelId)
      ? this.chosenLevelId
      : Math.min(10, this.save.getData().highestUnlockedLevel);

    const stops: TrailStop[] = CAMPAIGN_LEVELS.map((lv, i) => {
      const open = this.save.isLevelUnlocked(lv.id);
      const x = i < 5 ? 10 + 20 * i : 90 - 20 * (i - 5);
      const y = i < 5 ? 28 + (i % 2) * 9 : 72 - (i % 2) * 6;
      const badge = !open ? '🔒' : this.save.isLevelCompleted(lv.id) ? '★' : lv.id;
      return { id: String(lv.id), label: lv.name, portrait: getVeggiePortraitDataUrl(lv.enemyKind, true),
        badge: String(badge), x, y, open, selected: lv.id === defaultLevelId };
    });
    this.mountTrail('Waterpark Trail', stops, 'M10 28Q20 28 30 37T50 28T70 37T90 28Q101 46 90 66Q80 63 70 72T50 66T30 72T10 66', id => {
      this.chosenLevelId = Number(id);
      this.showScreen('weapon-select');
    });
  }

  private renderStoryLevels(area: StoryArea): void {
    const cleared = this.save.getData().completedStoryStages;
    const selected = this.storyLevel ?? nextStoryStage(area, cleared);
    const rows = Math.ceil(area.levels.length / 5);
    const columns = Math.ceil(area.levels.length / rows);
    const stops = area.levels.map((stage, i) => {
      const row = Math.floor(i / columns);
      const column = row % 2 ? columns - 1 - i % columns : i % columns;
      const boss = stage.encounters[stage.encounters.length - 1].boss!;
      if (!this.bossPortraits.has(boss)) {
        this.bossPortraits.set(boss, meatSheet(boss).toDataURL());
      }
      return { id: stage.id, label: stage.name, portrait: this.bossPortraits.get(boss)!,
        badge: cleared.includes(stage.id) ? '★' : String(i + 1), open: true, selected: stage.id === selected.id,
        x: (column + .5) * 100 / columns, y: (row + (column % 2 ? .44 : .59)) * 100 / rows };
    });
    let path = `M${stops[0].x} ${stops[0].y}`;
    for (let i = 1; i < stops.length; i++) {
      const prev = stops[i - 1], next = stops[i];
      const mid = (prev.x + next.x) / 2;
      path += ` C${mid} ${prev.y + 10} ${mid} ${next.y - 10} ${next.x} ${next.y}`;
    }
    this.mountTrail(area.name, stops, path, id => {
      const level = area.levels.find(stage => stage.id === id)!;
      this.storyLevel = level;
      this.showScreen('weapon-select');
    });
    this.container.querySelector('.trail-map')!.classList.add('meat-route');
  }

  private mountTrail(title: string, stops: TrailStop[], path: string, choose: (id: string) => void): void {
    this.container.innerHTML = trailScreen(title, stops, path);
    this.container.querySelector('#btn-back')!.addEventListener('click', () => this.goBack());
    for (const btn of this.container.querySelectorAll<HTMLButtonElement>('[data-level-id]')) {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        this.audio.unlock();
        this.audio.playSfx('ui_select');
        choose(btn.dataset.levelId!);
      });
    }
  }

  private openLineup(): void {
    this.focusables = [];
    this.input.setGameplayInputEnabled(false);
    if (this.chosenArea && this.storyLevel?.id === 'poolside-bbq-ambush') this.audio.preloadPoolsideFilm();
    const title = this.chosenArea ? this.storyLevel!.name : CAMPAIGN_LEVELS[this.chosenLevelId - 1].name;
    new PartyLineup(this.container, title, this.save, this.audio, !!this.chosenArea,
      this.chosenArea ? 'bat' : this.chosenWeaponId, this.activatingPad, this.partyDraft, (draft, start) => {
        this.partyDraft = draft;
        this.input.setGameplayInputEnabled(true);
        if (!start) { this.showScreen('level-select'); return; }
        if (this.chosenArea) {
          this.showScreen('story-brawl');
          this.callbacks.onOpenStoryStage(this.chosenArea, this.storyLevel!, draft);
        } else {
          this.chosenWeaponId = draft.workshop.shown[draft.roster[0].slot];
          this.save.setSelectedWeapon(this.chosenWeaponId);
          this.showScreen('playing');
          this.callbacks.onStartGame('campaign', this.chosenLevelId, this.chosenWeaponId, draft);
        }
      });
  }

  private turnWorkbench(direction: number): void {
    const next = (WEAPON_ORDER.indexOf(this.benchWeapon) + direction + WEAPON_ORDER.length) % WEAPON_ORDER.length;
    this.benchWeapon = WEAPON_ORDER[next];
    this.audio.unlock();
    this.audio.playSfx('ui_move', { pitchJitter: .04 });
    this.render();
  }

  private renderWeaponSelect(): void {
    const weapon = WEAPONS[this.benchWeapon];
    const unlocked = this.save.isWeaponUnlocked(weapon.id);
    const unlockLevel = CAMPAIGN_LEVELS[weapon.unlockAfterLevel - 1];
    const chalkMarks = WEAPON_ORDER.map(id => `<i class="${id === weapon.id ? 'chosen' : ''}"></i>`).join('');
    const cost = t('Costs one stamina bolt');
    this.container.innerHTML = `<section class="workshop" aria-label="${t('Weapon workshop')}">
      <button class="workshop-back" id="btn-back" aria-label="${t('Back')}" data-focusable="true">↩</button>
      <div class="chalk-lettering" aria-live="polite"><small>${t('Potato’s Workshop')}</small><h2>${t(weapon.name)}</h2>
        <em>${t(weapon.heavyName)} <span class="heavy-price" title="${cost}" aria-label="${cost}">ϟ</span></em>
        ${unlocked ? `<button class="bench-fight" id="btn-fight" data-focusable="true" data-default-focus="true">▶ ${t('Fight!')}</button>` :
          `<span class="bench-lock"><img src="${getVeggiePortraitDataUrl(unlockLevel.enemyKind, true)}" alt="">${t('Beat {stage} to unlock', { stage: t(unlockLevel.name) })}</span>`}
      </div>
      <div class="bench-demo">
        <div class="bench-figure${unlocked ? '' : ' unearned'}">
          <canvas class="bench-preview" width="656" height="430" aria-label="${t('Potato demonstrating {move}', { move: t(weapon.heavyName) })}"></canvas>
          ${unlocked ? '' : weaponPadlock()}
        </div>
        ${weaponStats(weapon)}
      </div>
      <nav class="bench-browse" aria-label="${t('Browse weapons')}">
        <button id="bench-prev" aria-label="${t('Previous weapon')}" data-focusable="true">❮</button>
        <span class="chalk-marks" aria-hidden="true">${chalkMarks}</span>
        <button id="bench-next" aria-label="${t('Next weapon')}" data-focusable="true" data-default-focus="${!unlocked}">❯</button>
      </nav></section>`;
    animateWeaponPreview(this.container.querySelector<HTMLCanvasElement>('.bench-preview')!, weapon);
    this.container.querySelector('#btn-back')!.addEventListener('click', () => this.goBack());
    this.container.querySelector('#bench-prev')!.addEventListener('click', () => this.turnWorkbench(-1));
    this.container.querySelector('#bench-next')!.addEventListener('click', () => this.turnWorkbench(1));
    this.container.querySelector('#btn-fight')?.addEventListener('click', () => {
      if (!this.save.isWeaponUnlocked(weapon.id)) return;
      this.chosenWeaponId = weapon.id;
      this.audio.unlock();
      this.audio.playSfx('ui_select');
      this.save.setSelectedWeapon(weapon.id);
      this.screen = 'playing';
      this.render();
      this.callbacks.onStartGame(this.chosenMode, this.chosenLevelId, weapon.id);
    });
  }

  private padDescription(): string {
    const name = this.input.getConnectedGamepadName();
    return name ? `${name} · ${t(PROFILE_NAMES[this.input.getGamepadProfile()])}` : t('Press a controller button to connect');
  }

  private selectSettingsTab(tab: SettingsTab): void {
    const focusedTab = document.activeElement?.closest('.tab-strip');
    this.cancelRebind();
    this.settingsTab = tab;
    this.audio.playSfx('ui_move');
    this.render();
    if (focusedTab) this.container.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
  }

  private stepSettingsTab(direction: number): void {
    const next = (SETTINGS_TABS.indexOf(this.settingsTab) + direction + SETTINGS_TABS.length) % SETTINGS_TABS.length;
    this.selectSettingsTab(SETTINGS_TABS[next]);
  }

  private applyPadConfig(): void {
    const { gamepadPreset, gamepadOverrides, gamepadMenuSwaps } = this.save.getData();
    this.input.setGamepadConfig(gamepadPreset, gamepadOverrides, gamepadMenuSwaps);
  }

  private menuController(controllers = this.input.menuControllers()) {
    return controllers.find(pad => pad.key === this.menuControllerKey) ??
      controllers.find(pad => pad.index === this.input.primaryPadIndex) ?? controllers[0];
  }

  private updateMenuControllerRows(): void {
    const controllers = this.input.menuControllers();
    const pad = this.menuController(controllers);
    const select = this.container.querySelector('#btn-menu-controller')!;
    const swap = this.container.querySelector<HTMLButtonElement>('#btn-menu-swap')!;
    const label = pad ? `${pad.name} · #${pad.index + 1}` : t('No controller connected');
    select.querySelector('small')!.textContent = pad ? t(PROFILE_NAMES[pad.profile]) : '';
    select.querySelector('b')!.textContent = controllers.length > 1 ? `‹ ${label} ›` : label;
    select.setAttribute('aria-disabled', String(controllers.length < 2));
    swap.dataset.controllerKey = pad?.key ?? '';
    swap.setAttribute('aria-disabled', String(!pad));
    const enabled = !!pad && this.save.getData().gamepadMenuSwaps[pad.key] === true;
    swap.setAttribute('aria-pressed', String(enabled));
    swap.querySelector('b')!.textContent = t(enabled ? 'On' : 'Off');
  }

  private cycleSetting(setting: string, direction: number): void {
    this.cancelRebind();
    const data = this.save.getData();
    if (setting === 'menu-controller') {
      const controllers = this.input.menuControllers();
      if (controllers.length < 2) return;
      const index = controllers.findIndex(pad => pad.key === this.menuController(controllers)?.key);
      this.menuControllerKey = controllers[(index + direction + controllers.length) % controllers.length].key;
      this.updateMenuControllerRows();
      this.audio.playSfx('ui_move');
      return;
    }
    if (setting === 'language') {
      const available = Object.keys(LANGUAGES) as Language[];
      const next = (available.indexOf(data.language) + direction + available.length) % available.length;
      this.save.setLanguage(available[next]);
      setLanguage(available[next]);
      this.callbacks.onLanguageChange();
    } else if (setting === 'scheme') {
      const next = (CONTROL_SCHEMES.indexOf(data.selectedControl) + direction + CONTROL_SCHEMES.length) % CONTROL_SCHEMES.length;
      this.save.setControlScheme(CONTROL_SCHEMES[next]);
      this.input.setPreference(CONTROL_SCHEMES[next]);
    } else {
      const next = (PAD_PRESETS.indexOf(data.gamepadPreset) + direction + PAD_PRESETS.length) % PAD_PRESETS.length;
      this.save.setGamepadPreset(PAD_PRESETS[next]);
      this.applyPadConfig();
    }
    this.audio.playSfx('ui_move');
    this.render();
  }

  private settingsList(): string {
    if (import.meta.env.DEV && this.settingsTab === 'Debug') {
      const enabled = easyKillingEnabled();
      return `<li><button id="btn-easy-killing" class="option-row" data-focusable="true" aria-pressed="${enabled}">
        <span>${t('Easy killing')}<small>${t('Defeat any enemy in one hit')}</small></span><b>${t(enabled ? 'On' : 'Off')}</b></button></li>`;
    }
    const data = this.save.getData();
    if (this.settingsTab === 'Language') {
      return `<li><button type="button" class="option-row" data-cycle="language" data-focusable="true">
        <span>${t('Language')}<small>${Object.values(LANGUAGES).join(' · ')}</small></span>
        <b>‹ <span lang="${data.language}">${LANGUAGES[data.language]}</span> ›</b>
      </button></li>`;
    }
    if (this.settingsTab === 'Video') {
      return `<li><button type="button" id="btn-fullscreen" class="option-row" data-focusable="true">
        <span>${t('Fullscreen')}<small role="status"></small></span><b>…</b></button></li>`;
    }
    if (this.settingsTab === 'Sound') {
      return (['master', 'music', 'sfx'] as const).map(channel => {
        const pct = Math.round(data.volumes[channel] * 100);
        const label = { master: 'Master volume', music: 'Music', sfx: 'Sound effects' }[channel];
        return `<li><label class="volume-setting"><span>${t(label)}</span>
          <input type="range" min="0" max="100" value="${pct}" data-focusable="true" data-vol="${channel}">
          <output id="vol-val-${channel}">${pct}%</output></label></li>`;
      }).join('');
    }
    if (this.settingsTab === 'Game') {
      return `<li><button id="btn-kid-mode" class="option-row" data-focusable="true" aria-pressed="${data.kidModeUnlockAll}">
        <span>${t('Kid Mode')}<small>${t('Unlock all stages and weapons')}</small></span><b>${t(data.kidModeUnlockAll ? 'On' : 'Off')}</b></button></li>
        <li><button id="btn-reset-save" class="option-row" data-focusable="true"><span>${t('Reset progress')}</span><b>↺</b></button></li>`;
    }
    const preset = data.gamepadPreset === 'auto' ? 'Auto' : PROFILE_NAMES[data.gamepadPreset];
    const rebinds = ACTION_ROWS.map(({ action, label, keyboard }) => {
      const listening = this.rebindingAction === action;
      return `<li><button data-rebind="${action}" data-focusable="true" class="option-row${listening ? ' listening' : ''}">
        <span>${t(label)}<small>${keyboard}</small></span><b>${listening ? t('Press a button…') : this.input.buttonLabel(action)}</b></button></li>`;
    }).join('');
    return `<li><button class="option-row" data-cycle="scheme" data-focusable="true"><span>${t('Input device')}</span><b>‹ ${t(data.selectedControl)} ›</b></button></li>
      <li><button class="option-row" data-cycle="preset" data-focusable="true"><span>${t('Controller layout')}<small id="pad-description"></small></span><b>‹ ${t(preset)} ›</b></button></li>
      <li><button type="button" id="btn-menu-controller" class="option-row" data-cycle="menu-controller" data-focusable="true"><span>${t('Menu controller')}<small></small></span><b></b></button></li>
      <li><button type="button" id="btn-menu-swap" class="option-row" data-focusable="true"><span>${t('Swap Confirm and Back')}<small>${t('Only affects menus on the selected controller')}</small></span><b></b></button></li>
      <li class="setting-note">${t('Move: left stick / D-pad · WASD / arrows')}</li>
      ${rebinds}
      <li><button id="btn-reset-keys" class="option-row" data-focusable="true"><span>${t('Reset keys')}<small>${t('Restore Auto layout and default controller buttons')}</small></span><b>↺</b></button></li>
      <li class="setting-note" id="gp-last-btn"></li>`;
  }

  private renderSettings(): void {
    if (this.debugTimer !== null) window.clearInterval(this.debugTimer);
    this.debugTimer = null;
    const tab = this.settingsTab;
    const tabs = SETTINGS_TABS.map(name => `<button type="button" role="tab" data-tab="${name}" id="tab-${name}"
      aria-controls="settings-panel" aria-selected="${tab === name}" tabindex="${tab === name ? 0 : -1}">${t(name)}</button>`).join('');
    this.container.innerHTML = `<section class="arcade-sheet options-screen">
      <header class="arcade-header"><h2>${t('Options')}</h2><button id="btn-back" data-focusable="true" aria-label="${t('Back')}">↩</button></header>
      <div class="options-book"><nav class="tab-strip" aria-label="${t('Settings categories')}">
        <button data-step="-1" aria-label="${t('Previous category')}">LB</button>
        <div role="tablist" aria-label="${t('Categories')}">${tabs}</div>
        <button data-step="1" aria-label="${t('Next category')}">RB</button></nav>
        <div id="settings-panel" role="tabpanel" aria-labelledby="tab-${tab}"><ul class="settings-list">${this.settingsList()}</ul></div>
        <p class="options-hint" role="status">${t(this.rebindingAction ? 'Press a button to bind · D-pad left or Esc to cancel' : 'LB / RB or PgUp / PgDn: category · ↑ ↓: choose · ← →: adjust')}</p>
      </div></section>`;

    this.container.querySelector('#btn-back')!.addEventListener('click', () => this.goBack());
    this.container.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(button => {
      button.onclick = () => this.selectSettingsTab(button.dataset.tab as SettingsTab);
    });
    if (tab === 'Video') {
      this.videoPanel = new AbortController();
      bindFullscreen(this.container.querySelector('#btn-fullscreen')!, this.videoPanel.signal,
        () => this.audio.playSfx('ui_select'));
    }
    const tabStrip = this.container.querySelector<HTMLElement>('.tab-strip')!;
    tabStrip.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(button => {
      button.onclick = () => this.stepSettingsTab(Number(button.dataset.step));
    });
    tabStrip.onkeydown = event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault(); event.stopPropagation();
        this.stepSettingsTab(event.key === 'ArrowRight' ? 1 : -1);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault(); event.stopPropagation();
        this.container.querySelector<HTMLElement>('#settings-panel [data-focusable]')?.focus();
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.stopPropagation(); // Let the native tab button receive its click.
      }
    };
    this.container.querySelectorAll<HTMLInputElement>('[data-vol]').forEach(slider => {
      slider.oninput = () => {
        const ch = slider.dataset.vol as keyof SaveData['volumes'];
        this.save.setVolume(ch, slider.valueAsNumber / 100);
        this.audio.setVolumes(this.save.getData().volumes);
        this.container.querySelector(`#vol-val-${ch}`)!.textContent = `${slider.value}%`;
      };
    });
    this.container.querySelectorAll<HTMLButtonElement>('[data-cycle]').forEach(button => {
      button.onclick = () => this.cycleSetting(button.dataset.cycle!, 1);
    });
    this.container.querySelectorAll<HTMLButtonElement>('[data-rebind]').forEach(button => {
      button.onclick = () => {
        const action = button.dataset.rebind as GamepadAction;
        const alreadyListening = this.rebindingAction === action;
        this.cancelRebind();
        if (!alreadyListening) {
          this.rebindingAction = action;
          const profile = this.input.getGamepadProfile();
          this.input.startButtonCapture(index => {
            this.rebindingAction = null;
            this.save.setGamepadBinding(profile, action, index);
            this.applyPadConfig();
            this.audio.playSfx('ui_select');
            this.render();
          });
        }
        this.render();
      };
    });
    this.container.querySelector('#btn-reset-keys')?.addEventListener('click', () => {
      this.cancelRebind();
      this.save.resetKeys();
      this.applyPadConfig();
      this.audio.playSfx('ui_select');
      this.render();
      this.container.querySelector('.options-hint')!.textContent = t('Default controller buttons restored.');
    });
    this.container.querySelector('#btn-kid-mode')?.addEventListener('click', () => {
      this.save.setKidModeUnlockAll(!this.save.getData().kidModeUnlockAll);
      this.audio.playSfx('ui_select');
      this.render();
    });
    if (import.meta.env.DEV) {
      this.container.querySelector('#btn-easy-killing')?.addEventListener('click', () => {
        setEasyKilling(!easyKillingEnabled());
        this.audio.playSfx('ui_select');
        this.render();
      });
    }
    this.container.querySelector('#btn-reset-save')?.addEventListener('click', () => {
      this.audio.playSfx('ui_back');
      this.save.resetProgress();
      this.chosenWeaponId = 'sword';
      this.chosenLevelId = 1;
      this.render();
    });
    if (tab === 'Controls') {
      this.container.querySelector('#pad-description')!.textContent = this.padDescription();
      const swap = this.container.querySelector<HTMLButtonElement>('#btn-menu-swap')!;
      swap.addEventListener('click', () => {
        const key = swap.dataset.controllerKey;
        if (!key || !this.input.menuControllers().some(pad => pad.key === key)) return;
        this.menuControllerKey = key;
        this.save.setGamepadMenuSwap(key, !this.save.getData().gamepadMenuSwaps[key]);
        this.applyPadConfig();
        this.audio.playSfx('ui_select');
        this.updateMenuControllerRows();
      });
      const tester = this.container.querySelector('#gp-last-btn')!;
      const updateTester = () => {
        this.updateMenuControllerRows();
        tester.textContent = this.input.getLiveGamepadDebug();
      };
      updateTester();
      this.debugTimer = window.setInterval(updateTester, 100);
    }
  }

  private campPortrait(mood: 'happy' | 'grumpy' | 'dazed') {
    const slot = this.partyDraft?.roster[0]?.slot;
    return familyPortrait(slot && this.partyDraft ? this.partyDraft.workshop.heroes[slot] : 'angry', mood);
  }

  private renderPaused(): void {
    const theme = this.chosenMode === 'endless' ? 'colosseum' : CAMPAIGN_LEVELS[this.chosenLevelId - 1].theme;
    const backdrop = new URL(`./art/arenas/${theme}.jpg`, document.baseURI);
    this.container.innerHTML = campScreen({
      headline: 'Paused', portrait: this.campPortrait('grumpy'), portraitAlt: '', backdrop: backdrop.href,
      detail: this.callbacks.missingPlayers() ? t('Reconnect {players} and press Start, or visit the workshop to change the party.', { players: this.callbacks.missingPlayers()! }) :
        (this.partyDraft?.roster.length ?? 0) > 1 ? 'To revive a partner, stand beside them and hold F, Help, or the top face button.' : undefined,
      actions: [
        arcadeChoice('btn-resume', '▶', 'Resume', true),
        arcadeChoice('btn-restart', '↻', 'Restart'),
        arcadeChoice('btn-change-weapon', '⚔', 'Workshop'),
        arcadeChoice('btn-settings', '⚙', 'Options'),
        arcadeChoice('btn-quit', '⌂', 'Title Screen'),
      ].join(''),
    });

    this.container.querySelector('#btn-resume')?.addEventListener('click', () => {
      if (this.callbacks.missingPlayers()) return;
      this.audio.playSfx('ui_select');
      this.screen = 'playing';
      this.render();
      this.callbacks.onResumeGame();
    });

    this.container.querySelector('#btn-restart')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      if (this.callbacks.missingPlayers()) { this.showScreen('weapon-select'); return; }
      this.screen = 'playing';
      this.render();
      this.callbacks.onStartGame(this.chosenMode, this.chosenLevelId, this.chosenWeaponId, this.partyDraft);
    });

    this.container.querySelector('#btn-change-weapon')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.showScreen('weapon-select');
    });

    this.container.querySelector('#btn-settings')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.showScreen('settings');
    });

    this.container.querySelector('#btn-quit')?.addEventListener('click', () => {
      this.audio.playSfx('ui_back');
      this.showScreen('title');
    });
  }

  private renderEndDialog(won: boolean): void {
    const s = this.lastSummary;
    if (!s) return;

    const unlockedWeapon = s.newlyUnlockedWeapon ? WEAPONS[s.newlyUnlockedWeapon] : null;
    const mins = Math.floor(s.elapsedSec / 60);
    const secs = Math.floor(s.elapsedSec % 60)
      .toString()
      .padStart(2, '0');

    const hasNextLevel = won && s.mode === 'campaign' && s.levelId < CAMPAIGN_LEVELS.length;
    const nextArea = won && s.isFinalWaterslideVictory ? STORY_BRAWL_AREAS[0] : null;
    const theme = s.mode === 'endless' ? 'colosseum' : CAMPAIGN_LEVELS[s.levelId - 1].theme;
    const headline = won ? (s.isFinalWaterslideVictory ? 'Waterpark Champion!' : 'Victory!') : 'Game Over';
    const badge = theme === 'colosseum'
      ? (s.isNewEndlessRecord ? '★ New record' : t('Wave {wave}', { wave: s.wave }))
      : `${t(s.levelName)} · ${t(LANDMARKS[theme][s.trailLeg])}`;
    const setting = s.mode === 'campaign' ? `trails/${theme}` : `arenas/${theme}`;
    const backdrop = new URL(`./art/${setting}.jpg`, document.baseURI);
    this.container.innerHTML = campScreen({
      headline, badge, outcome: won ? 'victory' : 'defeat', backdrop: backdrop.href,
      sectionX: s.mode === 'campaign' ? s.trailLeg * 50 : 50,
      portrait: this.campPortrait(won ? 'happy' : 'dazed'), portraitAlt: '',
      tally: `<dl class="camp-tally"><div><dt>${t('Mashed')}</dt><dd>${s.kills}</dd></div><div><dt>${t('Combo')}</dt><dd>${s.maxCombo}×</dd></div><div><dt>${t('Time')}</dt><dd>${mins}:${secs}</dd></div></dl>`,
      prize: unlockedWeapon ? `<div class="camp-prize"><img src="${getWeaponIconDataUrl(unlockedWeapon.id)}" alt=""><span>${t('★ Unlocked: {weapon}', { weapon: t(unlockedWeapon.name) })}</span></div>` : '',
      actions: [
        hasNextLevel ? arcadeChoice('btn-next-level', '▶', 'Next Stage', true) : '',
        nextArea ? arcadeChoice('btn-next-area', '▶', t('Continue to {stage}', { stage: t(nextArea.name) }), true) : '',
        arcadeChoice('btn-retry', '↻', won ? 'Replay' : 'Try Again', !hasNextLevel && !nextArea),
        arcadeChoice('btn-weapons', '⚔', 'Workshop'),
        s.mode === 'campaign' ? arcadeChoice('btn-levels', '⚑', 'Trail Map') : '',
        arcadeChoice('btn-home', '⌂', 'Title Screen'),
      ].join(''),
    });

    if (nextArea) this.container.querySelector('#btn-next-area')!.addEventListener('click', () => this.openStoryArea(nextArea));
    this.container.querySelector('#btn-next-level')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.chosenLevelId = Math.min(10, s.levelId + 1);
      if (s.newlyUnlockedWeapon) {
        this.chosenWeaponId = s.newlyUnlockedWeapon;
        this.save.setSelectedWeapon(s.newlyUnlockedWeapon);
      }
      this.showScreen('weapon-select');
    });

    this.container.querySelector('#btn-retry')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.screen = 'playing';
      this.render();
      this.callbacks.onStartGame(s.mode, s.levelId, this.chosenWeaponId, this.partyDraft);
    });

    this.container.querySelector('#btn-weapons')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.showScreen('weapon-select');
    });

    this.container.querySelector('#btn-levels')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.showScreen('level-select');
    });

    this.container.querySelector('#btn-home')?.addEventListener('click', () => {
      this.audio.playSfx('ui_back');
      this.showScreen('title');
    });
  }
}
