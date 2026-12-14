import type { BrawlInput } from './contracts.ts';
import { t } from '../i18n/index';
import './partyTouch.css';

const actions = [
  ['jump', 'Jump', 'Jump', 'M4 15q4-13 12-6l2-4 2 10-10-2 4-2q-5-4-10 4z'],
  ['dodge', 'Dodge', 'Dodge', 'M2 7h9l-2 2H2zm0 6h6l-2 2H1zm7 5 5-8-3-2 10-4-3 11-2-3-5 7z'],
  ['interact', 'Hold help', 'Hold Help to revive a downed teammate', 'M8 3h6v5h5v6h-5v5H8v-5H3V8h5z'],
  ['light', 'Light', 'Light attack', 'M3 16q9-8 12-13l5-1-1 5Q12 16 6 18l-2 3-3-2z'],
  ['heavy', 'Heavy', 'Heavy attack', 'M2 19 9 9l4 3-8 9zM7 7l6-6 9 9-5 6z'],
  ['block', 'Hold block', 'Hold Block', 'M11 2q4 3 9 3-1 10-9 15Q3 15 2 5q5 0 9-3z'],
  ['explosion', 'Explode', 'Potato Explosion', 'M11 1l2 6 6-3-3 6 6 2-7 2 2 7-6-5-6 5 1-7-6-3 7-2-2-6z'],
] as const;
type Action = typeof actions[number][0];
type Hold = 'block' | 'interact';
const isHold = (action: Action): action is Hold => action === 'block' || action === 'interact';
const directions = [
  ['up', '▲', 0, -1], ['left', '◀', -1, 0], ['right', '▶', 1, 0], ['down', '▼', 0, 1],
] as const;
type Control = Action | 'stick';
interface Contact { control: Control; element: HTMLElement; pending: boolean }

export class PartyTouch {
  private readonly root: HTMLDivElement;
  private readonly stick: HTMLDivElement;
  private readonly knob: HTMLSpanElement;
  private readonly buttons = new Map<Action, HTMLButtonElement>();
  private readonly contacts = new Map<number, Contact>();
  private readonly taps = new Set<Action>();
  private readonly toggles = new Set<Hold>();
  private readonly listeners = new AbortController();
  private stickPointer: number | null = null;
  private direction: HTMLButtonElement | null = null;
  private x = 0;
  private z = 0;

