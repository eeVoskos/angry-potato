import { familyPortrait, familyTexture } from '../art/familyCast';
import type { AudioManager } from '../audio/audioManager';
import { heroVoice } from '../data/audioManifest';
import { HEROES, heroNames, type HeroId } from '../data/heroes';
import { CAMPAIGN_LEVELS } from '../data/levels';
import { WEAPONS, WEAPON_ORDER } from '../data/weapons';
import { t } from '../i18n/index';
import { SEAT_COLORS, type Seat, type Slot } from '../meat/contracts';
import { PartyInput, type PartyRoster } from '../meat/partyInput';
import type { SaveManager } from '../storage/saveManager';
import type { WeaponId } from '../types';
import { animateWeaponPreview, weaponPadlock, weaponStats } from './weaponPreview';
import './partyLineup.css';

const SLOTS = [1, 2, 3, 4] as const;
type Step = 'hero' | 'weapon' | 'confirm' | 'ready';
const steps: Step[] = ['hero', 'weapon', 'confirm', 'ready'];
export interface PartyDraft {
  roster: PartyRoster;
  workshop: { heroes: Record<Slot, HeroId>; shown: Record<Slot, WeaponId> };
}
type Action = 'prev' | 'next' | 'yes' | 'back';
const stepLabels: Record<Step, string> = { hero: 'Choose hero', weapon: 'Choose weapon', confirm: 'Confirm loadout', ready: 'Ready!' };

export class PartyLineup {
  private readonly input: PartyInput;
  private readonly stage: Record<Slot, Step> = { 1: 'hero', 2: 'hero', 3: 'hero', 4: 'hero' };
  private readonly heroes: Record<Slot, HeroId>;
  private readonly gear: Record<Slot, WeaponId>;
  private seats: Seat[];
  private readonly root = document.createElement('section');
  private readonly strips: HTMLElement;
  private readonly listeners = new AbortController();
  private raf = 0;
  private closed = false;
  private tabNavigation = false;
  private clicked?: HTMLButtonElement;

  constructor(host: HTMLElement, title: string, private readonly save: SaveManager, private readonly audio: AudioManager,
    private readonly loaner: boolean, initialWeapon: WeaponId, padIndex: number | undefined, draft: PartyDraft | undefined,
    private readonly finish: (draft: PartyDraft, start: boolean) => void) {
    this.input = new PartyInput(draft?.roster, () => this.save.getData().gamepadMenuSwaps);
    this.input.claimLead(padIndex);
    this.seats = this.input.poll(false).seats;
    this.heroes = {1:'angry', 2:'sweet', 3:'fries', 4:'crisp', ...draft?.workshop.heroes};
    this.gear = {1:initialWeapon, 2:initialWeapon, 3:initialWeapon, 4:initialWeapon, ...draft?.workshop.shown};
    this.root.className = 'party-lineup';
    this.root.tabIndex = -1;
    this.root.setAttribute('aria-label', t('Choose your party'));
    this.root.innerHTML = `<header><button class="lineup-exit" data-choice="map" aria-label="${t('Back to level map')}">⚑ ${t('Map')}</button>
      <div><small>${t('Potato’s workshop')}</small><h2></h2></div><b>${t('Choose your party')}</b></header>
      <div class="lineup-strips"></div><footer>${t('Arrows / stick: choose　·　Enter / Confirm: accept　·　Esc / Back: return')}</footer>`;
    this.root.querySelector('h2')!.textContent = t(title);
    this.strips = this.root.querySelector('.lineup-strips')!;
    host.replaceChildren(this.root);
    this.root.addEventListener('keydown', e => { if (e.key === 'Tab') this.tabNavigation = true; }, {signal:this.listeners.signal});
    this.root.addEventListener('click', e => {
      const btn = (e.target as Element).closest<HTMLButtonElement>('button[data-choice]');
      if (btn && !btn.disabled) this.clicked = btn;
    }, {signal:this.listeners.signal});
    this.draw();
    this.root.focus({preventScroll:true});
    this.raf = requestAnimationFrame(this.tick);
  }

  private available(slot: Slot) {
    return (this.loaner && this.gear[slot] === 'bat') || this.save.isWeaponUnlocked(this.gear[slot]);
  }

