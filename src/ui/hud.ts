import { getPotatoPortraitDataUrl, getVeggiePortraitDataUrl, getWeaponIconDataUrl, type PotatoMood } from '../art/spriteFactory';
import { CAMPAIGN_LEVELS } from '../data/levels';
import { MOB } from '../game/mobCombat';
import { WEAPONS } from '../data/weapons';
import type { HudSnapshot, WeaponId } from '../types';

function iconMeter(id: string, label: string, count: number, outline: string): string {
  const marks = Array.from({ length: count }, (_, i) => `<use href="#${id}-shape" x="${i * 25}"/>`).join('');
  return `<svg class="icon-meter ${id}" id="${id}" role="meter" aria-label="${label}" aria-valuemin="0" viewBox="0 0 ${count * 25} 24">
    <title>${label}</title><defs><path id="${id}-shape" d="${outline}"/><g id="${id}-marks">${marks}</g>
      <clipPath id="${id}-clip"><rect id="${id}-fill" width="100%" height="24"/></clipPath></defs>
    <use href="#${id}-marks" fill="#44343d" stroke="#fff0bd" stroke-width="2.4"/>
    <use href="#${id}-marks" fill="currentColor" clip-path="url(#${id}-clip)"/>
    <use href="#${id}-marks" fill="none" stroke="#392835" stroke-width="1.4"/>
  </svg>`;
}

export class HudView {
  private container: HTMLElement;
  private root: HTMLDivElement;
  private portraitImg: HTMLImageElement;
  private hpMeter: SVGSVGElement;
  private hpFill: SVGRectElement;
  private angerMeter: SVGSVGElement;
  private angerFill: SVGRectElement;
  private staminaMeter: SVGSVGElement;
  private staminaFill: SVGRectElement;
  private weaponIcon: HTMLImageElement;
  private angerReadyBanner: HTMLElement;
  private progressPill: HTMLElement;
  private bossCard: HTMLElement;
  private bossName: HTMLElement;
  private bossSub: HTMLElement;
  private bossFill: HTMLElement;
  private comboBadge: HTMLElement;
  private bannerEl: HTMLElement;
  private bannerTitle: HTMLElement;
  private bannerSub: HTMLElement;
  private lastWeapon: WeaponId | null = null;

  private lastMood: PotatoMood | null = null;

