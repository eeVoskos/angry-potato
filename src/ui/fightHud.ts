import { familyPortrait } from '../art/familyCast';
import { getWeaponIconDataUrl } from '../art/spriteFactory';
import { heroNames, type HeroId } from '../data/heroes';
import { WEAPONS } from '../data/weapons';
import { SEAT_COLORS, type Slot } from '../meat/contracts';
import { getLanguage, t } from '../i18n/index';
import type { HudSnapshot, WeaponId } from '../types';

export type HudMood = 'grumpy' | 'angry' | 'furious';
type Vitals = Pick<HudSnapshot, 'hp' | 'maxHp' | 'anger' | 'stamina'>;
interface PartyVitals extends Vitals {
  slot: Slot;
  hero: HeroId;
  weapon: WeaponId;
  readyTrigger: string | null;
  reviveProgress: number;
}
let nextMeter = 0;

function iconMeter(className: string, label: string, count: number, outline: string): string {
  // SVG fragment references resolve against the whole document, even when
  // another area's HUD is hidden or several players have the same weapon.
  const id = `fight-meter-${++nextMeter}`;
  const marks = Array.from({ length: count }, (_, i) => `<use href="#${id}-shape" x="${i * 25}"/>`).join('');
  return `<svg class="icon-meter ${className}" role="meter" aria-label="${label}" aria-valuemin="0" viewBox="0 0 ${count * 25} 24">
    <title>${label}</title><defs><path id="${id}-shape" d="${outline}"/><g id="${id}-marks">${marks}</g>
      <clipPath id="${id}-clip"><rect width="100%" height="24"/></clipPath></defs>
    <use href="#${id}-marks" fill="#44343d" stroke="#fff0bd" stroke-width="2.4"/>
    <use href="#${id}-marks" fill="currentColor" clip-path="url(#${id}-clip)"/>
    <use href="#${id}-marks" fill="none" stroke="#392835" stroke-width="1.4"/>
  </svg>`;
}

class Meter {
  private readonly fill: SVGRectElement;
  private value = -1;
  private max = -1;

  constructor(private readonly svg: SVGSVGElement) {
    this.fill = svg.querySelector('rect')!;
  }

  update(value: number, max = 100): void {
    if (value === this.value && max === this.max) return;
    const pct = Math.max(0, Math.min(100, value / Math.max(1, max) * 100));
    this.fill.setAttribute('width', `${pct}%`);
    const spoken = this.svg.classList.contains('hud-stamina') ? Math.floor(value) : value;
    this.svg.setAttribute('aria-valuenow', String(spoken));
    if (max !== this.max) this.svg.setAttribute('aria-valuemax', String(max));
    if (this.svg.classList.contains('hud-hp')) this.svg.classList.toggle('low', pct <= 30);
    this.value = value;
    this.max = max;
  }
}

class HeroStatus {
  readonly element = document.createElement('div');
  private readonly portrait: HTMLImageElement;
  private readonly weapon: HTMLImageElement;
  private readonly ready: HTMLElement;
  private readonly notice: HTMLElement;
  private readonly hp: Meter;
  private readonly anger: Meter;
  private readonly stamina: Meter;
  private mood?: HudMood;
  private weaponId?: WeaponId;
  private readyTrigger: string | null = null;

