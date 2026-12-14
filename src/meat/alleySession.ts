import './meatHunt.css';
import type { WebGLRenderer } from 'three';
import { familyPortrait } from '../art/familyCast';
import { heroNames } from '../data/heroes';
import { t } from '../i18n/index';
import type { AudioManager } from '../audio/audioManager';
import { bossBeatSound, isMeatCue, stageTrack, type SfxId } from '../data/audioManifest';
import { FightObjective, FightParty, pauseButton } from '../ui/fightHud';
import { arcadeChoice, campScreen, stepMenuFocus } from '../ui/arcadeMenu';
import { Brawl, type BrawlEvent } from './brawl';
import { BOSS_NAMES, REGULAR_NAMES, isMeatBoss, type BrawlLevel, type FightView, type MeatBossKind, type Slot } from './contracts';
import type { StoryArea } from './levels';
import type { SaveManager } from '../storage/saveManager';
import { PartyInput, type PartyMenuFrame } from './partyInput';
import { PartyTouch } from './partyTouch';
import type { PartyDraft } from '../ui/partyLineup';
import { BrawlRenderer } from './renderer';
import { PoolsideFilm } from './poolsideFilm';
import { RescueFilm } from './rescueFilm';
import { FINALE, isRescueStage } from './rescueRoute';
import { kitchenCrew } from './kitchenCrews';
import { KITCHEN_BOSS_MOVE_NAMES } from './kitchenMoves';

type Page = 'play' | 'pause' | 'unplugged' | 'knockout' | 'boss-ko' | 'won' | 'lost';
const sounds: Partial<Record<BrawlEvent, SfxId>> = {
  light: 'swing_light', heavy: 'swing_heavy', hit_bat: 'hit_bat', hit_slice: 'hit_slice', hit_heavy: 'hit_heavy', block: 'shield_block',
  jump: 'jump', dodge: 'dodge', hurt: 'player_hurt', down: 'player_ko',
  bowl: 'hit_bat', stun: 'hit_heavy', ketchup: 'pickup_heal', revive: 'pickup_heal', clear: 'ui_select',
  explosion: 'potato_explosion', 'anger-full': 'anger_full',
  'guard-clank': 'fighters/pickle-block', 'baron-crash': 'fighters/baron-crash', 'baron-fork': 'fighters/baron-fork',
  'chop-ready': 'fighters/chop-ready', 'stacker-ready': 'fighters/stacker-ready', 'crew-ice-crack': bossBeatSound('hock'),
};
const bossHints: Record<MeatBossKind,string> = {
  colonel:'Two taps, then the slam. Dodge the downbeat!',
  baron:'Bait him into a bumper or bowl a sausage into him!',
  shortorder:'Follow the lane that just cleared!',
  doubledeck:'Hit the bottom half while the top is airborne!',
  ladle:'Follow behind the ladle. Swing when it sticks!',
  conductor:'Read the switch, then cross behind the steam!',
  hock:'Step off the skate marks before they crack!',
  steak:'Cross the first cut once it cools. Get behind the fork!',
};
const POOLSIDE = 'poolside-bbq-ambush';

export class AlleySession {
  private readonly root = document.createElement('section');
  private readonly input: PartyInput;
  private readonly listeners = new AbortController();
  private readonly renderer: BrawlRenderer;
  private readonly touch: PartyTouch;
  private readonly sheet: HTMLElement;
  private readonly hud: HTMLElement;
  private readonly party: FightParty;
  private readonly objective: FightObjective;
  private readonly resources: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly touchDevice = navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches;
  private game: Brawl | null = null;
  private opening: PoolsideFilm | null = null;
  private rescue: RescueFilm | null = null;
  private frame: PartyMenuFrame;
  private page: Page = 'play';
  private raf = 0;
  private now = 0;
  private sceneTime = 0;
  private lastFrame = performance.now();
  private bossMusic = false;
  private inTransit = false;
  private reinforcementUntil = 0;
  private soundAfter = new Map<SfxId, number>();