  private close(start: boolean) {
    if (this.closed) return;
    this.closed = true;
    const roster = this.input.snapshot();
    // A seat that left while previewing a lock can still join later on the trail.
    if (start) for (const slot of SLOTS) {
      if (!this.available(slot)) this.gear[slot] = this.loaner ? 'bat' : 'sword';
    }
    cancelAnimationFrame(this.raf);
    this.input.dispose();
    this.listeners.abort();
    this.root.remove();
    this.finish({ roster, workshop: { heroes: { ...this.heroes }, shown: { ...this.gear } } }, start);
  }

  private change(slot: Slot, action: Action) {
    const step = this.stage[slot], index = steps.indexOf(step);
    if (action === 'back') {
      this.audio.playSfx('ui_back');
      // Unready goes straight back to an editable weapon, not another confirmation prompt.
      if (step === 'ready') this.stage[slot] = 'weapon';
      else if (index) this.stage[slot] = steps[index - 1];
      else if (slot === this.seats[0]?.slot) this.close(false);
      else this.input.leave(slot);
    } else if (action === 'yes') {
      if (step === 'ready') return;
      if (step !== 'hero' && !this.available(slot)) { this.audio.playSfx('ui_back'); return; }
      this.stage[slot] = steps[index + 1];
      this.audio.playSfx(step === 'hero' ? heroVoice(this.heroes[slot], 'effort') : 'ui_select');
    } else {
      if (step === 'confirm' || step === 'ready') return;
      const delta = action === 'prev' ? -1 : 1;
      if (step === 'hero') this.heroes[slot] = HEROES[(HEROES.indexOf(this.heroes[slot]) + delta + HEROES.length) % HEROES.length];
      else this.gear[slot] = WEAPON_ORDER[(WEAPON_ORDER.indexOf(this.gear[slot]) + delta + WEAPON_ORDER.length) % WEAPON_ORDER.length];
      this.audio.playSfx('ui_move');
    }
  }

  private settle() {
    if (this.closed) return;
    if (this.seats.length && this.seats.every(s => s.connected && this.stage[s.slot] === 'ready')) this.close(true);
    else this.draw();
  }

  private click(btn: HTMLButtonElement) {
    const cmd = btn.dataset.choice!;
    if (cmd === 'map') { this.close(false); return; }
    const slot = Number(btn.closest<HTMLElement>('[data-seat]')!.dataset.seat) as Slot;
    if (cmd === 'join') this.input.addKeyboard(true, slot);
    else if (cmd === 'remove') this.input.leave(slot);
    else if (slot === this.input.keyboardSlot) this.change(slot, cmd as Action);
  }

  private refreshRoster() {
    this.seats = this.input.snapshot().map(s => ({ slot: s.slot, connected: s.connected, label: s.pad ? 'Controller' : 'Keyboard' }));
  }

  private tick = () => {
    const old = this.seats;
    const f = this.input.poll(true, true);
    this.seats = f.seats;
    let dirty = old.length !== f.seats.length || old.some((s,i) => s.slot !== f.seats[i]?.slot || s.connected !== f.seats[i]?.connected);
    for (const s of this.seats) {
      if (!s.connected || !old.some(p => p.slot === s.slot && p.connected)) this.stage[s.slot] = 'hero';
    }
    const focused = document.activeElement;
    const tabClick = f.keyboardConfirm && this.tabNavigation && focused instanceof HTMLButtonElement && this.root.contains(focused);
    const button = this.clicked ?? (tabClick ? focused : undefined);
    this.clicked = undefined;
    if (button && button.isConnected && !button.disabled) {
      this.click(button);
      dirty = true;
    } else if (f.keyboardConfirm && !this.input.keyboardSlot) {
      const missingLead = this.seats.some(s => s.slot === 1 && !s.connected);
      this.input.addKeyboard(true, missingLead ? 1 : undefined);
      dirty = true;
    }
    for (const { slot, connected } of f.seats) {
      if (!connected || this.closed || (button && slot === this.input.keyboardSlot)) continue;
      const dir = f.directions[slot];
      let action: Action;
      if (f.backs[slot]) action = 'back';
      else if (f.confirms[slot]) action = 'yes';
      else if (dir) action = dir === 'left' || dir === 'up' ? 'prev' : 'next';
      else continue;
      if (slot === this.input.keyboardSlot) this.tabNavigation = false;
      this.change(slot, action);
      dirty = true;
    }
    if (dirty && !this.closed) this.refreshRoster();
    if (dirty) this.settle();
    if (!this.closed) this.raf = requestAnimationFrame(this.tick);
  };