  constructor(host: HTMLElement) {
    const doc = host.ownerDocument;
    const options = { signal: this.listeners.signal };
    this.root = doc.createElement('div');
    this.root.className = 'meat-party-touch';
    this.root.hidden = true;
    this.root.setAttribute('role', 'group');
    this.root.setAttribute('aria-label', t('Meat Hunt touch controls'));
    this.stick = doc.createElement('div');
    this.stick.className = 'mpt-stick';
    this.stick.setAttribute('role', 'group');
    this.stick.setAttribute('aria-label', t('Movement'));
    this.knob = doc.createElement('span');
    this.knob.className = 'mpt-knob';
    this.knob.setAttribute('aria-hidden', 'true');
    this.stick.append(this.knob);
    for (const [name, arrow, x, z] of directions) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.dataset.direction = name;
      button.textContent = arrow;
      button.setAttribute('aria-label', t('Move {direction}. Activate again to stop.', { direction: t(name) }));
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', e => {
        if (e.detail || this.root.hidden || this.stickPointer !== null) return;
        const start = this.direction !== button;
        this.centerStick();
        if (start) {
          this.direction = button;
          button.setAttribute('aria-pressed', 'true');
          this.moveStick(x, z);
        }
      }, options);
      this.stick.append(button);
    }
    this.bindContact(this.stick, 'stick');
    this.stick.addEventListener('pointermove', e => {
      if (e.pointerId === this.stickPointer) this.followPointer(e);
    }, options);

    const pad = doc.createElement('div');
    pad.className = 'mpt-actions';
    for (const [action, label, name, glyph] of actions) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.dataset.action = action;
      button.innerHTML = `<svg aria-hidden="true" viewBox="0 0 22 22"><path d="${glyph}"/></svg><span>${t(label)}</span>`;
      button.setAttribute('aria-label', t(name));
      if (isHold(action)) {
        button.setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-description', t('Hold while touching. With keyboard or switch access, activate to toggle.'));
      }
      this.buttons.set(action, button);
      this.bindContact(button, action);
      // Keyboard, switch access and screen-reader activation have no pointer
      // down/up pair. A native click operates holds as explicit toggles.
      button.addEventListener('click', e => {
        if (e.detail || this.root.hidden || button.disabled) return;
        if (isHold(action)) {
          if (this.toggles.has(action)) this.toggles.delete(action);
          else this.toggles.add(action);
          this.updateButton(action);
        } else {
          this.taps.add(action);
        }
      }, options);
      pad.append(button);
    }
    this.root.append(this.stick, pad);
    host.append(this.root);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.root.addEventListener(type, e => {
        // A touch on a direction button transfers its implicit capture to
        // the whole stick. Only losing the actual owner's capture ends it.
        if (type === 'lostpointercapture' && e.target !== this.contacts.get(e.pointerId)?.element) return;
        this.release(e.pointerId, type === 'pointerup');
      }, options);
    }
    this.root.addEventListener('contextmenu', e => e.preventDefault(), options);
    this.root.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.stopPropagation();
      if (e.repeat) e.preventDefault();
    }, options);
    doc.defaultView?.addEventListener('blur', () => this.clear(), options);
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) this.clear(); }, options);
  }

  private bindContact(element: HTMLElement, control: Control) {
    element.addEventListener('pointerdown', e => {
      if (this.root.hidden || e.button !== 0 || element.matches(':disabled')) return;
      e.stopPropagation(); // The legacy touch-scheme detector listens on window.
      e.preventDefault();
      if (this.contacts.has(e.pointerId) || (control === 'stick' && this.stickPointer !== null)) return;
      element.setPointerCapture(e.pointerId);
      this.contacts.set(e.pointerId, { element, control, pending: control !== 'stick' && !isHold(control) });
      if (control === 'stick') {
        this.centerStick();
        this.stickPointer = e.pointerId;
        this.followPointer(e);
      } else {
        if (isHold(control)) this.toggles.delete(control);
        this.updateButton(control);
      }
    }, { signal: this.listeners.signal });
  }

  private followPointer(e: PointerEvent) {
    const rect = this.stick.getBoundingClientRect();
    const radius = Math.max(1, rect.width * .35);
    const x = (e.clientX - rect.left - rect.width / 2) / radius;
    const z = (e.clientY - rect.top - rect.height / 2) / radius;
    const length = Math.hypot(x, z);
    if (length < .15) this.moveStick(0, 0);
    else this.moveStick(x / Math.max(1, length), z / Math.max(1, length));
  }

  private moveStick(x: number, z: number) {
    this.x = x;
    this.z = z;
    this.knob.style.transform = `translate(${x * 85}%, ${z * 85}%)`;
  }

  private centerStick() {
    this.direction?.setAttribute('aria-pressed', 'false');
    this.direction = null;
    this.stickPointer = null;
    this.moveStick(0, 0);
  }

  private updateButton(action: Action) {
    const button = this.buttons.get(action)!;
    const down = (isHold(action) && this.toggles.has(action))
      || [...this.contacts.values()].some(c => c.control === action);
    button.classList.toggle('mpt-down', down);
    if (isHold(action)) button.setAttribute('aria-pressed', String(down));
  }

  private release(id: number, completed: boolean) {
    const contact = this.contacts.get(id);
    if (!contact) return;
    this.contacts.delete(id);
    if (contact.element.hasPointerCapture(id)) contact.element.releasePointerCapture(id);
    if (contact.control === 'stick') this.centerStick();
    else {
      // A quick tap may begin and end between two simulation samples.
      if (completed && contact.pending) this.taps.add(contact.control);
      this.updateButton(contact.control);
    }
  }

  private clear() {
    this.taps.clear();
    this.toggles.clear();
    for (const id of this.contacts.keys()) this.release(id, false);
    this.centerStick();
    this.updateButton('block');
    this.updateButton('interact');
  }

  setVisible(visible: boolean): void {
    if (this.listeners.signal.aborted || this.root.hidden === !visible) return;
    this.root.hidden = !visible;
    if (!visible) this.clear();
  }

  setExplosionReady(ready: boolean): void {
    const button = this.buttons.get('explosion')!;
    if (button.disabled === !ready) return;
    if (!ready) {
      this.taps.delete('explosion');
      // The button can become disabled before the firing finger lifts.
      for (const [id, contact] of this.contacts) {
        if (contact.control === 'explosion') this.release(id, false);
      }
    }
    button.disabled = !ready;
  }

  sample(base: BrawlInput): BrawlInput {
    if (this.root.hidden) return base;
    // Keep any physical direction on its axis; the stick may supply the other.
    const x = base.x || this.x, z = base.z || this.z;
    const length = Math.max(1, Math.hypot(x, z));
    const input = { ...base, x: x / length, z: z / length };
    for (const action of this.taps) input[action] = true;
    this.taps.clear();
    for (const action of this.toggles) input[action] = true;
    for (const contact of this.contacts.values()) {
      if (contact.control !== 'stick' && (isHold(contact.control) || contact.pending)) input[contact.control] = true;
      contact.pending = false;
    }
    return input;
  }

  dispose(): void {
    this.setVisible(false);
    this.listeners.abort();
    this.root.remove();
  }
}
