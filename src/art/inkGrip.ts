const rightGrips = new WeakMap<HTMLCanvasElement, { u: number; v: number }>();
const leftGrips = new WeakMap<HTMLCanvasElement, { u: number; v: number }>();

/** Find the little ink hand at the edge of a fighter cel, once per side. */
export function drawnGrip(canvas: HTMLCanvasElement, side: 1 | -1 = 1) {
  const cache = side === 1 ? rightGrips : leftGrips;
  const found = cache.get(canvas);
  if (found) return found;
  const { width, height } = canvas;
  const top = Math.round(height * .46), rows = Math.round(height * .35);
  const pixels = canvas.getContext('2d')!.getImageData(0, top, width, rows).data;
  const edges = new Int16Array(rows);
  const imageX = (x: number) => side === 1 ? x : width - 1 - x;
  const solid = (x: number, y: number) => pixels[(y * width + imageX(x)) * 4 + 3] >= 190;
  for (let y = 0; y < rows; y++) {
    let x = width - 1;
    while (x > 0 && !solid(x, y)) x--;
    edges[y] = x;
  }
  let best = -Infinity, row = Math.round(rows * .60);
  for (let y = 8; y < rows - 8; y++) {
    const tip = Math.min(edges[y - 2], edges[y], edges[y + 2]);
    const shoulder = Math.max(edges[y - 8], edges[y + 8]);
    const score = tip + .65 * Math.max(0, tip - shoulder) - .25 * Math.abs(y - rows * .60);
    if (score > best) { best = score; row = y; }
  }
  const tip = edges[row];
  let palm = tip;
  // Sit just inside the ink so the painted mitt covers the handle.
  while (palm > tip - width * .025 && palm > 0 && solid(palm - 1, row)) palm--;
  const grip = { u: (imageX(palm) + .5) / width, v: (top + row + .5) / height };
  cache.set(canvas, grip);
  return grip;
}
