import { getPotatoPortraitDataUrl, getVeggiePortraitDataUrl } from '../art/spriteFactory';
import type { AudioManager } from '../audio/audioManager';
import type { SfxId } from '../data/audioManifest';
import { CAMPAIGN_LEVELS } from '../data/levels';
import type { LevelDef } from '../types';

// A striped swim ring is the thread through the ten stages. Each relay uses a
// different physical gag; both the destination and the theft read without text.
const relays = [
  { hops: 1, height: 38, spin: .5, sound: 'dodge' },
  { hops: 1, height: 12, spin: 3, sound: 'hit_bat' },
  { hops: 2, height: 74, spin: 1, sound: 'jump' },
  { hops: 4, height: 45, spin: 2, sound: 'jump' },
  { hops: 1, height: 125, spin: .5, sound: 'swing_heavy' },
  { hops: 3, height: 82, spin: 3, sound: 'hit_bat' },
  { hops: 1, height: 18, spin: 2, sound: 'shield_block' },
  { hops: 2, height: 112, spin: 1.5, sound: 'jump' },
  { hops: 1, height: 62, spin: 1, sound: 'swing_light' },
] as const satisfies readonly { hops: number; height: number; spin: number; sound: SfxId }[];

const progress = (t: number, start: number, end: number) => Math.max(0, Math.min(1, (t - start) / (end - start)));
const ease = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Props sit at the hand-off, not in a caption: a frying pan tips, a leaf acts
// as a trampoline, and the castle gate comes down behind the escaping ring.
const props: Record<LevelDef['theme'], string> = {
  garden: '',
  pantry: '<path fill="#799392" d="M-46-4Q-38 25 7 15L50-7 46-14 8 0Z"/>',
  cellar: '<path fill="#ac744b" d="M-35 0H35V29H-35Z"/><path d="M-32 2L32 26M32 2L-32 26"/>',
  meadow: '<path fill="#71b65d" d="M0 9Q-48 0-40-22Q-10-25 0 4Q27-38 40-19Q39 3 0 9Z"/>',
  forest: '<path fill="#96633c" d="M-58 13L37-6 50-25 44-1 63-4 42 8-54 25Z"/>',
  backyard: '<path fill="#de9c57" d="M-48 7Q-53-8-39-12L13-4 47 3 45 10 10 5-34 19Q-44 22-48 7Z"/>',
  greenhouse: '<path fill="#d6ae7b" d="M-41 2H42V19H-41Z"/><path fill="#afe0ce" d="M-36 0V-45H-5V0ZM3 0V-45H35V0Z"/>',
  volcano: '<path fill="#ef7750" d="M-36 15Q-39-6-19-25L-17-8Q-2-23-5-51Q24-40 18-14L31-23Q46-3 36 15Z"/><path fill="#ffd979" d="M-12 15Q-15 1 4-14Q3 0 15-3L19 15Z"/>',
  castle: '<path fill="#ac879f" d="M-34-62H34V-54H-34ZM-28-55H-19V0L-24 10-28 0ZM-5-55H4V0L0 10-5 0ZM18-55H27V0L23 10 18 0Z"/>',
  waterpark: '<use href="#film-slide" transform="scale(1.8)"/>', colosseum: '',
};

export class StageFilm {
  private readonly root = document.createElement('div');
  private readonly hero: SVGGElement;
  private readonly guard: SVGGElement;
  private readonly runner: SVGGElement;
  private readonly ring: SVGGElement;
  private readonly dream: SVGGElement;
  private readonly surprise: SVGGElement;
  private readonly prop: SVGGElement;
  private time = 0;
  private skipped = false;
  private readonly duration = 5.6;
  private readonly level: LevelDef;
  private readonly audio: AudioManager;
  private readonly ending: boolean;

