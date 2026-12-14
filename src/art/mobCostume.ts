import type { VeggieKind } from '../types';
import type { CarrotRole } from '../data/carrotRaid';
import { VEGGIE_CREWS, VEGGIE_SHOTS } from '../data/veggieRoles';

export type MobPose = 'normal' | 'windup' | 'attack' | 'hurt';

// Draw inside the original sticker silhouette pass. Coordinates are on the
// 512px character sheet, so equipment follows its owner through every flip.
export function drawMobCostume(c: CanvasRenderingContext2D, kind: VeggieKind, pose: MobPose,
  carrot?: CarrotRole | 'open' | 'chief' | 'chief-bare' | 'chief-recover'): void {
  const ready = pose === 'windup', strike = pose === 'attack';
  const outline = '#392b38', gold = '#ffc967', iron = '#a5c5cf', leather = '#9c6043', paper = '#fff2d1';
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
  if (kind !== 'carrot' && carrot && carrot !== 'chief' && carrot !== 'chief-bare' && carrot !== 'chief-recover') {
    const { color, bright, shield } = VEGGIE_CREWS[kind];
    const skin = { parsnip: '#f3e5c3', onion: '#ba668b', sprout: '#8cbd50', broccoli: '#73a774',
      radish: '#f4787d', turnip: '#e9dcbd', pepper: '#ef6255', eggplant: '#9565ba', celery: '#b1d365' }[kind];
    if (carrot === 'thrower') {
      // Slim headgear, no shield and a prop held at arm's length. These
      // read independently of the food's body color and the warning tint.
      const cap = {
        parsnip: 'M143 194Q187 157 218 110Q250 155 334 165L351 187Q250 161 143 209Z',
        onion: 'M143 215Q163 158 192 155L224 198Z',
        sprout: 'M148 232Q165 152 252 167Q327 162 353 221L347 238Q268 202 148 244Z',
        broccoli: 'M137 230Q231 194 365 214L365 237Q254 216 142 247Z',
        radish: 'M146 245Q147 159 240 157Q334 153 371 218L352 243Q260 212 146 251Z',
        turnip: 'M153 209Q247 176 353 198L349 215Q251 193 159 227Z',
        pepper: 'M151 218Q245 173 350 200L349 218Q255 202 157 237Z',
        eggplant: 'M155 212Q188 154 246 163L329 185L349 215Q256 188 158 229Z',
        celery: 'M145 190Q203 139 267 141L335 177 368 182Q299 208 249 182Q189 208 145 190Z',
      }[kind];
      shape(cap, color, 8);
      line(kind === 'radish' ? 'M161 234Q248 198 350 226' : 'M164 212Q228 191 291 192', bright, 6);
      if (kind === 'radish') {
        shape('M216 158Q245 150 264 157L290 217L266 216Z', bright, 5);
        line('M261 388Q249 426 271 449', '#fff1ce', 10);
      }
      if (kind === 'pepper') shape('M153 211Q101 181 64 207L110 217L76 244L160 231Z', '#ab394d', 8);
      if (kind === 'parsnip') shape('M180 244Q203 231 227 244L218 267Q195 275 181 263Z', outline, 0);
      if (!strike) handle(377, ready ? 275 : 349, ready ? -.35 : .24, skin, () => {
        const prop = VEGGIE_SHOTS[kind];
        if (kind === 'turnip') {
          shape('M-9 22L-13 -34Q-65 -61 -53 -104Q-6 -128 48 -98Q59 -59 11 -32L7 22Z', bright);
          line('M-45 -92L-4 -38L1 -104M5 -36L39 -90', color, 5);
        } else if (kind === 'celery' || kind === 'eggplant') {
          line('M-20 -94L-67 -15L-17 64', paper, 5);
          line('M-20 -94Q36 -22 -17 64', color, 13);
          shape('M-52 -20L55 -30 76 -14 54 -2-52 -9Z', bright, 5);
        } else if (kind === 'pepper') {
          shape('M6 -17L27 -63 26 -32 59 -21 29 -18 22 18 9 -6 -20 1Z', bright, 5);
        } else {
          shape('M-4 -8Q-24 -18 -25 -50Q-19 -81 13 -78Q40 -72 39 -40Q33 -12 -4 -8Z', prop.color, 7);
          line('M-12 -53Q-4 -68 14 -67', paper, 6);
        }
      });
    } else if (carrot === 'bruiser') {
      const y = ready ? 258 : strike ? 294 : 352;
      shape('M149 362Q251 416 361 362L347 419Q253 457 165 410Z', color, 9);
      line('M170 398Q252 429 344 395', bright, 9);
      for (const [shoulder, palm] of [[155, strike ? 96 : 83], [353, strike ? 444 : 424]]) {
        shape(`M${shoulder} 293Q${palm} ${y - 45} ${palm} ${y}Q${palm} ${y + 44} ${shoulder} 359Z`, skin, 9);
        oval(palm, y, 39, y === 294 ? 28 : 35, skin, 8);
        line(`M${palm - 18} ${y - 12}l5 20m9-24 4 21m8-20 5 17`, outline, 4);
      }
    } else {
      const lowered = carrot === 'open';
      shape('M101 310Q98 266 151 254L200 286Q246 301 307 281L353 251Q396 255 415 299L407 326 347 343 329 416Q246 446 169 410L157 338Z', color, 9);
      shape('M113 290Q143 261 172 280L178 299 115 325ZM340 290Q367 252 393 271L408 295 350 318Z', '#91aab3', 7);
      shape('M142 211Q149 130 232 123Q329 104 366 199L355 226Q261 206 151 234Z', color, 9);
      line('M169 208Q267 175 353 202M182 376Q248 408 336 369', bright, 8);
      const face = {
        round: 'M0 -96Q94 -92 95 -5Q97 91 2 93Q-96 90 -92 -4Q-90 -94 0 -96Z',
        lid: 'M-94 -55Q2 -102 95 -57L88 52Q4 103-88 54Z',
        leaf: 'M-80 -67Q23 -107 89 -60Q112 32 1 99Q-101 53-80 -67Z',
        tower: 'M-75 -92Q-2 -113 78 -90L75 45Q53 89 0 110Q-65 74-78 27Z',
        board: 'M-60 -104Q-3 -129 46 -94Q83 -45 69 39Q60 103 1 116Q-65 98-76 36Q-94 -44-60 -104Z',
      }[shield];
      c.save();
      c.translate(lowered ? 123 : 369, lowered ? 372 : 348);
      c.rotate(lowered ? -.33 : .13);
      c.scale(lowered ? .7 : .95, lowered ? .74 : .95);
      shape(face, color, 12);
      line('M-43 -68Q-6 -84 38 -63M-46 42Q-2 59 48 37', bright, 7);
      shape('M-45 16L35 -41L46 -18L-37 43Z', bright, 5);
      oval(-1, -1, 22, 20, '#becbd3', 6);
      c.restore();
      handle(strike ? 340 : 389, ready ? 287 : 340, strike ? 1.02 : -.2, skin, () => {
        if (kind === 'eggplant') {
          shape('M-7 24L-7 -138H7V24Z', leather);
          shape('M-21 -133L0 -177L20 -137L0 -121Z', iron);
        } else if (kind === 'turnip' || kind === 'radish' || kind === 'sprout' || kind === 'onion') {
          shape('M-22 13Q-35 -4 -18 -23Q-4 -44 19 -27Q39 -15 28 10L15 25Z', '#93a9ac', 6);
        } else {
          shape(kind === 'parsnip' || kind === 'broccoli' ? 'M-8 21L-12 -23Q30 -77 13 -133Q77 -117 43 -57L16 -14L9 18Z' :
            'M-8 28L-8 -129Q-13 -143 0 -150Q14 -148 10 -131L9 26Z', kind === 'pepper' || kind === 'celery' ? leather : iron);
        }
      });
    }
    c.restore();
    return;
  }
  switch (kind) {
    case 'carrot': {
      if (carrot === 'thrower') {
        // The exposed leaves and long scarf keep the thrower narrow and
        // recognizable even for the few frames when their hand is empty.
        const tail = ready ? -22 : strike ? -44 : 0;
        shape(`M167 203Q115 ${187 + tail} 54 ${218 + tail}L101 ${231 + tail}L63 ${261 + tail}Q124 ${252 + tail} 176 221Z`, '#af3f5d');
        line(`M82 ${223 + tail}Q132 ${202 + tail} 163 212`, '#ff9a8c', 6);
        shape('M154 191Q233 166 353 174L358 198Q251 188 153 216Z', '#c34761');
        line('M168 194Q238 176 334 182', '#ffb084', 7);
        oval(157, 209, 14, 15, '#923551', 5);
        shape('M168 357Q252 371 347 347L337 369Q255 399 175 377Z', '#844855', 5);
        shape('M198 365l35 6-6 37-30-5Z', '#bb8055', 5);
        line('M206 377l18 3m-19 7l14 2', '#f9bc72', 4);
        if (!strike) {
          handle(ready ? 349 : 376, ready ? 248 : 354, ready ? -.92 : .85, '#ff9d49', () => {
            shape('M-7 26L-6 -88 7 -95 9 24Z', leather, 6);
            shape('M-13 -90L17 -93 48 -112Q61 -87 46 -62L-13 -68Z', '#f8d9a1', 6);
            line('M46 -101Q51 -82 42 -71', '#fff2cc', 5);
          });
        }
        break;
      }
      if (carrot === 'guard' || carrot === 'open') {
        const lowered = carrot === 'open';
        const steel = '#465a79', blue = '#327780';
        // The two horns, squared shoulders and one oversized shield read
        // through the crowd. When it drops, the broad armor stays visible.
        shape('M102 320Q89 276 134 255L171 258 196 289Q249 274 309 291L350 255Q385 248 414 279L417 313 351 334 334 402Q257 433 181 408L160 332Z', steel, 10);
        shape('M107 291Q134 268 161 276L175 299 115 322Z M340 291Q362 258 391 264L409 286 355 312Z', '#95b5bf', 7);
        shape('M177 337Q247 361 342 328L328 392Q253 426 192 392Z', '#607c9c', 7);
        line('M189 353Q246 374 331 346M190 374Q251 398 327 368', '#b4d6de', 7);
        for (const x of [203, 232, 262, 291, 316]) oval(x, 389 - (x - 257) ** 2 / 215, 4, 4, gold, 0);
        shape('M161 173Q111 158 92 89Q128 111 171 110L194 133ZM322 132Q369 110 389 67Q411 141 355 170Z', '#fff0bb', 10);
        shape('M145 207Q139 112 231 98Q302 84 344 137Q363 155 367 200L350 220Q254 198 164 225Z', steel, 10);
        shape('M147 187Q243 154 359 176L366 204Q261 190 162 220Z', '#9fc4cb', 7);
        shape('M224 101Q243 93 268 97L282 170L252 177Z', '#d4dfe0', 5);
        line('M241 107l16 55', '#fff3cf', 5);
        for (const [x, y] of [[175, 197], [211, 189], [311, 191], [342, 193]]) oval(x, y, 5, 5, gold, 3);

        c.save();
        c.translate(lowered ? 131 : 379, lowered ? 385 : 344);
        c.rotate(lowered ? -.39 : .12);
        c.scale(lowered ? .65 : 1, lowered ? .76 : 1);
        shape('M-92 -79Q-12 -116 82 -88L83 -16Q79 57 0 101Q-81 61-88 -12Z', '#e9d5a3', 10);
        shape('M-72 -65Q-8 -93 64 -71L64 -16Q60 41 0 77Q-62 45-68 -14Z', blue, 6);
        shape('M-48 11L41 -47 46 -24 -39 37Z', '#95cbbe', 4);
        oval(1, -11, 23, 23, '#c2d5d5', 6);
        oval(-3, -15, 8, 9, '#fff2d2', 0);
        for (const [x, y] of [[-69, -71], [63, -76], [-72, 9], [66, 10], [0, 86]]) oval(x, y, 5, 5, steel, 0);
        c.restore();

        handle(strike ? 345 : ready ? 385 : 401, strike ? 264 : 328, ready ? -.48 : strike ? 1.03 : .12, '#ff9d49', () => {
          shape('M-8 32L-8 -122 9 -130 10 30Z', '#83604e', 7);
          shape('M-16 -119L17 -131Q33 -122 54 -139Q68 -104 44 -77Q20 -94 -17 -93Z', iron, 7);
          line('M49 -125Q55 -109 43 -89', '#eff9ea', 7);
        });
        break;
      }
      const bare = carrot === 'bruiser' || carrot === 'chief-bare';
      const armored = carrot === 'chief' || carrot === 'chief-recover';
      if (bare) {
        shape('M139 375Q247 422 362 375L348 415Q237 450 151 414Z', carrot === 'chief-bare' ? '#a34742' : '#713e49');
        for (const [x, end] of [[148, 76], [350, 431]]) {
          const y = strike ? 291 : ready ? 252 : 340;
          shape(`M${x} 279Q${end} ${y - 30} ${end} ${y}Q${end} ${y + 45} ${x} 338Z`, '#e66b28');
          oval(end, y, 41, 34, '#ff9851', 7);
          line(`M${end - 18} ${y - 8}l5 18m9 -21l5 19m9 -21l5 14`, '#ad542e', 5);
        }
        if (carrot === 'bruiser') break;
      }
      if (armored) {
        shape('M161 351Q205 374 249 363Q310 370 355 343L327 401Q249 436 183 400Z', '#667c8e');
        line('M181 375Q254 401 339 368M191 392Q256 412 321 387', iron, 7);
        for (const x of [199, 222, 277, 307]) oval(x, 401 - Math.abs(x - 253) * .16, 4, 4, gold);
      }
      shape('M158 176Q106 174 109 99Q130 130 166 124L186 145ZM338 140Q379 140 388 92Q408 162 350 178Z', '#ffe3ad');
      shape('M151 194Q158 111 248 105Q332 100 355 179L353 201Q250 179 151 208Z', '#798c9a');
      shape('M151 184Q245 155 354 179L356 199Q240 183 150 207Z', gold);
      shape('M235 109L253 104 270 177 246 177Z', iron, 4);
      for (const x of [172,213,293,337]) oval(x, x < 210 ? 191 : 183, 4, 4, '#77524c', 0);
      if (!bare && carrot !== 'chief-recover' && !(strike && carrot === 'chief')) {
        handle(362, strike ? 296 : 326, ready ? -.62 : strike ? 1.05 : .24, '#ff9d49', () => {
          shape('M-7 32L-9 -121 6 -128 9 31Z', leather);
          shape('M-17 -119L15 -131Q40 -123 54 -139Q68 -103 45 -79Q25 -97 -15 -94Z', iron);
          line('M50 -126Q57 -107 45 -91', '#eff9ea', 7);
        });
      }
      if (armored) {
        const open = carrot === 'chief-recover';
        c.save(); c.translate(open ? 148 : 347, open ? 396 : 355); c.rotate(open ? -.54 : .15);
        oval(0, 0, open ? 27 : 64, 63, '#cdad77', 9);
        oval(0, 0, open ? 21 : 57, 54, '#8b4545', 4);
        line(open ? 'M0 -43v86' : 'M-43 -21Q0 -39 46 -19M-45 25Q0 41 43 25', '#efc884', 8);
        oval(0, 0, open ? 9 : 19, 18, iron, 5);
        c.restore();
      }
      break;
    }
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
