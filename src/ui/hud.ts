import { getVeggiePortraitDataUrl } from '../art/spriteFactory';
import { CAMPAIGN_LEVELS } from '../data/levels';
import { VEGGIE_CREWS, veggieWaveRole } from '../data/veggieRoles';
import type { HudSnapshot } from '../types';
import { FightObjective, FightParty, pauseButton } from './fightHud';
import { t } from '../i18n/index';

export class HudView {
  private readonly root = document.createElement('div');
  private readonly party: FightParty;
  private readonly objective: FightObjective;
  private readonly comboBadge: HTMLElement;
  private readonly bannerEl: HTMLElement;
  private readonly bannerTitle: HTMLElement;
  private readonly bannerSub: HTMLElement;

  constructor(container: HTMLElement, onPauseClick: () => void) {
    this.root.className = 'hud-root hidden';
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="fight-party"></div>
        <div class="hud-center">
          <div class="combo-badge hidden" id="hud-combo"></div>
          <div class="hud-banner hidden" id="hud-banner">
            <div class="hud-banner-title" id="hud-banner-title"></div>
            <div class="hud-banner-sub" id="hud-banner-sub"></div>
          </div>
        </div>
        <div class="hud-right"></div>
      </div>`;
    this.party = new FightParty(this.root.querySelector('.fight-party')!);
    this.objective = new FightObjective(this.root.querySelector('.hud-center')!);
    this.root.querySelector('.hud-right')!.append(pauseButton(onPauseClick));
    this.comboBadge = this.root.querySelector('#hud-combo')!;
    this.bannerEl = this.root.querySelector('#hud-banner')!;
    this.bannerTitle = this.root.querySelector('#hud-banner-title')!;
    this.bannerSub = this.root.querySelector('#hud-banner-sub')!;
    container.append(this.root);
  }

  setVisible(show: boolean): void {
    this.root.classList.toggle('hidden', !show);
  }

  refreshLanguage(): void {
    this.root.querySelector('.pause-icon-btn')!.setAttribute('aria-label', t('Pause'));
  }

  update(snap: HudSnapshot): void {
    const trigger = snap.activeControls === 'gamepad' ? snap.explosionButton : snap.activeControls === 'touch' ? '✹' : 'E';
    const multi = snap.party.length > 1;
    this.party.update(snap.party.map(p => ({
      ...p, readyTrigger: p.hp && p.anger >= 100 ? (multi ? p.trigger : trigger) : null, reviveProgress: p.revive / 1.5,
    })));
    if (snap.bossActive) {
      this.objective.showBoss(snap.bossName, snap.bossSubtitle, snap.bossHp, snap.bossMaxHp);
    } else if (snap.mode === 'campaign') {
      const kind = CAMPAIGN_LEVELS[snap.levelNumber - 1].enemyKind;
      const role = veggieWaveRole(snap.trailLeg, 0);
      const place = t(snap.landmark);
      this.objective.showTrail({
        stops: 3, leg: snap.trailLeg, location: place, open: snap.trailOpen,
        objective: snap.trailOpen ? '👣 ›' : `× ${snap.encounterLeft}`,
        label: snap.trailOpen ? t('Path open. Walk right to {place}', { place }) :
          t('{place}: {count} enemies remaining', { place, count: snap.encounterLeft }),
        face: getVeggiePortraitDataUrl(kind, false, role), faceName: t(VEGGIE_CREWS[kind].names[role]),
      });
    } else {
      this.objective.showText(t('ENDLESS WAVE {wave} • MASHED: {count}', { wave: snap.wave, count: snap.kills }));
    }

    this.comboBadge.classList.toggle('hidden', snap.combo < 2);
    if (snap.combo >= 2) this.comboBadge.textContent = t('{count} HIT COMBO!', { count: snap.combo });
    this.bannerEl.classList.toggle('hidden', !snap.bannerText);
    if (snap.bannerText) {
      this.bannerTitle.textContent = t(snap.bannerText, { wave: snap.wave });
      this.bannerSub.textContent = t(snap.bannerSubtext ?? '');
    }
  }
}