  constructor(container: HTMLElement, level: LevelDef, audio: AudioManager, ending = false) {
    this.level = level;
    this.audio = audio;
    this.ending = ending;
    const next = CAMPAIGN_LEVELS[level.id]?.enemyKind ?? 'celery';
    const actor = (id: string, src: string) => `<g data-actor="${id}">
      <ellipse cy="-2" rx="33" ry="6" fill="#30283d" opacity=".28"/>
      <image x="-68" y="-132" width="136" height="136" href="${src}"/></g>`;
    this.root.className = 'stage-film';
    this.root.innerHTML = `<svg viewBox="0 0 800 450" role="img" aria-label="${ending ? 'Potato recovers the swim ring and splashes down the slide' : 'Potato follows the stolen swim ring toward the waterpark'}">
      <defs><g id="film-slide" fill="none" stroke-linecap="round">
        <path d="M-35 19V-22H-18M-35 4h11m-11-10h11m-11-10h11" stroke="#583f40" stroke-width="5"/>
        <path d="M-25-23C2-28-8 20 35 10" stroke="#48374b" stroke-width="13"/>
        <path d="M-25-24C2-29-8 19 35 9" stroke="#ffc14a" stroke-width="8"/>
        <path d="M4 23q19-9 38-2" stroke="#27bbc2" stroke-width="6"/></g></defs>
      <image href="./art/arenas/${level.theme}.jpg" width="800" height="450" preserveAspectRatio="xMidYMid slice"/>
      <g data-actor="prop" stroke="#513641" stroke-width="4" stroke-linejoin="round">${ending ? '<use href="#film-slide" transform="scale(4.3)"/>' : props[level.theme]}</g>
      ${actor('runner', getVeggiePortraitDataUrl(next, next === 'celery'))}
      ${actor('hero', getPotatoPortraitDataUrl(ending || level.id === 1 ? 'happy' : 'grumpy'))}
      ${actor('guard', getVeggiePortraitDataUrl(level.enemyKind, Boolean(level.isFinalWaterslide)))}
      <g data-actor="ring" fill="none" stroke-linecap="butt">
        <circle r="26" stroke="#492b37" stroke-width="16"/><circle r="26" stroke="#fff1c6" stroke-width="11"/>
        <circle r="26" stroke="#ed604e" stroke-width="12" stroke-dasharray="20.42 20.42"/></g>
      <g data-actor="dream" stroke="#473648" stroke-width="3" fill="#fff5dd">
        <circle cx="-40" cy="30" r="5"/><circle cx="-32" cy="20" r="8"/><ellipse cy="-8" rx="52" ry="38"/>
        <use href="#film-slide" transform="translate(0 -8)"/></g>
      <path data-actor="surprise" d="M-16 0l-6-13M-5-4l1-17M5 0l9-13" stroke="#fff6bf" stroke-width="6" stroke-linecap="round"/>
    </svg><button type="button" class="film-skip" aria-label="Skip cutscene">⏭</button>`;
    const part = (name: string) => this.root.querySelector<SVGGElement>(`[data-actor="${name}"]`)!;
    this.hero = part('hero');
    this.guard = part('guard');
    this.runner = part('runner');
    this.ring = part('ring');
    this.dream = part('dream');
    this.surprise = part('surprise');
    this.prop = part('prop');
    this.root.querySelector('button')!.addEventListener('click', () => { this.skipped = true; });
    container.append(this.root);
    container.parentElement?.classList.add('showing-film');
    this.draw();
  }

  update(dt: number, skip: boolean): boolean {
    const before = this.time;
    this.time += dt;
    if (this.skipped || (skip && this.time > .25) || this.time >= this.duration) return true;
    const relay = relays[this.level.id - 1];
    if (before < 1.5 && this.time >= 1.5) this.audio.playSfx(this.ending ? 'pickup_heal' : 'ui_move');
    if (before < 2.65 && this.time >= 2.65) this.audio.playSfx(relay?.sound ?? 'shield_block');
    if (before < 4.2 && this.time >= 4.2) this.audio.playSfx(this.ending ? 'jump' : 'dodge');
    this.draw();
    return false;
  }