  constructor(container: HTMLElement, onPauseClick: () => void) {
    this.container = container;
    this.root = document.createElement('div');
    this.root.className = 'hud-root hidden';
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="hero-status">
          <div class="hero-badge"><img class="hud-portrait" id="hud-portrait" alt="Angry Potato">
            <img class="badge-weapon" id="hud-weapon" alt=""></div>
          <div class="hero-vitals">
            ${iconMeter('hud-hp', 'Health', 6, 'M12 21C8 17 2 13 2 8Q2 2 7 2Q10 2 12 6Q15 1 19 3Q25 6 20 13Z')}
            <div class="hero-reserves">${iconMeter('hud-anger', 'Anger', 5, 'M7 21Q1 18 4 11L7 14Q6 7 12 2Q12 8 16 10L18 6Q26 17 17 21Z')}
            ${iconMeter('hud-stamina', 'Heavy attack stamina', 2, 'M12 2h9l-7 8h6L6 23l4-10H4z')}</div>
            <div class="anger-ready-banner hidden" id="hud-anger-ready"></div>
          </div>
        </div>

        <div class="hud-center">
          <div class="progress-pill" id="hud-progress">CARROTS LEFT: 20</div>
          <div class="boss-bar-card hidden" id="hud-boss-card">
            <div class="boss-bar-title">
              <span class="boss-bar-name" id="hud-boss-name">GIANT CARROT</span>
              <span class="boss-bar-sub" id="hud-boss-sub">BOSS</span>
            </div>
            <div class="boss-bar-track"><div class="boss-bar-fill" id="hud-boss-fill" style="width:100%"></div></div>
          </div>
          <div class="hud-banner hidden" id="hud-banner">
            <div class="hud-banner-title" id="hud-banner-title"></div>
            <div class="hud-banner-sub" id="hud-banner-sub"></div>
          </div>
        </div>

        <div class="hud-right">
          <div class="combo-badge hidden" id="hud-combo">3 HIT!</div>
          <button class="pause-icon-btn" id="hud-pause-btn" type="button" aria-label="Pause">II</button>
        </div>
      </div>

    `;

    this.container.appendChild(this.root);

    this.portraitImg = this.root.querySelector('#hud-portrait') as HTMLImageElement;
    this.hpMeter = this.root.querySelector<SVGSVGElement>('#hud-hp')!;
    this.hpFill = this.root.querySelector<SVGRectElement>('#hud-hp-fill')!;
    this.angerMeter = this.root.querySelector<SVGSVGElement>('#hud-anger')!;
    this.angerFill = this.root.querySelector<SVGRectElement>('#hud-anger-fill')!;
    this.staminaMeter = this.root.querySelector<SVGSVGElement>('#hud-stamina')!;
    this.staminaMeter.setAttribute('aria-valuemax', '100');
    this.staminaFill = this.root.querySelector<SVGRectElement>('#hud-stamina-fill')!;
    this.weaponIcon = this.root.querySelector<HTMLImageElement>('#hud-weapon')!;
    this.angerReadyBanner = this.root.querySelector('#hud-anger-ready') as HTMLElement;
    this.progressPill = this.root.querySelector('#hud-progress') as HTMLElement;
    this.bossCard = this.root.querySelector('#hud-boss-card') as HTMLElement;
    this.bossName = this.root.querySelector('#hud-boss-name') as HTMLElement;
    this.bossSub = this.root.querySelector('#hud-boss-sub') as HTMLElement;
    this.bossFill = this.root.querySelector('#hud-boss-fill') as HTMLElement;
    this.comboBadge = this.root.querySelector('#hud-combo') as HTMLElement;
    this.bannerEl = this.root.querySelector('#hud-banner') as HTMLElement;
    this.bannerTitle = this.root.querySelector('#hud-banner-title') as HTMLElement;
    this.bannerSub = this.root.querySelector('#hud-banner-sub') as HTMLElement;

    const pauseBtn = this.root.querySelector('#hud-pause-btn') as HTMLButtonElement;
    pauseBtn.addEventListener('click', onPauseClick);
  }

  setVisible(show: boolean): void {
    this.root.classList.toggle('hidden', !show);
  }

  update(snap: HudSnapshot): void {
    const mood: PotatoMood = snap.angerReady ? 'furious' : snap.anger >= 45 ? 'angry' : 'grumpy';
    if (mood !== this.lastMood) {
      this.lastMood = mood;
      this.portraitImg.src = getPotatoPortraitDataUrl(mood);
      this.portraitImg.classList.toggle('furious', mood === 'furious');
    }

    const hpPct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
    this.hpFill.setAttribute('width', `${hpPct}%`);
    this.hpMeter.setAttribute('aria-valuemax', String(snap.maxHp));
    this.hpMeter.setAttribute('aria-valuenow', String(snap.hp));
    this.hpMeter.classList.toggle('low', hpPct <= 30);
    this.angerFill.setAttribute('width', `${snap.anger}%`);
    this.angerMeter.setAttribute('aria-valuemax', '100');
    this.angerMeter.setAttribute('aria-valuenow', String(snap.anger));
    this.staminaFill.setAttribute('width', `${snap.stamina}%`);
    this.staminaMeter.setAttribute('aria-valuenow', String(Math.floor(snap.stamina)));
    if (this.lastWeapon !== snap.weaponId) {
      this.lastWeapon = snap.weaponId;
      this.weaponIcon.src = getWeaponIconDataUrl(snap.weaponId);
      this.weaponIcon.alt = WEAPONS[snap.weaponId].name;
    }
    this.angerReadyBanner.classList.toggle('hidden', !snap.angerReady);
    if (snap.angerReady) {
      const trigger = snap.activeControls === 'gamepad' ? snap.explosionButton : snap.activeControls === 'touch' ? '✹' : 'E';
      this.angerReadyBanner.textContent = `${trigger} · ✹`;
      this.angerReadyBanner.setAttribute('aria-label', 'Potato Explosion ready!');
    }

    if (snap.bossActive) {
      this.progressPill.classList.add('hidden');
      this.bossCard.classList.remove('hidden');
      this.bossName.textContent = snap.bossName;
      this.bossSub.textContent = snap.bossSubtitle;
      const bossPct = Math.max(0, Math.min(100, (snap.bossHp / Math.max(1, snap.bossMaxHp)) * 100));
      this.bossFill.style.width = `${bossPct.toFixed(1)}%`;
    } else {
      this.bossCard.classList.add('hidden');
      this.progressPill.classList.remove('hidden');
      if (snap.mode === 'campaign') {
        if (this.progressPill.dataset.stage !== String(snap.levelNumber)) {
          const level = CAMPAIGN_LEVELS[snap.levelNumber - 1];
          this.progressPill.innerHTML = `<span class="trail-dots" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="trail-location"></span>
            <img class="objective-face" alt="${MOB[level.enemyKind].role}" title="${MOB[level.enemyKind].role}" src="${getVeggiePortraitDataUrl(level.enemyKind, false)}">
            <span class="trail-objective"></span>`;
          this.progressPill.dataset.stage = String(snap.levelNumber);
        }
        this.progressPill.classList.toggle('road-open', snap.trailOpen);
        this.progressPill.querySelector('.trail-location')!.textContent = snap.landmark;
        this.progressPill.querySelector('.trail-objective')!.textContent = snap.trailOpen ? '👣 ›' : `× ${snap.encounterLeft}`;
        this.progressPill.querySelectorAll('.trail-dots i').forEach((dot, i) => dot.classList.toggle('reached', i <= snap.trailLeg));
        this.progressPill.setAttribute('aria-label', snap.trailOpen ? `Path open. Walk right to ${snap.landmark}` : `${snap.landmark}: ${snap.encounterLeft} enemies remaining`);
      } else {
        this.progressPill.classList.remove('road-open');
        delete this.progressPill.dataset.stage;
        this.progressPill.removeAttribute('aria-label');
        this.progressPill.textContent = `ENDLESS WAVE ${snap.wave} • MASHED: ${snap.kills}`;
      }
    }

    if (snap.combo >= 2) {
      this.comboBadge.classList.remove('hidden');
      this.comboBadge.textContent = `${snap.combo} HIT COMBO!`;
    } else {
      this.comboBadge.classList.add('hidden');
    }

    if (snap.bannerText) {
      this.bannerEl.classList.remove('hidden');
      this.bannerTitle.textContent = snap.bannerText;
      this.bannerSub.textContent = snap.bannerSubtext ?? '';
    } else {
      this.bannerEl.classList.add('hidden');
    }

  }
}