  private draw() {
    const focused = document.activeElement as HTMLElement | null;
    const oldChoice = focused?.dataset.choice, oldSlot = focused?.closest<HTMLElement>('[data-seat]')?.dataset.seat;
    const free = SLOTS.find(slot => !this.seats.some(s => s.slot === slot));
    for (const slot of SLOTS) {
      const seat = this.seats.find(s => s.slot === slot);
      const hero = this.heroes[slot], weapon = WEAPONS[this.gear[slot]], step = this.stage[slot];
      const open = this.available(slot);
      const locked = step === 'weapon' && !open;
      const canJoin = !this.input.keyboardSlot && (slot === free || (!!seat && !seat.connected));
      const key = [seat?.connected, hero, weapon.id, step, canJoin, locked].join('/');
      const strip = this.strips.children[slot - 1] as HTMLElement ?? document.createElement('article');
      if (strip.dataset.key === key) continue;
      strip.dataset.key = key; strip.dataset.seat = String(slot); strip.dataset.hero = hero; strip.dataset.weapon = weapon.id;
      strip.dataset.step = !seat ? 'empty' : !seat.connected ? 'missing' : step;
      strip.dataset.locked = String(locked);
      strip.style.setProperty('--seat', SEAT_COLORS[slot - 1]);
      const number = `<b class="strip-number">P${slot}</b>`;
      if (!seat || !seat.connected) {
        strip.innerHTML = `${number}<div class="strip-ghost" aria-hidden="true"><img alt=""><span>?</span></div><h3>${t(seat ? 'Unplugged' : 'Jump in!')}</h3>
          <p>${t(seat ? 'Reconnect + Start' : 'Press Start or Confirm')}</p>
          ${canJoin ? `<button data-choice="join">${t(seat ? 'Take seat' : 'Enter / join')}</button>` : ''}
          ${seat && this.seats.some(s => s.connected) ? `<button data-choice="remove">${t('Free seat')}</button>` : ''}`;
        strip.querySelector('img')!.src = familyPortrait(hero);
      } else {
        const choosing = step === 'hero' || step === 'weapon';
        const device = t(slot === this.input.keyboardSlot ? 'Keys / touch' : 'Pad');
        const heroName = t(heroNames[hero]), weaponName = t(weapon.name);
        strip.innerHTML = `${number}<span class="strip-device">${device}</span><small>${t(stepLabels[step])}</small>
          <div class="strip-portrait${locked ? ' unearned' : ''}">
            <canvas width="656" height="430" aria-label="${t('{hero} holding {weapon}', { hero: heroName, weapon: weaponName })}"></canvas>
            ${locked ? weaponPadlock() : ''}
          </div>
          <h3>${heroName}</h3><p>${weaponName}</p>
          ${step === 'weapon' || step === 'confirm' ? weaponStats(weapon) : ''}
          <div class="strip-controls">${choosing ? `<button data-choice="prev" aria-label="${t('Previous')}">❮</button>` : ''}
          ${step === 'ready' ? `<b class="ready-stamp">✓ ${t('Ready')}</b>` : `<button data-choice="yes"${locked ? ' disabled' : ''}>${t(locked ? 'Locked' : step === 'confirm' ? 'Ready!' : step === 'weapon' ? 'Equip' : 'Pick')}</button>`}
          ${choosing ? `<button data-choice="next" aria-label="${t('Next')}">❯</button>` : ''}</div>
          <small class="strip-note">${locked ? t('Beat {stage} to unlock', { stage: t(CAMPAIGN_LEVELS[weapon.unlockAfterLevel - 1].name) }) :
            t(step === 'weapon' ? weapon.heavyName : step === 'ready' ? 'Waiting for party' : '')}</small>
          <button class="strip-back" data-choice="back" aria-label="${t('P{slot} back one step', { slot })}">↶ ${t('Back')}</button>`;
        if (slot !== this.input.keyboardSlot) {
          // A pad's prompts explain its controls; the keyboard cannot confirm on its behalf.
          for (const button of strip.querySelectorAll('button')) {
            button.disabled = true;
            button.classList.add('pad-prompt');
          }
        }
      }
      if (!strip.parentNode) this.strips.append(strip);
      const canvas = strip.querySelector('canvas');
      if (canvas) animateWeaponPreview(canvas, weapon, familyTexture(hero, 'grumpy').image, hero);
    }
    if (oldChoice && oldSlot && !focused?.isConnected) {
      (this.strips.querySelector<HTMLElement>(`[data-seat="${oldSlot}"] [data-choice="${oldChoice}"]:enabled`) ?? this.root).focus({preventScroll:true});
    }
  }
}
