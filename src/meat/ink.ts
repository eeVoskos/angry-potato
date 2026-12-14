// Paint at logical sizes; cache finished cutouts instead of tracing the art
// for every copy of an enemy on every frame.
export type Brush = CanvasRenderingContext2D;
export const INK = '#39252a';
export const PAPER = '#fff3d4';
export const TAU = Math.PI * 2;

export function canvasArt(width: number, height: number, paint: (c: Brush) => void, density = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * density);
  canvas.height = Math.ceil(height * density);
  const c = canvas.getContext('2d')!;
  c.scale(density, density);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  paint(c);
  return canvas;
}

export function shape(c: Brush, d: string, fill: string | CanvasGradient, edge?: string, width = 2) {
  const p = new Path2D(d);
  c.fillStyle = fill;
  c.fill(p);
  if (edge) {
    c.lineWidth = width;
    c.strokeStyle = edge;
    c.stroke(p);
  }
}

export function line(c: Brush, d: string, color: string, width = 2) {
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke(new Path2D(d));
}

export function oval(c: Brush, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, rotation = 0) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, rotation, 0, TAU);
  c.fill();
}

export function box(c: Brush, x: number, y: number, w: number, h: number, color: string | CanvasGradient) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

export function wash(c: Brush, top: number, bottom: number, ...colors: string[]) {
  const g = c.createLinearGradient(0, top, 0, bottom);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

export function noise(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A narrow paper rim puts the original pantry cutouts and Potato's existing
// sticker artwork in the same visual plane.
export function cutout(w: number, h: number, paint: (c: Brush) => void) {
  const face = canvasArt(w, h, paint, 2);
  const mask = canvasArt(w, h, c => {
    c.drawImage(face, 0, 0, w, h);
    c.globalCompositeOperation = 'source-in';
    box(c, 0, 0, w, h, PAPER);
  }, 2);
  return canvasArt(w, h, c => {
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      c.drawImage(mask, 1.7 * Math.cos(a), 1.7 * Math.sin(a), w, h);
    }
    c.drawImage(face, 0, 0, w, h);
  }, 2);
}
