/** Common frame clock, skip control and HUD masking for wordless story scenes. */
import { t } from '../i18n/index';

export class FilmStrip {
  readonly root = document.createElement('div');
  time = 0;
  private skipped = false;

  constructor(container: HTMLElement, label: string, artwork: string | HTMLCanvasElement | HTMLVideoElement, private readonly duration: number) {
    this.root.className = 'stage-film';
    this.root.innerHTML = `<button type="button" class="film-skip" aria-label="${t('Skip cutscene')}">⏭</button>`;
    if (typeof artwork === 'string') {
      this.root.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 800 450" role="img">${artwork}</svg>`);
    } else {
      if (artwork instanceof HTMLCanvasElement) artwork.setAttribute('role', 'img');
      this.root.prepend(artwork);
    }
    this.root.firstElementChild!.setAttribute('aria-label', t(label));
    this.root.querySelector('button')!.addEventListener('click', () => { this.skipped = true; });
    container.append(this.root);
    container.parentElement?.classList.add('showing-film');
  }

  advance(dt: number, skip: boolean): boolean {
    this.time += dt;
    return this.skipped || (skip && this.time > .25) || this.time >= this.duration;
  }

  close(): void {
    this.root.parentElement?.parentElement?.classList.remove('showing-film');
    this.root.remove();
  }
}

export const swimRing = `<g fill="none" stroke-linecap="butt"><circle r="26" stroke="#492b37" stroke-width="16"/>
  <circle r="26" stroke="#fff1c6" stroke-width="11"/>
  <circle r="26" stroke="#ed604e" stroke-width="12" stroke-dasharray="20.42 20.42"/></g>`;
