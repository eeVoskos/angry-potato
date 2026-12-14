import type { AudioManager } from '../audio/audioManager';
import { createGiantSteakTexture, createMamaPotatoTexture, createSteakLiftingArmTexture, type MamaPose } from '../art/cookoutCast';
import { cookoutProps } from '../art/cookoutProps';
import type { PotatoMood } from '../art/spriteFactory';
import { FilmStrip, swimRing } from '../ui/filmStrip';
import { oval, type Brush } from './ink';

const DURATION = 8, GROWL = 2.10, SCREAM = 4.20, UNPINCH = 5.46;
const HELD_DRAWINGS = [
  [0, .62], [1.64, 1.8], [GROWL, 2.34], [2.93, 3.52], [SCREAM, 4.68],
  [5.22, 5.35], [UNPINCH, 6.08], [6.48, 6.60], [6.66, 7.63],
] as const;
const ease = (time: number, start: number, end: number) => {
  const p = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return p * p * (3 - 2 * p);
};
const mix = (a: number, b: number, f: number) => a + (b - a) * f;
const arc = (progress: number) => Math.sin(progress * Math.PI);
const image = (url: string) => { const img = new Image(); img.src = url; return img; };
const ready = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;
const floor = 389;

// The wide, singles and insert photograph one set. These coordinates, including
// the grip on the carton and the tip of Mama's mitten, never reset on a cut.
function blocking(t: number) {
  const enter = ease(t, 1.02, 2.12), crouch = ease(t, 3.03, 3.54);
  const spring = ease(t, 3.58, 4.31), settle = ease(t, 4.32, 4.55);
  const retreat = ease(t, 5.75, 8.32), dash = ease(t, 6.89, 8.13);
  const gait = 23 * enter + 32 * retreat;
  const stride = Math.sin(gait) * (arc(enter) + arc(retreat));
  const steakX = mix(1040, 624, enter) + 502 * retreat;
  const steakY = floor - 9 * Math.abs(stride);
  const bodyScaleY = .73 * (1 - .10 * crouch + .10 * spring);
  const shoulderX = steakX - 88, shoulderY = steakY - 181 * bodyScaleY;
  const boxX = steakX - 154 - 78 * crouch;
  const boxY = steakY - 15 + 3 * crouch - 96 * spring + 4 * settle;
  const catchBox = ease(t, 3.10, 3.64);
  const mamaX = mix(350, boxX, catchBox), mamaY = mix(368, boxY - 8, catchBox) - 44 * arc(catchBox);
  const mamaTurn = -.10 * arc(catchBox) - .07 * arc(spring);
  const mScale = .50;
  // (72,314) is the lower pinch just outside the fist on the Mama plate.
  const handX = mamaX + mScale * (-184 * Math.cos(mamaTurn) + 172 * Math.sin(mamaTurn));
  const handY = mamaY + mScale * (-184 * Math.sin(mamaTurn) - 172 * Math.cos(mamaTurn));
  const drop = ease(t, UNPINCH, 6.47);
  const clothX = mix(handX, 272, drop) - 11 * Math.sin(drop * Math.PI * 2);
  const clothY = mix(handY, 374, drop) - 18 * arc(drop);
  const heroX = 142 + 34 * ease(t, 1.40, 2.85) + 24 * ease(t, 5.72, 6.64) + 546 * dash;
  const heroY = 388 - 10 * Math.abs(Math.sin(dash * 27)) * arc(dash);
  return {
    steakX, steakY, stride, bodyScaleY, shoulderX, shoulderY, boxX, boxY,
    mamaX, mamaY, mamaTurn, clothX, clothY, drop, heroX, heroY, dash,
  };
}
type Blocking = ReturnType<typeof blocking>;

