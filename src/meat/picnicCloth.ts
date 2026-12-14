import { box, line, shape, type Brush } from './ink';

export function gingham(c: Brush, path: string, left: number, top: number, width: number, height: number) {
  c.save();
  shape(c, path, '#fff0c9', '#674741', 2);
  c.clip(new Path2D(path));
  for (let x = left; x < left + width; x += 10) box(c, x, top, 5, height, '#bd413c85');
  for (let y = top; y < top + height; y += 10) box(c, left, y, width, 5, '#bd413c85');
  c.restore();
}

export function napkin(c: Brush, x: number, y: number, tilt: number) {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  const cloth = 'M-18 0 Q-9 -3 0 0 T19 -1 L14 24 Q6 18 -1 29 Q-10 23 -17 27Z';
  shape(c, cloth, '#fff0c9', '#674741', 2);
  c.clip(new Path2D(cloth));
  for (let stripe = -16; stripe < 29; stripe += 10) {
    box(c, stripe, -3, 5, 35, '#bd413c85');
    box(c, -18, stripe, 39, 5, '#bd413c85');
  }
  line(c, 'M-16 3 Q-9 0 -7 5 M-1 0 Q2 13 -1 26', '#78504c80', 2);
  c.restore();
}
