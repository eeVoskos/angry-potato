import type { InputManager } from '../input/inputManager';
import { t } from '../i18n/index';

function actionGlyph(path: string): string {
  return `<svg aria-hidden="true" viewBox="0 0 32 32"><path d="${path}" stroke-linejoin="round"/></svg>`;
}

export class TouchControls {
  private container: HTMLElement;
  private input: InputManager;
  private root: HTMLDivElement;
  private stickZone: HTMLDivElement;
  private stickKnob: HTMLDivElement;
  private explodeBtn: HTMLButtonElement;
  private heavyBtn: HTMLButtonElement;

  private stickPointerId: number | null = null;
  private stickCenterX = 0;
  private stickCenterY = 0;
  private stickRadius = 52;
  private visible = false;

  constructor(container: HTMLElement, input: InputManager) {
    this.container = container;
    this.input = input;

    this.root = document.createElement('div');
    this.root.className = 'touch-root hidden';
    this.root.innerHTML = `
      <div class="touch-stick-zone" id="touch-stick-zone">
        <div class="touch-stick-knob" id="touch-stick-knob"></div>
      </div>
      <div class="touch-actions">
        <button class="touch-btn explode" id="touch-explode" type="button" aria-label="Potato Explosion">${actionGlyph('M16 1l3 9 9-6-4 10 7 3-10 3 3 10-9-7-8 7 2-11-8-4 10-3-2-8z')}</button>
        <button class="touch-btn light" id="touch-light" type="button" aria-label="Light attack">${actionGlyph('M7 21L23 4l6-1-1 7-16 15 3 3-2 2-5-6-4 5-2-2 5-5-4-4 2-2z')}</button>
        <button class="touch-btn heavy" id="touch-heavy" type="button" aria-label="Heavy attack">${actionGlyph('M3 26l13-14 4 4L7 30zM11 8l7-7 13 12-8 8z')}</button>
        <button class="touch-btn jump" id="touch-jump" type="button" aria-label="Jump">${actionGlyph('M3 19Q9 1 17 3q8 1 10 13l4-2-4 12-10-7 5-1Q18 0 7 20zM1 26l8-3-2 5z')}</button>
          <button class="touch-btn shield" id="touch-shield" type="button" aria-label="Block, or roll while moving">${actionGlyph('M16 2Q22 7 29 7q-1 17-13 23Q4 24 3 7q8 0 13-5z')}</button>
          <button class="touch-btn" id="touch-help" hidden type="button" aria-label="Hold to revive">✚</button>
      </div>
    `;
    this.container.appendChild(this.root);

    this.stickZone = this.root.querySelector('#touch-stick-zone') as HTMLDivElement;
    this.stickKnob = this.root.querySelector('#touch-stick-knob') as HTMLDivElement;
    this.explodeBtn = this.root.querySelector('#touch-explode') as HTMLButtonElement;
    this.heavyBtn = this.root.querySelector('#touch-heavy') as HTMLButtonElement;

    this.bindStick();
    this.bindButtons();
  }

  refreshLanguage(): void {
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[aria-label]')) {
      const source = button.dataset.label ?? button.getAttribute('aria-label')!;
      button.dataset.label = source;
      button.setAttribute('aria-label', t(source));
    }
  }

  setVisible(show: boolean): void {
    this.visible = show;
    this.root.classList.toggle('hidden', !show);
    if (!show) {
      this.resetStick();
      this.input.touch.blockHeld = false;
      this.input.touch.reviveHeld = false;
    }
  }

  setExplosionReady(ready: boolean): void {
    this.explodeBtn.classList.toggle('ready', ready);
  }

  setCoop(coop: boolean): void {
    this.root.querySelector<HTMLButtonElement>('#touch-help')!.hidden = !coop;
  }

  setHeavyReady(ready: boolean): void {
    if (!ready) this.heavyBtn.classList.remove('pressed');
    this.heavyBtn.disabled = !ready;
  }

  private resetStick(): void {
    this.stickPointerId = null;
    this.input.touch.moveX = 0;
    this.input.touch.moveZ = 0;
    this.stickKnob.style.transform = 'translate(0px, 0px)';
  }

  private bindStick(): void {
    this.stickZone.addEventListener('pointerdown', (e) => {
      if (!this.visible || this.stickPointerId !== null) return;
      e.preventDefault();
      this.stickZone.setPointerCapture(e.pointerId);
      this.stickPointerId = e.pointerId;
      const rect = this.stickZone.getBoundingClientRect();
      this.stickCenterX = rect.left + rect.width / 2;
      this.stickCenterY = rect.top + rect.height / 2;
      this.stickRadius = rect.width * 0.36;
      this.updateStick(e.clientX, e.clientY);
    });

    this.stickZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickPointerId) return;
      e.preventDefault();
      this.updateStick(e.clientX, e.clientY);
    });

    const endStick = (e: PointerEvent) => {
      if (e.pointerId !== this.stickPointerId) return;
      this.resetStick();
    };
    this.stickZone.addEventListener('pointerup', endStick);
    this.stickZone.addEventListener('pointercancel', endStick);
  }

  private updateStick(clientX: number, clientY: number): void {
    const dx = clientX - this.stickCenterX;
    const dy = clientY - this.stickCenterY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(this.stickRadius, dist);
    const angle = Math.atan2(dy, dx);
    const ox = Math.cos(angle) * clamped;
    const oy = Math.sin(angle) * clamped;

    this.stickKnob.style.transform = `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`;
    this.input.touch.moveX = dist > 8 ? ox / this.stickRadius : 0;
    this.input.touch.moveZ = dist > 8 ? oy / this.stickRadius : 0;
  }

  private bindButtons(): void {
    const tapBtn = (selector: string, onDown: () => void, onUp?: () => void) => {
      const el = this.root.querySelector(selector) as HTMLButtonElement;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.classList.add('pressed');
        onDown();
      });
      const release = () => {
        el.classList.remove('pressed');
        onUp?.();
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('pointerleave', release);
    };

    tapBtn('#touch-light', () => {
      this.input.touch.lightPressed = true;
    });
    tapBtn('#touch-heavy', () => {
      this.input.touch.heavyPressed = true;
    });
    tapBtn('#touch-jump', () => {
      this.input.touch.jumpPressed = true;
    });
    tapBtn(
      '#touch-shield',
      () => {
        if (Math.hypot(this.input.touch.moveX, this.input.touch.moveZ) > 0.45) {
          this.input.touch.dodgePressed = true;
        } else {
          this.input.touch.blockHeld = true;
        }
      },
      () => {
        this.input.touch.blockHeld = false;
      }
    );
    tapBtn('#touch-explode', () => {
      this.input.touch.explosionPressed = true;
    });
    tapBtn('#touch-help', () => { this.input.touch.reviveHeld = true; }, () => { this.input.touch.reviveHeld = false; });
  }
}
