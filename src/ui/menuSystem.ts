import {
  getPotatoPortraitDataUrl,
  getVeggiePortraitDataUrl,
  getWeaponIconDataUrl,
} from '../art/spriteFactory';
import type { AudioManager } from '../audio/audioManager';
import { CAMPAIGN_LEVELS } from '../data/levels';
import { LANDMARKS } from '../data/trail';
import { WEAPON_ORDER, WEAPONS } from '../data/weapons';
import type { InputManager } from '../input/inputManager';
import { PROFILE_NAMES } from '../input/gamepadLayout';
import { animateWeaponPreview } from './weaponPreview';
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
  onStartGame: (mode: GameMode, levelId: number, weaponId: WeaponId) => void;
  onResumeGame: () => void;
  onShowcaseLevel: (levelId: number, weaponId: WeaponId) => void;
}

function arcadeChoice(id: string, icon: string, label: string, primary = false): string {
  return `<button id="${id}" data-focusable="true" data-default-focus="${primary}" type="button"><b aria-hidden="true">${icon}</b> ${label}</button>`;
}

const SETTINGS_TABS = ['Sound', 'Controls', 'Game'] as const;
type SettingsTab = typeof SETTINGS_TABS[number];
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
  private chosenLevelId = 1;
  private chosenWeaponId: WeaponId = 'sword';
  private benchWeapon: WeaponId = 'sword';
  private lastSummary: RunSummary | null = null;

  private focusables: HTMLElement[] = [];
  private focusIndex = 0;
  private rebindingAction: GamepadAction | null = null;
  private debugTimer: number | null = null;
  private settingsTab: SettingsTab = 'Sound';
  // Back is index zero. Enter each list on its first setting and remember rows across tabs.
  private settingsFocus: Record<SettingsTab, number> = { Sound: 1, Controls: 1, Game: 1 };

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

    if (next === 'title') {
      this.audio.playMusic('menu_theme', true);
      this.callbacks.onShowcaseLevel(1, this.chosenWeaponId);
    } else if (next === 'level-select') {
      this.callbacks.onShowcaseLevel(this.chosenLevelId, this.chosenWeaponId);
    } else if (next === 'weapon-select') {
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
    if (this.screen === 'level-select') {
      this.showScreen('title');
    } else if (this.screen === 'weapon-select') {
      this.showScreen(this.chosenMode === 'campaign' ? 'level-select' : 'title');
    } else if (this.screen === 'settings' || this.screen === 'credits') {
      this.showScreen(this.previousScreen);
    } else if (this.screen === 'paused') {
      this.screen = 'playing';
      this.render();
      this.callbacks.onResumeGame();
    } else if (this.screen === 'victory' || this.screen === 'defeat') {
      this.showScreen(this.chosenMode === 'campaign' ? 'level-select' : 'title');
    }
  }

  private handleMenuInput(ev: MenuInputEvent): void {
    if (this.screen === 'playing') return;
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
      active?.click();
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
      if (currentEl?.dataset.cycle) this.cycleControl(currentEl.dataset.cycle, ev.type === 'right' ? 1 : -1);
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
    } else if (ev.type === 'right') {
      nextIdx = (this.focusIndex + 1) % this.focusables.length;
    } else if (ev.type === 'left') {
      nextIdx = (this.focusIndex - 1 + this.focusables.length) % this.focusables.length;
    } else if (ev.type === 'down') {
      nextIdx = Math.min(this.focusables.length - 1, this.focusIndex + 1);
    } else if (ev.type === 'up') {
      nextIdx = Math.max(0, this.focusIndex - 1);
    }

    if (nextIdx !== this.focusIndex) {
      this.focusIndex = nextIdx;
      this.applyFocusVisuals();
      if (this.screen === 'settings') this.focusables[nextIdx].focus({ preventScroll: true });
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
    const restoreRowFocus = this.screen === 'settings' && this.focusables.includes(document.activeElement as HTMLElement);
    if (this.screen === 'playing') {
      this.container.innerHTML = '';
      this.focusables = [];
      return;
    }

    switch (this.screen) {
      case 'title':
        this.renderTitle();
        break;
      case 'credits':
        this.renderCredits();
        break;
      case 'level-select':
        this.renderLevelSelect();
        break;
      case 'weapon-select':
        this.renderWeaponSelect();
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
        <div class="title-ink"><h1><span>ANGRY</span>POTATO</h1>
          <nav class="arcade-choices" aria-label="Main menu">
            ${arcadeChoice('btn-mode-campaign', '▶', 'Play', true)}
            ${arcadeChoice('btn-mode-endless', '∞', 'Endless')}
            ${arcadeChoice('btn-settings', '⚙', 'Options')}
            ${arcadeChoice('btn-credits', '★', 'Credits')}
          </nav>
        </div>
      </div>`;

    this.container.querySelector('#btn-mode-campaign')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playSfx('ui_select');
      this.chosenMode = 'campaign';
      this.showScreen('level-select');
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
  }

  private renderCredits(): void {
    const finale = this.previousScreen === 'victory';
    this.container.innerHTML = `
      <section class="arcade-sheet credits-screen" aria-labelledby="credits-heading">
        <div class="credits-postcard">
          <header><div><small>Angry Potato · Credits</small><h2 id="credits-heading">Built by me and my kids</h2></div>
            <img src="${getPotatoPortraitDataUrl('happy')}" alt=""></header>
          <dl>
            <dt>Stratos</dt><dd>Producer &amp; Creative Director</dd>
            <dt>Dimitris</dt><dd>Art Director &amp; Game Designer</dd>
            <dt>Christos</dt><dd>Playtester</dd>
          </dl>
          <button class="arcade-fight" id="credits-done" type="button" data-focusable="true" data-default-focus="true">
            ${finale ? 'Continue ▶' : '↩ Title Screen'}</button>
        </div>
      </section>`;
    this.container.querySelector('#credits-done')!.addEventListener('click', () => this.goBack());
  }

  private renderLevelSelect(): void {
    const defaultLevelId = this.save.isLevelUnlocked(this.chosenLevelId)
      ? this.chosenLevelId
      : Math.min(10, this.save.getData().highestUnlockedLevel);

    const stops = CAMPAIGN_LEVELS.map((lv, i) => {
      const open = this.save.isLevelUnlocked(lv.id);
      const x = i < 5 ? 10 + 20 * i : 90 - 20 * (i - 5);
      const y = i < 5 ? 28 + (i % 2) * 9 : 72 - (i % 2) * 6;
      const badge = !open ? '🔒' : this.save.isLevelCompleted(lv.id) ? '★' : lv.id;
      return `<button class="trail-node" style="left:${x}%;top:${y}%" data-level-id="${lv.id}"
        data-focusable="${open}" data-default-focus="${lv.id === defaultLevelId}" aria-label="${lv.name}" ${open ? '' : 'disabled'}>
        <img src="${getVeggiePortraitDataUrl(lv.enemyKind, true)}" alt=""><b>${badge}</b><span>${lv.name}</span></button>`;
    }).join('');
    this.container.innerHTML = `<div class="trail-screen">
      <header class="arcade-header"><h2>Waterpark Trail</h2><button id="btn-back" aria-label="Back" data-focusable="true">↩</button></header>
      <div class="map-frame"><div class="trail-map"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M10 28Q20 28 30 37T50 28T70 37T90 28Q101 46 90 66Q80 63 70 72T50 66T30 72T10 66"/></svg>${stops}</div></div>
    </div>`;

    this.container.querySelector('#btn-back')?.addEventListener('click', () => this.goBack());

    this.container.querySelectorAll<HTMLButtonElement>('[data-level-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.levelId);
        if (!this.save.isLevelUnlocked(id)) return;
        this.audio.unlock();
        this.audio.playSfx('ui_select');
        this.chosenLevelId = id;
        this.showScreen('weapon-select');
      });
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
    const stats = (n: number) => '◆'.repeat(n) + '◇'.repeat(5 - n);
    this.container.innerHTML = `<section class="workshop" aria-label="Weapon workshop">
      <button class="workshop-back" id="btn-back" aria-label="Back" data-focusable="true">↩</button>
      <div class="chalk-lettering" aria-live="polite"><small>Potato’s Workshop</small><h2>${weapon.name}</h2>
        <em>${weapon.heavyName} <span class="heavy-price" title="Costs one stamina bolt" aria-label="Costs one stamina bolt">ϟ</span></em>
        <div class="chalk-stats"><span aria-label="Power ${weapon.statsDisplay.damage} of 5">⚔ ${stats(weapon.statsDisplay.damage)}</span>
          <span aria-label="Speed ${weapon.statsDisplay.speed} of 5">ϟ ${stats(weapon.statsDisplay.speed)}</span></div>
        ${unlocked ? `<button class="bench-fight" id="btn-fight" data-focusable="true" data-default-focus="true">▶ Fight!</button>` :
          `<span class="bench-lock"><img src="${getVeggiePortraitDataUrl(unlockLevel.enemyKind, true)}" alt="">🔒 Beat ${unlockLevel.name}</span>`}
      </div>
      <div class="bench-demo ${unlocked ? '' : 'unearned'}">
        <canvas class="bench-preview" width="656" height="430" aria-label="Potato demonstrating ${weapon.heavyName}"></canvas>
        ${unlocked ? '' : `<svg class="bench-padlock" viewBox="0 0 100 110" aria-hidden="true" focusable="false">
          <path d="M25 54V37a25 25 0 0 1 50 0v17" fill="none" stroke="#382935" stroke-width="17"/>
          <path d="M25 54V37a25 25 0 0 1 50 0v17" fill="none" stroke="#eee5cf" stroke-width="8"/>
          <rect x="9" y="46" width="82" height="57" rx="10" fill="#ffcb52" stroke="#382935" stroke-width="6"/>
          <path d="M19 60q0-5 5-5h39" fill="none" stroke="#fff1bb" stroke-width="4" stroke-linecap="round"/>
          <path d="M46 77a8 8 0 1 1 8 0l3 12H43Z" fill="#382935"/>
        </svg>`}
      </div>
      <nav class="bench-browse" aria-label="Browse weapons">
        <button id="bench-prev" aria-label="Previous weapon" data-focusable="true">❮</button>
        <span class="chalk-marks" aria-hidden="true">${chalkMarks}</span>
        <button id="bench-next" aria-label="Next weapon" data-focusable="true" data-default-focus="${!unlocked}">❯</button>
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
    return name ? `${name} · ${PROFILE_NAMES[this.input.getGamepadProfile()]}` : 'Press a controller button to connect';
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
    const { gamepadPreset, gamepadOverrides } = this.save.getData();
    this.input.setGamepadConfig(gamepadPreset, gamepadOverrides);
  }

  private cycleControl(setting: string, direction: number): void {
    this.cancelRebind();
    const data = this.save.getData();
    if (setting === 'scheme') {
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
    const data = this.save.getData();
    if (this.settingsTab === 'Sound') {
      return (['master', 'music', 'sfx'] as const).map(channel => {
        const pct = Math.round(data.volumes[channel] * 100);
        const label = { master: 'Master volume', music: 'Music', sfx: 'Sound effects' }[channel];
        return `<li><label class="volume-setting"><span>${label}</span>
          <input type="range" min="0" max="100" value="${pct}" data-focusable="true" data-vol="${channel}">
          <output id="vol-val-${channel}">${pct}%</output></label></li>`;
      }).join('');
    }
    if (this.settingsTab === 'Game') {
      return `<li><button id="btn-kid-mode" class="option-row" data-focusable="true" aria-pressed="${data.kidModeUnlockAll}">
        <span>Kid Mode<small>Unlock all stages and weapons</small></span><b>${data.kidModeUnlockAll ? 'On' : 'Off'}</b></button></li>
        <li><button id="btn-reset-save" class="option-row" data-focusable="true"><span>Reset progress</span><b>↺</b></button></li>`;
    }
    const preset = data.gamepadPreset === 'auto' ? 'Auto' : PROFILE_NAMES[data.gamepadPreset];
    const rebinds = ACTION_ROWS.map(({ action, label, keyboard }) => {
      const listening = this.rebindingAction === action;
      return `<li><button data-rebind="${action}" data-focusable="true" class="option-row${listening ? ' listening' : ''}">
        <span>${label}<small>${keyboard}</small></span><b>${listening ? 'Press a button…' : this.input.buttonLabel(action)}</b></button></li>`;
    }).join('');
    return `<li><button class="option-row" data-cycle="scheme" data-focusable="true"><span>Input device</span><b>‹ ${data.selectedControl} ›</b></button></li>
      <li><button class="option-row" data-cycle="preset" data-focusable="true"><span>Controller layout<small id="pad-description"></small></span><b>‹ ${preset} ›</b></button></li>
      <li class="setting-note">Move: left stick / D-pad · WASD / arrows</li>
      ${rebinds}
      <li><button id="btn-reset-keys" class="option-row" data-focusable="true"><span>Reset keys<small>Restore Auto layout and default controller buttons</small></span><b>↺</b></button></li>
      <li class="setting-note" id="gp-last-btn"></li>`;
  }

  private renderSettings(): void {
    if (this.debugTimer !== null) window.clearInterval(this.debugTimer);
    this.debugTimer = null;
    const tab = this.settingsTab;
    const tabs = SETTINGS_TABS.map(name => `<button type="button" role="tab" data-tab="${name}" id="tab-${name}"
      aria-controls="settings-panel" aria-selected="${tab === name}" tabindex="${tab === name ? 0 : -1}">${name}</button>`).join('');
    this.container.innerHTML = `<section class="arcade-sheet options-screen">
      <header class="arcade-header"><h2>Options</h2><button id="btn-back" data-focusable="true" aria-label="Back">↩</button></header>
      <div class="options-book"><nav class="tab-strip" aria-label="Settings categories">
        <button data-step="-1" aria-label="Previous category">LB</button>
        <div role="tablist" aria-label="Categories">${tabs}</div>
        <button data-step="1" aria-label="Next category">RB</button></nav>
        <div id="settings-panel" role="tabpanel" aria-labelledby="tab-${tab}"><ul class="settings-list">${this.settingsList()}</ul></div>
        <p class="options-hint" role="status">${this.rebindingAction ? 'Press a button to bind · D-pad left or Esc to cancel' : 'LB / RB or PgUp / PgDn: category · ↑ ↓: choose · ← →: adjust'}</p>
      </div></section>`;

    this.container.querySelector('#btn-back')!.addEventListener('click', () => this.goBack());
    this.container.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(button => {
      button.onclick = () => this.selectSettingsTab(button.dataset.tab as SettingsTab);
    });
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
      button.onclick = () => this.cycleControl(button.dataset.cycle!, 1);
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
      this.container.querySelector('.options-hint')!.textContent = 'Default controller buttons restored.';
    });
    this.container.querySelector('#btn-kid-mode')?.addEventListener('click', () => {
      this.save.setKidModeUnlockAll(!this.save.getData().kidModeUnlockAll);
      this.audio.playSfx('ui_select');
      this.render();
    });
    this.container.querySelector('#btn-reset-save')?.addEventListener('click', () => {
      this.audio.playSfx('ui_back');
      this.save.resetProgress();
      this.chosenWeaponId = 'sword';
      this.chosenLevelId = 1;
      this.render();
    });
    if (tab === 'Controls') {
      this.container.querySelector('#pad-description')!.textContent = this.padDescription();
      const tester = this.container.querySelector('#gp-last-btn')!;
      const updateTester = () => { tester.textContent = this.input.getLiveGamepadDebug(); };
      updateTester();
      this.debugTimer = window.setInterval(updateTester, 100);
    }
  }

  private renderPaused(): void {
    const theme = this.chosenMode === 'endless' ? 'colosseum' : CAMPAIGN_LEVELS[this.chosenLevelId - 1].theme;
    const backdrop = new URL(`./art/arenas/${theme}.jpg`, document.baseURI);
    this.container.innerHTML = `
      <section class="arcade-sheet camp-screen" style="--setting:url('${backdrop.href}')">
        <div class="camp-scene">
          <h2>Paused</h2>
          <img class="camp-hero" src="${getPotatoPortraitDataUrl('grumpy')}" alt="">
        </div>
        <nav class="arcade-choices camp-actions" aria-label="Pause menu">
          ${arcadeChoice('btn-resume', '▶', 'Resume', true)}
          ${arcadeChoice('btn-restart', '↻', 'Restart')}
          ${arcadeChoice('btn-change-weapon', '⚔', 'Workshop')}
          ${arcadeChoice('btn-settings', '⚙', 'Options')}
          ${arcadeChoice('btn-quit', '⌂', 'Title Screen')}
        </nav>
      </section>`;

    this.container.querySelector('#btn-resume')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.screen = 'playing';
      this.render();
      this.callbacks.onResumeGame();
    });

    this.container.querySelector('#btn-restart')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.screen = 'playing';
      this.render();
      this.callbacks.onStartGame(this.chosenMode, this.chosenLevelId, this.chosenWeaponId);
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
    const theme = s.mode === 'endless' ? 'colosseum' : CAMPAIGN_LEVELS[s.levelId - 1].theme;
    const headline = won ? (s.isFinalWaterslideVictory ? 'Waterpark Champion!' : 'Victory!') : 'Game Over';
    const badge = theme === 'colosseum'
      ? (s.isNewEndlessRecord ? '★ New record' : `Wave ${s.wave}`)
      : `${s.levelName} · ${LANDMARKS[theme][s.trailLeg]}`;
    const setting = s.mode === 'campaign' ? `trails/${theme}` : `arenas/${theme}`;
    const backdrop = new URL(`./art/${setting}.jpg`, document.baseURI);
    this.container.innerHTML = `
      <section class="arcade-sheet camp-screen ${won ? 'camp-victory' : 'camp-defeat'}" style="--setting:url('${backdrop.href}');--section-x:${s.mode === 'campaign' ? s.trailLeg * 50 : 50}%">
        <div class="camp-scene">
          <span class="camp-badge">${badge}</span><h2>${headline}</h2>
          <img class="camp-hero" src="${getPotatoPortraitDataUrl(won ? 'happy' : 'dazed')}" alt="${won ? 'Happy Potato' : 'Dazed Potato'}">
          <dl class="camp-tally"><div><dt>Mashed</dt><dd>${s.kills}</dd></div><div><dt>Combo</dt><dd>${s.maxCombo}×</dd></div><div><dt>Time</dt><dd>${mins}:${secs}</dd></div></dl>
          ${unlockedWeapon ? `<div class="camp-prize"><img src="${getWeaponIconDataUrl(unlockedWeapon.id)}" alt=""><span>★ Unlocked: ${unlockedWeapon.name}</span></div>` : ''}
        </div>
        <nav class="arcade-choices camp-actions" aria-label="${headline}">
          ${hasNextLevel ? arcadeChoice('btn-next-level', '▶', 'Next Stage', true) : ''}
          ${arcadeChoice('btn-retry', '↻', won ? 'Replay' : 'Try Again', !hasNextLevel)}
          ${arcadeChoice('btn-weapons', '⚔', 'Workshop')}
          ${s.mode === 'campaign' ? arcadeChoice('btn-levels', '⚑', 'Trail Map') : ''}
          ${arcadeChoice('btn-home', '⌂', 'Title Screen')}
        </nav>
      </section>`;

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
      this.callbacks.onStartGame(s.mode, s.levelId, this.chosenWeaponId);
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