function camera(t: number, b: Blocking) {
  if (t < 1.64) return { x: 329 + 12 * ease(t, .18, 1.40), y: 226, zoom: 1.02 };
  if (t < 2.93) {
    // Low three-quarter single. He struts into his mark, plants, then growls.
    return { x: b.steakX - 58 + 20 * ease(t, 1.7, GROWL), y: 230 - 15 * ease(t, 1.7, GROWL), zoom: 1.40 + .07 * ease(t, 1.72, GROWL) };
  }
  if (t < SCREAM) return { x: 482, y: 233 - 30 * ease(t, 3.57, SCREAM), zoom: 1.12 };
  if (t < 5.55) {
    // Mama fills the frame. There is negative space on her left for the hand
    // and just enough Steak and box on the right to explain her eyeline.
    return { x: b.mamaX + 48, y: b.mamaY - 132, zoom: 1.73 };
  }
  if (t < 6.66) {
    // Match on the red checks. Pan down to meet the hero at the same tile.
    return { x: b.clothX + 3, y: b.clothY - 6 - 24 * b.drop, zoom: 1.88 };
  }
  return { x: 389 + 214 * ease(t, 7.03, 8), y: 232, zoom: 1.03 };
}

function shadow(c: Brush, x: number, y: number, w: number, h: number, alpha = .28) {
  c.save(); c.translate(x, y); c.scale(w, h);
  const g = c.createRadialGradient(0, 0, .2, 0, 0, 1);
  g.addColorStop(0, `rgba(61,39,43,${alpha})`); g.addColorStop(.64, `rgba(83,53,52,${alpha * .7})`);
  g.addColorStop(1, 'rgba(89,68,59,0)');
  c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
}

// A single registered cel painted in local drawing units (512 per actor).
function actor(c: Brush, plate: CanvasImageSource, x: number, y: number, sx: number, sy = sx, angle = 0) {
  c.save(); c.translate(x, y); c.rotate(angle); c.scale(sx, sy);
  c.drawImage(plate, -256, -486, 512, 512); c.restore();
}