  constructor(host: HTMLElement, private readonly audio: AudioManager, private readonly area: StoryArea, private level: BrawlLevel,
    private readonly save: SaveManager, sharedRenderer: WebGLRenderer,
    private readonly onExit: (to: 'levels' | 'story-map' | 'workshop', level: BrawlLevel, draft?: PartyDraft) => void,
    private readonly draft: PartyDraft) {
    this.input = new PartyInput(draft.roster, () => this.save.getData().gamepadMenuSwaps);
    this.frame = this.input.poll(false);
    this.audio.preloadMeatFighters(this.level.encounters, this.level.id);
    if (this.level.id === POOLSIDE) this.audio.preloadPoolsideFilm();
    this.root.className = 'alley-session';
    this.root.tabIndex = -1;
    this.root.setAttribute('aria-label', t(area.name));
    this.root.innerHTML = `
      <canvas class="alley-canvas" aria-label="${t('Meat Hunt battlefield')}"></canvas>
      <div class="hud-root alley-hud" hidden>
        <div class="hud-top">
          <div class="fight-party"></div>
          <div class="hud-center">
            <small class="hud-banner-sub" data-resources></small>
            <small class="hud-banner-sub alley-hint" data-hint></small>
          </div>
          <div class="hud-right"></div>
        </div>
      </div>
      <div class="alley-touch-host"></div>
      <div class="alley-sheet"></div>`;
    host.append(this.root);
    this.sheet = this.root.querySelector('.alley-sheet')!;
    this.hud = this.root.querySelector('.alley-hud')!;
    this.party = new FightParty(this.hud.querySelector('.fight-party')!);
    this.objective = new FightObjective(this.hud.querySelector('.hud-center')!);
    this.resources = this.hud.querySelector('[data-resources]')!;
    this.hint = this.hud.querySelector('[data-hint]')!;
    this.hud.querySelector('.hud-right')!.append(pauseButton(() => this.choose('pause')));
    this.renderer = new BrawlRenderer(this.root.querySelector('canvas')!, audio, sharedRenderer, this.level);
    this.touch = new PartyTouch(this.root.querySelector('.alley-touch-host')!);
    this.sheet.addEventListener('click', event => {
      const target = (event.target as Element).closest<HTMLButtonElement>('button[data-choice]');
      if (!target || target.disabled) return;
      this.choose(target.dataset.choice!, event.detail > 0 ? 'pointer' : 'control');
    });
    this.sheet.addEventListener('focusin', event => {
      this.sheet.querySelector('.focused')?.classList.remove('focused');
      (event.target as HTMLElement).closest('button')?.classList.add('focused');
    });
    this.sheet.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const buttons = this.menuButtons();
      const edge = event.shiftKey ? buttons[0] : buttons.at(-1);
      if (edge !== document.activeElement) return;
      event.preventDefault();
      (event.shiftKey ? buttons.at(-1) : buttons[0])?.focus();
    });
    const pause = () => { if (this.page === 'play') this.setPage('pause'); };
    window.addEventListener('blur', pause, { signal: this.listeners.signal });
    window.addEventListener('resize', () => {
      if (!this.game || this.opening) this.drawOpeningStreet();
      else if (this.page !== 'play') this.renderer.draw(this.game.view, this.sceneTime, this.heroes);
    }, { signal: this.listeners.signal });
    document.addEventListener('visibilitychange', () => {
      if (this.rescue) {
        this.lastFrame = performance.now();
        if (document.hidden) this.audio.pauseMusic(); else this.audio.resumeMusic();
      } else if (document.hidden) pause();
    }, { signal: this.listeners.signal });
    this.drawOpeningStreet();
    this.beginStage();
    this.raf = requestAnimationFrame(this.tick);
  }

  private get connected(): Slot[] {
    return this.frame.seats.filter(s => s.connected).map(s => s.slot);
  }

  private get heroes() { return this.draft.workshop.heroes; }

  private get score() {
    return this.level.id === POOLSIDE || isRescueStage(this.level.id) ? this.level.id : 'sausage-alley';
  }

  private drawOpeningStreet(): void {
    this.renderer.draw({
      phase: 'travel', cameraLeft: 0, heroes: [], enemies: [], departures: [], landmark: this.level.name, encounterIndex: 0,
      remaining: 0, revives: 0, bowled: 0, pickups: [], waitingFor: [],
    }, 0);
  }

  private checkpointParty(): Slot[] {
    this.input.poll(false);
    this.input.removeDisconnected();
    this.frame = this.input.poll(false);
    if (!this.connected.length) {
      this.input.addKeyboard();
      this.frame = this.input.poll(false);
    }
    return this.connected;
  }

  private choose(action: string, origin: 'control' | 'pointer' | 'back' = 'control'): void {
    this.audio.unlock();
    const paused = this.page === 'pause' || this.page === 'unplugged';
    this.audio.playSfx(origin === 'back' || action === 'levels' || action === 'story-map' ? 'ui_back' : 'ui_select');
    if (action === 'next' && this.page === 'won') {
      const next = this.area.levels[this.area.levels.indexOf(this.level) + 1];
      if (!next) return;
      this.level = next;
      this.beginStage();
    } else if (action === 'start' && this.page === 'won') {
      this.beginStage();
    } else if (action === 'pause' && this.page === 'play') {
      this.setPage('pause');
    } else if (action === 'resume' && paused && !this.frame.seats.some(s => !s.connected)) {
      this.setPage('play');
      this.audio.resumeMusic();
    } else if (action === 'retry' && (paused || this.page === 'lost')) {
      // Snapshot slots only here. Unplugging cannot change a live boss's HP.
      this.closeOpening();
      this.game!.retryCheckpoint(this.checkpointParty());
      this.startCheckpointMusic();
      this.setPage('play');
    } else if ((action === 'levels' || action === 'story-map' || action === 'workshop') && this.page !== 'play') {
      const draft = { roster: this.input.snapshot(), workshop: this.draft.workshop };
      this.dispose();
      this.onExit(action, this.level, draft);
    }
  }

  private beginStage(): void {
    const slots = this.frame.seats.map(s => s.slot);
    this.game = new Brawl(this.level, slots, Math.random, this.draft.workshop.shown);
    this.now = this.sceneTime = 0;
    this.renderer.setStage(this.level);
    if (this.level.id === POOLSIDE) {
      const lead = this.heroes[slots[0]];
      this.opening = new PoolsideFilm(this.root, this.audio, mood => this.renderer.heroBody(lead, mood));
    }
    this.startCheckpointMusic();
    this.setPage('play');
  }

  private closeOpening(): void {
    if (!this.opening) return;
    this.opening.close();
    this.audio.stopFilmVoices();
    this.opening = null;
  }

  private startCheckpointMusic(): void {
    this.inTransit = false;
    this.reinforcementUntil = 0;
    this.renderer.resetEncounter();
    this.audio.resetMeatSounds();
    this.soundAfter.clear();
    this.audio.preloadMeatFighters(this.level.encounters, this.level.id);
    this.bossMusic = !!this.level.encounters[this.game!.view.encounterIndex].boss;
    if (this.opening) this.audio.playMusic('poolside-kidnap', false);
    else this.playStageScore();
  }

  private playStageScore(): void {
    this.audio.playMusic(stageTrack(this.score, this.bossMusic));
    if (!this.bossMusic) this.audio.prepareMix(stageTrack(this.score, true));
  }

  private setPage(page: Page): void {
    this.page = page;
    this.root.dataset.page = page;
    const playing = page === 'play';
    this.opening?.setVisible(playing);
    this.hud.hidden = !!this.opening || (!playing && page !== 'boss-ko');
    this.sheet.hidden = playing || page === 'knockout' || page === 'boss-ko';
    if (this.sheet.hidden) this.sheet.replaceChildren();
    this.touch.setVisible(playing && !this.opening && this.touchDevice && this.input.keyboardSlot !== undefined);
    if (page === 'knockout' || page === 'boss-ko') {
      this.root.focus({ preventScroll: true });
    } else if (playing) {
      this.lastFrame = performance.now();
      this.root.focus({ preventScroll: true });
      this.updateHud(this.game!.view);
    } else {
      if (page === 'pause' || page === 'unplugged') this.audio.pauseMusic();
      if (page === 'won') this.audio.playMusic('victory_fanfare', false);
      this.renderSheet();
    }
  }

  private menuButtons(): HTMLButtonElement[] {
    return Array.from(this.sheet.querySelectorAll<HTMLButtonElement>('button[data-choice]:enabled'));
  }

  private focusedButton(): HTMLButtonElement | null {
    // Clicking the painted backdrop can blur the button without moving the
    // yellow highlight. Confirm must still pick the row the player sees.
    return this.sheet.querySelector<HTMLButtonElement>('button[data-choice]:focus:enabled, button.focused:enabled');
  }

  private renderSheet(): void {
    this.renderCamp();
    const buttons = this.menuButtons();
    const active = buttons.find(b => b.dataset.defaultFocus === 'true') ?? buttons[0];
    active?.focus({ preventScroll: true });
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  private renderCamp(): void {
    const won = this.page === 'won';
    const lost = this.page === 'lost';
    const missing = this.frame.seats.filter(seat => !seat.connected);
    const lead = this.connected[0] ?? this.frame.seats[0]?.slot ?? 1;
    const hero = this.heroes[lead];
    const mood = won ? 'happy' : lost ? 'dazed' : 'grumpy';
    const portrait = familyPortrait(hero, mood);
    let headline = 'Paused', detail = '', tally = '', actions = '';
    if (won || lost) {
      headline = won ? (this.level.id === FINALE ? 'Mama is home!' : 'Victory!') : 'Game Over';
      detail = won ? this.level.exit : 'Retry this encounter with full health and fresh team revives.';
      const elapsed = `${Math.floor(this.now / 60)}:${String(Math.floor(this.now % 60)).padStart(2, '0')}`;
      const bowling = this.level.id === 'sausage-alley' ? `<div><dt>${t('Bowling hits')}</dt><dd>${this.game!.view.bowled}</dd></div>` : '';
      tally = `<dl class="camp-tally">${bowling}<div><dt>${t('Play time')}</dt><dd>${elapsed}</dd></div></dl>`;
      const next = won && this.area.levels[this.area.levels.indexOf(this.level) + 1];
      if (next) actions += arcadeChoice('next', '▶', t('Continue to {stage}', { stage: t(next.id === 'sausage-alley' ? 'Sausage Alley' : next.name) }), true);
      const retryLabel = this.connected.length ? 'Retry checkpoint' : 'Retry with keyboard';
      const rescued = won && this.level.id === FINALE;
      if (rescued) actions += arcadeChoice('story-map', '⌂', 'Return to Story Map', true);
      actions += arcadeChoice(won ? 'start' : 'retry', '↻', won ? 'Replay' : retryLabel, !next && !rescued);
    } else if (this.page === 'unplugged' && missing.length) {
      headline = 'Controller disconnected';
      detail = t('{players}: reconnect and press Start to reclaim your spot.', { players: missing.map(s => `P${s.slot}`).join(', ') });
      actions = arcadeChoice('retry', '↻', this.connected.length ? t('Retry checkpoint · {count}P', { count: this.connected.length }) : 'Retry with keyboard', true);
    } else {
      if (this.page === 'unplugged') headline = 'Party reconnected';
      if (this.page === 'pause') {
        detail = t(lead === this.input.keyboardSlot
          ? 'WASD / arrows: move · J: light · K: heavy · Space: jump · Shift: roll · L: guard · E: Explosion.'
          : 'Stick / D-pad: move · Left face: light · Right face: heavy · Bottom: jump · LB: roll · RB: guard · RT: Explosion.');
        if (this.connected.length > 1) detail += ` ${t('Revive: hold F, top face, or Help beside a teammate.')}`;
      }
      actions = arcadeChoice('resume', '▶', 'Resume', true) + arcadeChoice('retry', '↻', 'Retry checkpoint');
    }
    actions += arcadeChoice('workshop', '⚔', 'Workshop') + arcadeChoice('levels', '⚑', 'Level map');
    if (!won || this.level.id !== FINALE) actions += arcadeChoice('story-map', '⌂', 'Story map');
    this.sheet.innerHTML = campScreen({
      headline, portrait, portraitAlt: heroNames[hero], badge: this.level.name, detail, tally, actions,
      outcome: won ? 'victory' : lost ? 'defeat' : undefined,
    });
  }

  private updateHud(view: FightView): void {
    let touchReady = false;
    const local = this.input.keyboardSlot;
    const config = this.save.getData();
    this.party.update(view.heroes.map(h => {
      const ready = h.hp > 0 && h.anger >= 100 && h.blastProgress === 0;
      if (h.slot === local) touchReady = ready;
      const trigger = h.slot === local ? (this.touchDevice ? '✹' : 'E') : this.input.buttonLabel(h.slot, 'explosion', config);
      return { ...h, hero: this.heroes[h.slot], weapon: h.weaponId, readyTrigger: ready ? trigger ?? '' : null };
    }));
    this.touch.setExplosionReady(touchReady);
    const place = t(view.landmark);
    const bossKind = this.level.encounters[view.encounterIndex].boss;
    const boss = bossKind && (view.enemies.find(m => m.kind === bossKind) ?? view.departures.find(m => m.kind === bossKind));
    if (boss && bossKind) {
      const name = BOSS_NAMES[bossKind];
      const move = boss.special && KITCHEN_BOSS_MOVE_NAMES[boss.special.move];
      const subtitle = !boss.hp ? 'DEFEATED' : boss.action === 'stunned' ? 'Opening!' :
        move ?? (bossKind === 'baron' && (boss.action === 'roll' || boss.action === 'windup') ? 'Barrel Charge' : 'BOSS');
      this.objective.showBoss(name, subtitle, boss.hp, boss.maxHp);
    } else {
      const open = view.phase === 'travel';
      let objective = view.remaining === 0 ? '✓' : `× ${view.remaining}`;
      if (open) {
        objective = t('Follow the napkin trail ›');
        if (view.waitingFor.length) objective = t('Catch up: {players} ›', { players: view.waitingFor.map(n => `P${n}`).join(' + ') });
      }
      const foe = this.level.encounters[view.encounterIndex].roster[0];
      const crew = kitchenCrew(this.level.id);
      const faceName = foe === crew?.light ? crew.names[0] : foe === 'burger' && crew ? crew.names[1] :
        foe === 'stacker' && crew ? crew.names[2] : REGULAR_NAMES[foe];
      this.objective.showTrail({
        stops: this.level.encounters.length, leg: view.encounterIndex, open,
        location: open ? '' : place, objective,
        label: open ? objective : t('{place}: {count} enemies remaining', { place, count: view.remaining }),
        face: this.renderer.hudPortrait(foe, this.level.id), faceName: t(faceName),
      });
    }
    const bowling = this.level.id === 'sausage-alley' ? ` · ${t('{count} bowled', { count: view.bowled })}` : '';
    const summary = t(view.revives === 1 ? '{count} revive' : '{count} revives', { count: view.revives }) + bowling;
    const downed = view.heroes.some(h => h.hp === 0);
    let hint = '';
    if (view.phase === 'boss-ko') hint = this.level.id === FINALE ? 'Open the takeaway box!' : t('{place} clear!', { place: place.split(' · ')[0] });
    else if (downed && view.revives) hint = 'Revive: hold top face button / F / Help';
    else if (this.inTransit && this.frame.seats.length < 4) hint = 'An extra controller can join: Start';
    else if (boss && bossKind) hint = boss.action === 'stunned' ? 'Dazed! Swing now!' : bossHints[bossKind];
    else if (this.level.id === 'sausage-alley' && this.now < this.reinforcementUntil) hint = 'Double-Stack Bruisers! Step out of the double shove!';
    else if (this.level.id === 'sausage-alley' && view.encounterIndex === 1 && view.phase === 'fight') hint = 'Go around the pickle shields. Watch where the peas land!';
    else if (isRescueStage(this.level.id) && view.encounterIndex === 0 && this.now < 5) hint = this.level.intro;
    else if (view.phase === 'fight' && this.level.id === POOLSIDE && view.encounterIndex === 0) hint = 'Step out of the marked landing spot!';
    else if (view.phase === 'fight' && this.level.id === 'sausage-alley' && view.encounterIndex === 0
      && view.heroes.some(h => h.weaponId === 'bat')) hint = 'Bowl a sausage with the bat’s heavy attack!';
    if (this.resources.textContent !== summary) this.resources.textContent = summary;
    const localizedHint = t(hint);
    if (this.hint.textContent !== localizedHint) this.hint.textContent = localizedHint;
  }

  private playEvents(events: BrawlEvent[]): void {
    for (const event of events) {
      if (event === 'reinforcements') this.reinforcementUntil = this.now + 3.4;
      if (isMeatCue(event)) {
        if (event.endsWith('-entry') && !this.bossMusic) {
          this.bossMusic = true;
          this.audio.playMusic(stageTrack(this.score, true));
        }
        if (event.endsWith('-out') && isMeatBoss(event.split('-')[0])) {
          this.audio.stopMusic();
          this.audio.resetMeatSounds();
        }
        this.audio.playMeatCue(event, this.level.id);
        continue;
      }
      const sound = sounds[event];
      if (!sound || (this.soundAfter.get(sound) ?? 0) > this.now) continue;
      this.soundAfter.set(sound, this.now + .11);
      this.audio.playMeatSfx(sound, { gain: event === 'bowl' ? .9 : .65, pitchJitter: .04 });
    }
  }

  private menuInput(): void {
    if (this.frame.back) {
      const resumable = this.page === 'pause' || (this.page === 'unplugged' && this.frame.seats.every(s => s.connected));
      this.choose(resumable ? 'resume' : 'levels', 'back');
      return;
    }
    if (this.page === 'pause' && this.frame.seats.some(s => this.frame.inputs[s.slot]?.pause)) {
      this.choose('resume');
      return;
    }
    const { direction, confirm } = this.frame;
    if (!direction && !confirm) return;
    const buttons = this.menuButtons();
    const selected = Math.max(0, buttons.indexOf(this.focusedButton()!));
    if (confirm) buttons[selected]?.click();
    else if (direction) {
      const next = stepMenuFocus(selected, buttons.length, direction);
      if (next === selected || !buttons[next]) return;
      buttons[next].focus();
      this.audio.playSfx('ui_move');
    }
  }

  private tick = (stamp: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = Math.max(0, (stamp - this.lastFrame) / 1000);
    const dt = Math.min(.05, elapsed);
    this.lastFrame = stamp;
    const previous = this.frame.seats;
    this.frame = this.input.poll(this.page === 'play' && this.inTransit, false, this.save.getData());
    if (this.rescue) {
      if (!document.hidden && this.rescue.update(elapsed, this.frame.confirm || this.frame.back ||
        this.connected.some(slot => this.frame.inputs[slot]?.light || this.frame.inputs[slot]?.jump))) {
        this.rescue.close();
        this.rescue = null;
        this.sheet.hidden = false;
        this.renderSheet();
      }
      return;
    }
    if (this.page === 'knockout') {
      this.sceneTime += dt;
      this.renderer.draw(this.game!.view, this.sceneTime, this.heroes);
      if (this.renderer.defeatFinished) this.setPage('lost');
      return;
    }
    const changed = previous.length !== this.frame.seats.length || this.frame.seats.some((s, i) =>
      previous[i]?.slot !== s.slot || previous[i]?.connected !== s.connected || previous[i]?.label !== s.label);
    if ((this.page === 'play' || this.page === 'pause') && this.frame.seats.some(s => !s.connected)) {
      this.setPage('unplugged'); return;
    }
    const finishing = this.page === 'boss-ko';
    if (this.page !== 'play' && !finishing) {
      if (changed) { this.renderSheet(); return; }
      this.menuInput();
      return;
    }
    if (!finishing && this.frame.seats.some(s => this.frame.inputs[s.slot]?.pause)) { this.setPage('pause'); return; }
    if (this.opening) {
      const skip = this.frame.confirm || this.connected.some(slot => this.frame.inputs[slot]?.light || this.frame.inputs[slot]?.jump);
      // The score uses real seconds. Only the combat simulation needs the capped step.
      if (this.opening.update(elapsed, skip)) {
        this.closeOpening();
        this.playStageScore();
        this.setPage('play');
      }
      return; // No enemy, damage, checkpoint or play-time ticks during the film.
    }
    const game = this.game!;
    if (this.inTransit) {
      for (const slot of this.connected) game.joinDuringTravel(slot);
    }
    if (changed && !finishing) {
      this.touch.setVisible(this.touchDevice && this.input.keyboardSlot !== undefined);
    }
    const local = this.input.keyboardSlot;
    if (local && this.frame.inputs[local]) this.frame.inputs[local] = this.touch.sample(this.frame.inputs[local]);
    game.update(dt, finishing ? {} : this.frame.inputs);
    const view = game.view;
    this.inTransit = view.phase === 'travel' && view.encounterIndex < this.level.encounters.length - 1;
    this.now += elapsed;
    this.sceneTime += dt;
    this.playEvents(game.drainEvents());
    for (const heal of game.drainPickupHeals()) this.renderer.showKetchupHeal(heal.x, heal.z, heal.amount);
    this.renderer.draw(view, this.sceneTime, this.heroes);
    this.updateHud(view);
    if (view.phase === 'won') {
      this.save.recordStoryStageVictory(this.level.id);
      this.setPage('won');
      if (this.level.id === FINALE) {
        this.sheet.hidden = true;
        this.root.focus({preventScroll:true});
        this.rescue = new RescueFilm(this.root, view.heroes.map(h => this.heroes[h.slot]));
      }
    } else if (view.phase === 'boss-ko' && !finishing) this.setPage('boss-ko');
    else if (view.phase === 'lost') this.setPage('knockout');
  };

  private dispose(): void {
    cancelAnimationFrame(this.raf);
    this.closeOpening();
    this.rescue?.close();
    this.listeners.abort();
    this.input.dispose();
    this.touch.dispose();
    this.renderer.dispose();
    this.audio.resetMeatSounds();
    this.root.remove();
  }
}