  private draw(): void {
    const t = this.time;
    const arrive = ease(progress(t, 0, 1.4)), take = ease(progress(t, 1.5, 2.65));
    const pass = progress(t, 2.65, 4.15), run = ease(progress(t, 4.15, 5.6));
    const first = this.level.id === 1, final = Boolean(this.level.isFinalWaterslide);
    const relay = relays[this.level.id - 1];
    const jumps = relay?.hops ?? 1;
    const arc = Math.abs(Math.sin(pass * Math.PI * jumps));
    const actor = (node: SVGElement, x: number, y: number, angle: number, scale: number) =>
      node.setAttribute('transform', `translate(${x} ${y}) rotate(${angle}) scale(${scale})`);
    const bounce = (speed: number) => Math.abs(Math.sin(t * speed));
    const heroX = this.ending ? mix(215, 630, run) : 130 + arrive * 88 + run * (final ? 115 : 180);
    let guardX = mix(535, 405, take);
    if (first) guardX = mix(535, 297, ease(progress(t, 1.45, 2.1))) + 94 * ease(progress(t, 2.1, 2.65));
    if (this.ending) guardX = 520 + take * 430;
    const receiverX = 634 + run * 265;
    actor(this.hero, heroX, 340 - (t < 1.4 || run > 0 ? bounce(10) * 10 : 0), run * 8, 1);
    actor(this.guard, guardX, 329 - (take > 0 && take < 1 ? bounce(13) * 12 : 0), -8 * Math.sin(take * Math.PI), final ? 1.4 : 1);
    this.runner.style.display = final ? 'none' : '';
    actor(this.runner, receiverX, 320 - bounce(run ? 13 : 4) * (run ? 14 : 3), run * 11, .94);
    let ringX: number, ringY: number;
    if (this.ending) {
      ringX = mix(475, heroX + 12, take);
      ringY = mix(242, 297, take) - Math.sin(take * Math.PI) * 84;
    } else if (final) {
      // Celery deliberately puts the ring around its own waist and plants its feet.
      ringX = guardX + 12;
      ringY = 230 - 72 * Math.sin(take * Math.PI) + take * 46;
    } else {
      const from = first ? (t < 2.1 ? heroX + 40 : guardX - 39) : guardX + 27;
      ringX = mix(from, receiverX - 25, pass);
      ringY = mix(267, 261, pass) - arc * (relay?.height ?? 0);
    }
    actor(this.ring, ringX, ringY, pass * 360 * (relay?.spin ?? 1), 1);
    const gate = this.level.theme === 'greenhouse' || this.level.theme === 'castle';
    const propHeight = gate ? 214 + 81 * ease(progress(pass, .62, 1)) : 291;
    actor(this.prop, final ? 660 : 519, propHeight, gate ? 0 : 13 * Math.sin(pass * 2 * Math.PI), 1);
    if (this.ending) {
      actor(this.prop, 470, 264, 0, 1);
      const climb = ease(progress(t, 2.65, 3.8));
      const ride = ease(progress(t, 3.9, 5.35));
      const x = 215 + 147 * climb + 263 * ride;
      const y = 340 - 175 * climb + 143 * ease(Math.min(1, ride * 1.35)) - 9 * Math.sin(ride * Math.PI);
      actor(this.hero, x, y, 18 * Math.sin(ride * Math.PI), 1);
      actor(this.ring, mix(475, x + 6, take), mix(242, y - 25, take) - Math.sin(take * Math.PI) * 84, 8 * ride, 1.15);
    }
    if (first && t >= 2.15 && !this.hero.classList.contains('surprised')) {
      this.hero.classList.add('surprised');
      this.hero.querySelector('image')!.setAttribute('href', getPotatoPortraitDataUrl('angry'));
    }
    this.dream.style.opacity = String((1 - take) * arrive);
    actor(this.dream, heroX + 45, 144, 0, 1);
    this.surprise.style.opacity = String(Math.sin(progress(t, 2, 3.1) * Math.PI));
    actor(this.surprise, heroX, 206, 0, 1);
  }

  close(): void {
    this.root.parentElement?.parentElement?.classList.remove('showing-film');
    this.root.remove();
  }
}
