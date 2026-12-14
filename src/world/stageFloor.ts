import type { ArenaTheme } from '../types';

// Rear edge of the unobstructed ground in each painting, measured down from
// the top. Samples are at the centers of equal-width strips across the image.
// Campaign paintings contain three locations; the colosseum is one panel.
const FLOOR_EDGE: Record<ArenaTheme, readonly number[]> = {
  garden:     [52,52,52,52, 55,55,62,60, 55,55,55,55],
  pantry:     [60,60,60,60, 60,60,60,60, 60,62,67,66],
  cellar:     [47,47,47,47, 48,49,51,50, 50,49,50,49],
  meadow:     [50,50,50,50, 63,60,55,55, 50,60,60,50],
  forest:     [67,67,72,75, 67,67,72,75, 67,67,72,75],
  backyard:   [52,52,52,52, 51,50,50,51, 51,51,50,51],
  greenhouse: [45,45,45,45, 45,46,54,53, 48,51,55,60],
  volcano:    [64,64,64,64, 64,64,64,64, 64,64,64,64],
  castle:     [72,72,72,72, 72,72,72,72, 72,72,72,72],
  waterpark:  [62,62,62,62, 62,62,62,62, 62,62,62,62],
  colosseum:  [56,59,59,56],
};

export const STAGE_PITCH = Math.atan(.4);
export const CAMERA_Z = 25;
export const REAR_Z = -7;
export const FRONT_Z = 7;
const sin = Math.sin(STAGE_PITCH);
const cos = Math.cos(STAGE_PITCH);

// Coordinates along the camera's up axis. The nearest standing feet always
// land at 96% of the viewport height, including after a portrait/landscape turn.
export function floorFrame(viewHeight: number) {
  const center = .46 * viewHeight - FRONT_Z * sin;
  return {
    center,
    cameraY: (center + CAMERA_Z * sin) / cos,
    top: viewHeight / 2 + .7,
    seam: -REAR_Z * sin - center,
    bottom: -viewHeight / 2 - .7,
  };
}

// One source pixel gets the same screen scale on both axes. Crop surplus
// sky/ground (or the sides in portrait) rather than pinching individual panels.
export function fitPainting(width: number, aspect: number, tiles: number, frame: ReturnType<typeof floorFrame>, horizon: number) {
  const height = Math.max(width / (tiles * aspect), frame.top - frame.bottom);
  const repeats = width / (height * aspect);
  const top = Math.min(frame.bottom + height, Math.max(frame.top, frame.seam + horizon * height));
  return { height, repeats, centerY: top - height / 2 };
}

// A single landscape and floor plate is permanently registered to the
// trail. Leave a little image below the front-most feet for camera shake.
export function fitTrailPlate(width: number, aspect: number) {
  const height = width / aspect;
  return { height, centerY: -FRONT_Z * sin - 1 + height / 2 };
}

export class StageFloor {
  private samples: readonly number[];
  private repeat: boolean;
  private readonly left: number;
  private readonly width: number;
  frame = floorFrame(12);
  private readonly panelSeams: number[];

  constructor(theme: ArenaTheme, centerX: number, width: number, panoramic: boolean) {
    this.samples = panoramic ? FLOOR_EDGE[theme] : FLOOR_EDGE[theme].slice(0, 4);
    this.repeat = !panoramic;
    this.left = centerX - width / 2;
    this.width = width;
    this.panelSeams = [];
    for (let i = 0; i < this.samples.length; i += 4) {
      this.panelSeams.push(Math.min(...this.samples.slice(i, i + 4)) / 100);
    }
  }

  useEntrancePanel(): void {
    this.samples = this.samples.slice(0, 4);
    this.repeat = true;
  }

  // Give each painted location a full fighting lane, even if the next panel
  // has a much taller castle wall. Ease the framing through the painted joins.
  seamAt(u: number): number {
    if (this.repeat) return this.panelSeams[0];
    for (let i = 1; i < this.panelSeams.length; i++) {
      const t = (u - i / 3) * 15 + .5;
      if (t <= 0) return this.panelSeams[i - 1];
      if (t < 1) return this.panelSeams[i - 1] * (1 - t) + this.panelSeams[i] * t;
    }
    return this.panelSeams[this.panelSeams.length - 1];
  }

  backZ(x: number): number {
    let u = (x - this.left) / this.width;
    const seam = this.seamAt(u);
    if (this.repeat) {
      // The single-panel texture is mirrored on both sides of its center tile.
      const tile = u * 3 - 1;
      const local = tile - Math.floor(tile);
      u = Math.abs(Math.floor(tile) % 2) === 1 ? 1 - local : local;
    }
    const strip = Math.max(0, Math.min(1, u)) * this.samples.length;
    const i = Math.min(this.samples.length - 1, Math.floor(strip));
    const offset = (strip - i) * 2 - 1;
    const neighbor = Math.max(0, Math.min(this.samples.length - 1, i + Math.sign(offset)));
    // Use the deeper of the two bounds at a join. This gives sloping corners
    // without cutting across the base of a crate in the more obstructed strip.
    const rise = Math.max(0, this.samples[neighbor] - this.samples[i]);
    const v = (this.samples[i] + rise * Math.abs(offset) + 2) / 100;
    const offsetZ = v >= seam
      ? (v - seam) / (1 - seam) * (this.frame.seam - this.frame.bottom)
      : (v - seam) / seam * (this.frame.top - this.frame.seam);
    return REAR_Z + offsetZ / sin;
  }
}
