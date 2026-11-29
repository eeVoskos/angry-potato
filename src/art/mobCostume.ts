import type { VeggieKind } from '../types';

export type MobPose = 'normal' | 'windup' | 'attack' | 'hurt';

// Draw inside the original sticker silhouette pass. Coordinates are on the
// 512px character sheet, so equipment follows its owner through every flip.
export function drawMobCostume(c: CanvasRenderingContext2D, kind: VeggieKind, pose: MobPose): void {
  const ready = pose === 'windup', strike = pose === 'attack';
  const outline = '#392b38', gold = '#ffc967', iron = '#a5c5cf', leather = '#9c6043';
  c.save();
  c.lineCap = 'round'; c.lineJoin = 'round';
  function shape(d: string, fill: string, width = 7) {
    const path = new Path2D(d);
    c.fillStyle = fill; c.fill(path);
    if (width) { c.lineWidth = width; c.strokeStyle = outline; c.stroke(path); }
  }
  function oval(x: number, y: number, rx: number, ry: number, fill: string, width = 5) {
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    c.fillStyle = fill; c.fill();
    if (width) { c.lineWidth = width; c.strokeStyle = outline; c.stroke(); }
  }
  function line(d: string, color: string, width: number) {
    c.strokeStyle = color; c.lineWidth = width; c.stroke(new Path2D(d));
  }
  function handle(x: number, y: number, angle: number, fingers: string, tool: () => void) {
    c.save(); c.translate(x, y); c.rotate(angle);
    tool();
    oval(-4, 1, 17, 13, fingers, 4);
    line('M-5 -6l-1 10M3 -4l-1 9', outline, 2.5);
    c.restore();
  }
  switch (kind) {
    case 'carrot':
      shape('M158 176Q106 174 109 99Q130 130 166 124L186 145ZM338 140Q379 140 388 92Q408 162 350 178Z', '#ffe3ad');
      shape('M151 194Q158 111 248 105Q332 100 355 179L353 201Q250 179 151 208Z', '#798c9a');
      shape('M151 184Q245 155 354 179L356 199Q240 183 150 207Z', gold);
      shape('M235 109L253 104 270 177 246 177Z', iron, 4);
      for (const x of [172,213,293,337]) oval(x, x < 210 ? 191 : 183, 4, 4, '#77524c', 0);
      handle(362, strike ? 296 : 326, ready ? -.62 : strike ? 1.05 : .24, '#ff9d49', () => {
        shape('M-7 32L-9 -121 6 -128 9 31Z', leather);
        shape('M-17 -119L15 -131Q40 -123 54 -139Q68 -103 45 -79Q25 -97 -15 -94Z', iron);
        line('M50 -126Q57 -107 45 -91', '#eff9ea', 7);
      });
      break;
    case 'parsnip':
      shape('M139 189Q159 157 175 144Q207 95 243 108L315 148 359 122Q358 167 326 195Q247 179 139 207Z', '#30394c');
      line('M151 189Q224 164 321 181L350 143', gold, 9);
      oval(242,150,16,13,'#fff2ce'); oval(237,150,3,4,outline,0); oval(247,149,3,4,outline,0);
      line('M174 208L310 251', leather, 9);
      shape('M199 222Q226 212 250 225Q247 259 224 260Q201 258 199 222Z', '#3f363f', 4);
      handle(358, strike ? 294 : 322, ready ? -.50 : strike ? .98 : .26, '#f2d9a5', () => {
        shape('M-6 -14Q34 -103 5 -145Q67 -120 24 -12Z', '#cde3dd');
        shape('M-17 -19Q37 -25 29 9Q24 36 -3 31L-7 18Q18 20 16 -8L-18 -5Z', gold, 5);
      });
      break;
    case 'onion':
      // Off-center cap keeps the onion's pointed crown and papery layers visible.
      shape('M141 211Q146 173 161 153L177 112 209 170 227 181 223 194Z', '#438499');
      line('M148 205L220 185', gold, 8);
      oval(177,112,10,10,'#ed7862',4);
      shape('M159 382Q204 399 252 393Q312 389 345 371L352 391Q263 439 156 406Z', '#f0b74f');
      for (const x of [207,302]) {
        line(`M${x-21} 449l40 8 -38 7 38 7 -36 8`, iron, 8);
        oval(x,483,34,8,'#94724c');
      }
      break;
    case 'sprout':
      shape('M142 245Q140 159 210 142Q301 113 353 200L355 230Q250 204 142 254Z', '#3386a4');
      shape('M204 145Q233 131 263 134L290 218 249 218Z', '#ffe787', 4);
      line('M146 244Q246 202 352 228', '#163f58', 10);
      for (const x of [207,301]) {
        line(`M${x-34} 476h68`, '#ecc55b', 12);
        for (const dx of [-22,22]) oval(x+dx,482,11,11,'#dc7465');
      }
      break;
    case 'broccoli':
      shape('M154 390Q252 413 353 388L341 437 270 449 249 431 225 451 164 437Z', '#4193bb');
      line('M162 396Q250 420 345 394', '#fff1cd', 12);
      for (const [x,y] of [[120,336],[378,344]]) {
        c.save(); c.translate(x, y - (strike ? 34 : ready ? 12 : 0));
        if (strike && x > 300) {
          shape('M-16 -13Q13 -25 51 -21L61 6Q24 22 -15 18Z', '#76bc8d');
          c.translate(43, -6);
        }
        shape('M-27 12Q-48 -5 -34 -31Q-25 -52 6 -48Q43 -46 45 -16Q51 8 29 20L23 36 -22 36Z', '#d54b53');
        shape('M-24 17L28 13 25 36 -22 39Z', '#f3d9b9', 4);
        line('M-19 -26Q-10 -40 6 -36', '#ffb192', 7);
        c.restore();
      }
      break;
    case 'radish':
      shape('M142 247Q141 164 223 150Q305 128 350 196L375 218 356 243Q249 218 142 258Z', '#ffe4a1');
      shape('M179 172L202 160 244 232 218 238Z', '#ce314e', 4);
      for (let i = 0; i < 4; i++) shape(`M${254+i*18} 199h9v9h-9ZM${263+i*18} 208h9v9h-9Z`, '#3e3a48', 0);
      line('M160 247Q239 214 355 234', '#503e4e', 9);
      shape('M182 351Q119 327 72 367L114 365 87 393Q140 385 185 370Z', '#f7a540');
      break;
    case 'turnip':
      shape('M141 391Q250 431 364 386L359 417Q265 466 141 426Z', '#243f61');
      shape('M236 416L311 412 299 472 247 465Z', '#385981');
      line('M252 425L259 452M275 425L281 456M299 423L300 449', gold, 7);
      shape('M167 197Q218 157 245 163Q207 136 222 114Q235 98 256 116Q285 94 297 116Q309 135 278 156Q322 153 349 186L330 201Q254 172 182 214Z', '#373448');
      line('M233 149L277 145', gold, 9);
      for (const [x,y] of [[101,336],[394,346]]) {
        const py = y - (strike ? 24 : 0);
        line(`M${x-21} ${py+17}q20 12 41 0`, '#e4c292', 11);
        line(`M${x-20} ${py+25}q20 12 40 0`, '#fff1d5', 7);
      }
      if (strike) {
        shape('M385 303Q400 294 420 300L437 294Q435 268 447 270Q458 269 458 289Q468 276 476 287L473 311Q487 300 489 315Q485 336 460 343Q429 352 392 336Z', '#f5ddae', 6);
        line('M428 299l6 39M438 299l6 38', '#9683a8', 6);
      }
      break;
    case 'pepper':
      shape('M154 207Q236 171 335 190L353 210Q258 197 161 228Z', '#293248');
      shape('M170 288Q247 307 349 281Q341 342 298 355L204 338Z', '#343852');
      line('M202 316Q247 323 305 303', '#6b617e', 6);
      shape('M171 213Q112 170 78 196L119 208 85 232 161 232Z', '#b33350');
      if (!strike) handle(370,326,ready ? -.45 : 0,'#fa654d', () =>
        shape('M0 -12L27 -58 21 -26 55 -16 25 -9 19 23 8 0 -21 9Z',iron,4));
      break;
    case 'eggplant':
      shape('M97 300L143 287 171 308 162 354Q154 377 133 389Q91 367 88 323Z', '#667890');
      shape('M101 311L140 303 154 317 148 346 129 369Q106 352 101 311Z', '#934c86', 4);
      line('M129 315v35M117 330h24', gold, 6);
      handle(384,strike ? 312 : 340,ready ? -.23 : strike ? 1.21 : .11,'#a8afbe', () => {
        shape('M-6 55L-6 -122H6V55Z',leather,5);
        shape('M-17 -116L0 -175 19 -121 4 -103Z',iron);
        shape('M4 -104L54 -97 31 -80 5 -84Z','#d55680',4);
      });
      break;
    case 'celery':
      shape('M142 188Q182 160 229 133L275 139 331 177 370 184Q327 206 257 186Q190 199 142 188Z', '#377454');
      shape('M240 143Q248 95 295 88Q288 126 253 149Z', '#f0a455', 5);
      line('M162 340L281 412', leather, 16);
      handle(370, strike ? 294 : 324, -.10, '#a6d753', () => {
        const pull = ready ? -85 : -40;
        line(`M-40 -107L${pull} 0 -36 102`, '#fff2c7', 6);
        line('M-40 -107Q18 -64 5 0Q17 59 -36 102', outline, 18);
        line('M-40 -107Q18 -64 5 0Q17 59 -36 102', '#d89351', 10);
        if (!strike) {
          line(`M${pull} 0H78`, '#674734', 7);
          shape('M77 -9L97 0 77 10Z', iron, 3);
        }
      });
      break;
  }
  c.restore();
}