  constructor(readonly hero: HeroId, slot: Slot) {
    const name = t(heroNames[hero]);
    this.element.className = 'hero-status';
    this.element.dataset.hero = hero;
    this.element.setAttribute('role', 'group');
    this.element.setAttribute('aria-label', `P${slot}: ${name}`);
    this.element.style.order = String(slot);
    this.element.style.setProperty('--seat', SEAT_COLORS[slot - 1]);
    this.element.innerHTML = `
      <div class="hero-badge"><img class="hud-portrait"><img class="badge-weapon" alt=""><b class="hud-seat-number">P${slot}</b></div>
      <div class="hero-vitals">
        ${iconMeter('hud-hp', t('Health'), 6, 'M12 21C8 17 2 13 2 8Q2 2 7 2Q10 2 12 6Q15 1 19 3Q25 6 20 13Z')}
        <div class="hero-reserves">
          ${iconMeter('hud-anger', t('Anger'), 5, 'M7 21Q1 18 4 11L7 14Q6 7 12 2Q12 8 16 10L18 6Q26 17 17 21Z')}
          ${iconMeter('hud-stamina', t('Heavy attack stamina'), 2, 'M12 2h9l-7 8h6L6 23l4-10H4z')}
        </div>
        <div class="hero-notices">
          <span class="anger-ready-banner hidden" aria-label="${t('Potato Explosion ready!')}"></span>
          <span class="hud-vital-note"></span>
        </div>
      </div>`;
    this.portrait = this.element.querySelector('.hud-portrait')!;
    this.portrait.alt = name;
    this.weapon = this.element.querySelector('.badge-weapon')!;
    this.ready = this.element.querySelector('.anger-ready-banner')!;
    this.notice = this.element.querySelector('.hud-vital-note')!;
    this.hp = new Meter(this.element.querySelector('.hud-hp')!);
    this.anger = new Meter(this.element.querySelector('.hud-anger')!);
    this.stamina = new Meter(this.element.querySelector('.hud-stamina')!);
  }

  update(vitals: PartyVitals): void {
    const { weapon, readyTrigger, reviveProgress } = vitals;
    this.hp.update(vitals.hp, vitals.maxHp);
    this.anger.update(vitals.anger);
    this.stamina.update(vitals.stamina);
    const mood = readyTrigger !== null ? 'furious' : vitals.anger >= 45 ? 'angry' : 'grumpy';
    if (mood !== this.mood) {
      this.mood = mood;
      this.portrait.src = familyPortrait(this.hero, mood);
      this.portrait.classList.toggle('furious', mood === 'furious');
    }
    if (weapon !== this.weaponId) {
      this.weaponId = weapon;
      this.weapon.src = getWeaponIconDataUrl(weapon);
      this.weapon.alt = t(WEAPONS[weapon].name);
    }
    if (readyTrigger !== this.readyTrigger) {
      this.readyTrigger = readyTrigger;
      this.ready.classList.toggle('hidden', readyTrigger === null);
      this.ready.textContent = readyTrigger === null ? '' : `${readyTrigger} · ✹`;
    }
    const note = vitals.hp ? '' : reviveProgress ? `${Math.round(reviveProgress * 100)}%` : t('Down');
    if (this.notice.textContent !== note) this.notice.textContent = note;
  }
}

export class FightParty {
  private readonly statuses = new Map<Slot, HeroStatus>();
  private language = getLanguage();

  constructor(private readonly element: HTMLElement) {
    element.setAttribute('role', 'group');
    element.setAttribute('aria-label', t('Party vitals'));
  }

  update(party: readonly PartyVitals[]): void {
    if (this.language !== getLanguage()) {
      this.language = getLanguage();
      this.element.setAttribute('aria-label', t('Party vitals'));
      this.element.replaceChildren();
      this.statuses.clear();
    }
    this.element.classList.toggle('multiseat', party.length > 1);
    for (const player of party) {
      let status = this.statuses.get(player.slot);
      if (status?.hero !== player.hero) {
        status?.element.remove();
        status = new HeroStatus(player.hero, player.slot);
        this.element.append(status.element);
        this.statuses.set(player.slot, status);
      }
      status.update(player);
    }
    for (const [slot, status] of this.statuses) {
      if (party.some(player => player.slot === slot)) continue;
      status.element.remove();
      this.statuses.delete(slot);
    }
  }
}

interface TrailObjective {
  stops: number;
  leg: number;
  location: string;
  objective: string;
  open: boolean;
  label: string;
  face: string;
  faceName: string;
}