export class PoolsideFilm {
  private readonly strip: FilmStrip;
  private readonly canvas = document.createElement('canvas');
  private readonly c = this.canvas.getContext('2d', { alpha: false })!;
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly backdrop = image('./art/arenas/waterpark.jpg');
  private readonly ring = image(`data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="-37 -37 74 74">${swimRing}</svg>`)}`);
  private readonly props = cookoutProps();

  constructor(host: HTMLElement, private readonly audio: AudioManager,
    private readonly heroBody: (mood: PotatoMood) => HTMLCanvasElement) {
    const density = Math.min(2, Math.max(1, (host.clientWidth / 800) * (window.devicePixelRatio || 1)));
    this.canvas.width = Math.round(800 * density); this.canvas.height = Math.round(450 * density);
    this.canvas.style.cssText = 'width:100%;height:100%;min-width:0;min-height:0;object-fit:contain;display:block;';
    this.strip = new FilmStrip(host,
      'At the cookout, Giant Steak lifts Mama Potato in a takeaway carton. She screams, looks back and drops her checkered napkin. Her little potato follows.',
      this.canvas, DURATION);
    this.draw(0);
  }

  setVisible(visible: boolean): void { this.strip.root.hidden = !visible; }
  close(): void { this.strip.close(); }

  update(dt: number, skip: boolean): boolean {
    const before = this.strip.time;
    if (this.strip.advance(dt, skip)) return true;
    const t = this.strip.time;
    if (before < GROWL && t >= GROWL) this.audio.playSfx('vocals/giant-steak-growl');
    if (before < SCREAM && t >= SCREAM) this.audio.playSfx('vocals/mama-scream');
    this.draw(t);
    return false;
  }

  private draw(t: number): void {
    // In reduced motion, page through held drawings on the same sound marks.
    if (this.reduced.matches) {
      const time = t;
      for (const [cut, exposure] of HELD_DRAWINGS) {
        if (time < cut) break;
        t = exposure;
      }
    }
    const b = blocking(t), lens = camera(t, b), c = this.c;
    c.setTransform(this.canvas.width / 800, 0, 0, this.canvas.height / 450, 0, 0);
    c.fillStyle = '#d2bb96'; c.fillRect(0, 0, 800, 450);
    c.save(); c.translate(400, 225); c.scale(lens.zoom, lens.zoom); c.translate(-lens.x, -lens.y);
    // Keep the painted tiles fixed under feet and napkin across camera cuts.
    if (ready(this.backdrop)) c.drawImage(this.backdrop, -142, -104, 1260, 703);
    const sunlight = c.createLinearGradient(0, -50, 0, 520);
    sunlight.addColorStop(0, '#f1d39d24'); sunlight.addColorStop(.65, '#ffd79c18'); sunlight.addColorStop(1, '#ae704b40');
    c.fillStyle = sunlight; c.fillRect(-142, -120, 1300, 770);

    shadow(c, 231, 344, 117, 12, .3);
    c.drawImage(this.props.table, 102, 197, 262, 158);
    if (ready(this.ring)) {
      shadow(c, 83, 366, 48, 9);
      c.save(); c.translate(83, 335); c.rotate(-.29); c.scale(.93, 1);
      c.drawImage(this.ring, -43, -43, 86, 86);
      oval(c, -16, -23, 10, 2.4, '#fff8dca0', -.52); c.restore();
    }
    // First indication of the intruder: his long shadow reaches their feet.
    const looming = ease(t, 1.02, 1.64);
    shadow(c, b.steakX - 88 - 143 * looming, 384, 99 + 144 * looming, 16, .27);
    shadow(c, b.steakX, floor, 109, 14, .38);
    shadow(c, b.mamaX, 369, 79, 11, .30 * (1 - ease(t, 3.45, 4.25)));
    shadow(c, b.boxX, floor - 3, 98, 12, .23);
    shadow(c, b.heroX, 388, 65, 10, .36);
    if (b.drop === 1) this.napkin(b);

    const heroTilt = -.10 * arc(ease(t, 1.35, 1.95)) + .15 * arc(ease(t, 6.56, 7.10)) + .19 * arc(b.dash);
    const hero = this.heroBody(t < 1.44 ? 'happy' : t < 6.66 ? 'grumpy' : 'angry');
    actor(c, hero, b.heroX, b.heroY, .53, .53, heroTilt);

    this.workingArm(b, false);
    const roaring = t >= GROWL && t < 2.93;
    const steakPose = roaring ? 'growl' : b.stride > .12 ? 'strut' : b.stride < -.12 ? 'backstep' : 'carry';
    actor(c, createGiantSteakTexture(steakPose).image, b.steakX, b.steakY, .73, b.bodyScaleY, -.033 * b.stride);
    c.drawImage(this.props.boxBack, b.boxX - 111, b.boxY - 120, 218, 132);
    const mood: MamaPose = t < 1.44 ? 'welcome' : t < SCREAM ? 'startled' : t < 5.22 ? 'scream' : 'release';
    actor(c, createMamaPotatoTexture(mood).image, b.mamaX, b.mamaY, .50, .50, b.mamaTurn);
    c.drawImage(this.props.boxFront, b.boxX - 111, b.boxY - 120, 218, 132);
    this.workingArm(b, true);

    if (b.drop < 1) this.napkin(b);
    c.restore();
  }

  private napkin(b: Blocking) {
    const c = this.c;
    // Keep the SAME scrap in view: the hand opens, it flutters, it lands.
    shadow(c, b.clothX + 3, 384, 21 + 7 * (1 - b.drop), 4, .24 * b.drop);
    c.save(); c.translate(b.clothX, b.clothY);
    c.rotate(-.24 + .53 * Math.sin(b.drop * Math.PI * 2) - .12 * b.drop);
    c.scale(1 - .22 * Math.sin(b.drop * Math.PI), 1 - .62 * b.drop);
    c.drawImage(this.props.cloth, -11, -6, 57, 53); c.restore();
  }

  private workingArm(b: Blocking, palmOnly: boolean) {
    const c = this.c;
    const dx = b.boxX + 78 - b.shoulderX, dy = b.boxY - 12 - b.shoulderY;
    c.save(); c.translate(b.shoulderX, b.shoulderY);
    c.rotate(Math.atan2(dy, dx) - Math.atan2(-4, -181));
    const length = Math.hypot(dx, dy) / Math.hypot(181, 4);
    c.scale(length, .68); c.translate(-225, -76);
    if (palmOnly) { c.beginPath(); c.rect(0, 0, 80, 132); c.clip(); }
    c.drawImage(createSteakLiftingArmTexture().image, 0, 0, 256, 256); c.restore();
  }
}