export class FightObjective {
  private readonly pill = document.createElement('div');
  private readonly boss = document.createElement('div');
  private readonly bossName: HTMLElement;
  private readonly bossSub: HTMLElement;
  private readonly bossFill: HTMLElement;
  private readonly dots: HTMLElement;
  private readonly location: HTMLElement;
  private readonly objective: HTMLElement;
  private readonly face: HTMLImageElement;
  private faceUrl = '';

  constructor(parent: HTMLElement) {
    this.pill.className = 'progress-pill';
    this.pill.innerHTML = `<span class="trail-dots" aria-hidden="true"></span><span class="trail-location"></span>
      <img class="objective-face"><span class="trail-objective"></span>`;
    this.dots = this.pill.querySelector('.trail-dots')!;
    this.location = this.pill.querySelector('.trail-location')!;
    this.face = this.pill.querySelector('.objective-face')!;
    this.objective = this.pill.querySelector('.trail-objective')!;
    this.boss.className = 'boss-bar-card hidden';
    this.boss.setAttribute('role', 'meter');
    this.boss.setAttribute('aria-valuemin', '0');
    this.boss.innerHTML = `<div class="boss-bar-title"><span class="boss-bar-name"></span> <span class="boss-bar-sub"></span></div>
      <div class="boss-bar-track"><div class="boss-bar-fill"></div></div>`;
    this.bossName = this.boss.querySelector('.boss-bar-name')!;
    this.bossSub = this.boss.querySelector('.boss-bar-sub')!;
    this.bossFill = this.boss.querySelector('.boss-bar-fill')!;
    parent.prepend(this.pill, this.boss);
  }

  showBoss(name: string, subtitle: string, hp: number, max: number): void {
    name = t(name);
    subtitle = t(subtitle);
    this.pill.classList.add('hidden');
    this.boss.classList.remove('hidden');
    if (this.bossName.textContent !== name) {
      this.bossName.textContent = name;
      this.boss.setAttribute('aria-label', t('{name} health', { name }));
    }
    if (this.bossSub.textContent !== subtitle) this.bossSub.textContent = subtitle;
    this.boss.setAttribute('aria-valuenow', String(hp));
    this.boss.setAttribute('aria-valuemax', String(max));
    this.bossFill.style.width = `${Math.max(0, Math.min(100, hp / Math.max(1, max) * 100)).toFixed(1)}%`;
  }

  private showPill(): void {
    this.boss.classList.add('hidden');
    this.pill.classList.remove('hidden');
  }

  showTrail(data: TrailObjective): void {
    this.showPill();
    if (this.dots.parentElement !== this.pill) this.pill.replaceChildren(this.dots, this.location, this.face, this.objective);
    if (this.dots.childElementCount !== data.stops) this.dots.innerHTML = '<i></i>'.repeat(data.stops);
    for (let i = 0; i < this.dots.children.length; i++) this.dots.children[i].classList.toggle('reached', i <= data.leg);
    if (this.faceUrl !== data.face) {
      this.face.src = this.faceUrl = data.face;
    }
    if (this.face.alt !== data.faceName) this.face.alt = this.face.title = data.faceName;
    this.pill.classList.toggle('road-open', data.open);
    this.pill.setAttribute('aria-label', data.label);
    if (this.location.textContent !== data.location) this.location.textContent = data.location;
    if (this.objective.textContent !== data.objective) this.objective.textContent = data.objective;
  }

  showText(text: string): void {
    this.showPill();
    this.pill.classList.remove('road-open');
    this.pill.removeAttribute('aria-label');
    if (this.pill.textContent !== text) this.pill.textContent = text;
  }
}

export function pauseButton(onPause: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pause-icon-btn';
  button.setAttribute('aria-label', t('Pause'));
  button.textContent = 'II';
  button.addEventListener('click', onPause);
  return button;
}
