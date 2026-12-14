import { line, oval, shape, wash, type Brush } from '../meat/ink';
import { comicMama, comicMeat, comicTexture } from './comicArt';
import {
  drawBoot, drawCelBody, drawFist, drawPotatoFace, drawPotatoSkin,
  INK, makeTexture, renderStickerSprite, tracePotatoBody,
} from './spriteFactory';

export type MamaPose = 'welcome' | 'startled' | 'scream' | 'release';
export type SteakPose = 'strut' | 'backstep' | 'growl' | 'carry';

// The same registration as Potato: 512 drawing units, feet at y=486.
// Oversample the plates because the camera comes within a hand's breadth.
function castPlate(paint: (c: Brush) => void) {
  return makeTexture(renderStickerSprite(768, 9, c => {
    c.scale(1.5, 1.5);
    paint(c);
  }));
}

const mama = new Map<MamaPose, ReturnType<typeof castPlate>>();
const steak = new Map<SteakPose, ReturnType<typeof castPlate>>();
const SKIN = '#dc9f62', SKIN_SHADOW = '#ae7141', PINK = '#e7769a';

function coiffure(c: Brush) {
  // A coiled rose bun, a pin with two amber beads, and three finger waves.
  shape(c, 'M152 139 C126 133 101 107 113 74 C119 47 143 42 155 43 C169 23 200 25 213 39 C239 36 260 54 255 76 C266 101 249 124 227 133 L208 150Z',
    wash(c, 30, 147, '#ffbfd0', PINK, '#a84770'), INK, 9);
  line(c, 'M139 107 C119 79 137 52 158 56 M164 107 C142 91 146 66 167 58 C194 45 219 61 219 81 Q218 102 194 101 Q179 99 180 86 Q183 74 196 78',
    '#954564', 6);
  line(c, 'M131 68 Q140 48 155 52 M165 45 Q180 35 193 42 M225 61 Q241 69 236 82', '#ffe1d8', 6);
  line(c, 'M147 119 L235 70 M153 125 L247 95', INK, 8);
  line(c, 'M147 119 L235 70 M153 125 L247 95', '#efbb64', 4);
  for (const [x, y] of [[236, 69], [248, 94]]) {
    oval(c, x, y, 10, 10, INK); oval(c, x, y, 7, 7, '#ffc64f'); oval(c, x + 2, y - 2, 3, 3, '#fff3b3');
  }
  shape(c, 'M117 245 C108 219 117 174 143 145 C166 117 201 108 228 111 C252 99 276 105 287 118 C316 116 351 138 362 170 C342 190 303 183 286 161 Q271 187 244 182 Q228 201 199 195 C181 224 155 214 145 211 Q143 242 127 255Z',
    wash(c, 111, 248, '#ffc1d0', '#e7779a', '#ad4970'), INK, 9);
  line(c, 'M133 218 Q135 174 172 153 M152 191 Q168 156 196 150 M203 178 Q225 169 232 147 M248 164 Q267 155 270 137 M294 145 Q314 169 338 166', '#ad5075', 6);
  line(c, 'M160 154 Q178 131 202 129 M220 125 Q242 114 254 120 M299 131 Q314 130 329 141', '#ffe2da', 7);
}

function apron(c: Brush) {
  line(c, 'M189 306 Q190 338 212 349 M325 314 L314 344', INK, 13);
  line(c, 'M189 306 Q190 338 212 349 M325 314 L314 344', '#52a49a', 7);
  shape(c, 'M148 364 Q120 339 99 344 L110 363 L89 376 Q119 386 148 374Z', '#68b2a3', INK, 6);
  const bib = 'M194 326 Q242 348 325 326 L337 355 Q355 376 371 401 L382 425 Q373 438 359 435 Q348 450 332 445 Q317 459 299 450 Q280 461 262 454 Q239 462 222 451 Q204 456 189 445 Q168 448 154 433 L140 428 Q149 400 165 376 Q180 353 194 326Z';
  shape(c, bib, wash(c, 325, 453, '#fff9dc', '#f9e6bb', '#dda989'), INK, 8);
  c.save(); c.clip(new Path2D(bib));
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 10; col++) {
      oval(c, 134 + 28 * col + 13 * (row % 2), 330 + 26 * row, 4.8, 4.2, '#c95b73', -.28);
    }
  }
  shape(c, 'M149 376 Q259 395 351 361 L350 372 Q250 405 149 386Z', '#59a69d');
  line(c, 'M159 428 q16 10 30 6 q12 10 31 8 q18 9 39 3 q18 7 36 -2 q16 7 32 -4 q16 4 29 -8', '#d09879', 3);
  c.restore();
  shape(c, 'M236 388 Q263 394 294 384 L293 405 Q289 420 268 424 Q247 423 241 408Z', '#70b6a7', '#514a37', 4);
  line(c, 'M243 395 Q268 399 289 391', '#eaf2ca', 2.5);
  oval(c, 269, 407, 4, 4, '#fff5cc');
}

function mamaEyes(c: Brush, pose: MamaPose) {
  if (pose === 'welcome') {
    c.save(); c.translate(51, 62); c.scale(.76, .67);
    drawPotatoFace(c, 'happy'); c.restore();
  } else {
    // Her eyes go to the approaching Steak, then down and LEFT to the hero.
    const left = pose === 'release', cry = pose === 'scream';
    for (const [x, y] of [[224, 238], [305, 234]]) {
      oval(c, x, y, 25, cry ? 32 : 26, INK, -.08);
      oval(c, x, y, 20, cry ? 27 : 21, '#fffaf0', -.08);
      const px = x + (left ? -10 : 8), py = y + (left ? 8 : cry ? 0 : -2);
      oval(c, px, py, cry ? 6 : 9, cry ? 10 : 12, '#482e29');
      oval(c, px + 2, py - 4, 3, 3, '#fffbed');
    }
    line(c, left ? 'M198 207 Q215 201 231 214 M287 209 Q303 190 319 198' :
      'M201 202 Q208 183 225 192 M284 195 Q300 177 319 191', INK, 7);
    if (cry) {
      shape(c, 'M231 294 Q228 275 254 270 Q282 264 295 283 Q310 313 288 328 Q271 339 248 327 Q231 318 231 294Z', '#5c1728', INK, 7);
      shape(c, 'M244 280 Q263 267 282 277 L279 286 Q257 282 247 290Z', '#fff5d8');
      shape(c, 'M246 315 Q261 296 281 307 Q290 311 291 317 Q272 335 246 315Z', '#f27a91');
    } else if (left) {
      line(c, 'M247 296 Q258 303 270 294 Q278 288 285 291', INK, 7);
    } else {
      oval(c, 278, 294, 13, 17, INK, .15); oval(c, 278, 300, 7, 7, '#e97d87', .15);
    }
    oval(c, 193, 265, 16, 8, '#d98970', .18);
    oval(c, 336, 258, 14, 7, '#d98970', -.18);
  }
  // Tilted teal spectacles hang from a beaded chain.
  const lenses = 'M184 223 Q209 220 245 229 Q255 234 249 250 Q242 266 222 266 Q198 268 192 247Z M267 229 Q298 211 339 212 L334 237 Q330 257 310 258 Q282 264 275 247Z';
  shape(c, lenses, 'rgba(163,235,224,.13)', INK, 7);
  line(c, lenses, '#397a77', 3.8);
  line(c, 'M250 237 Q258 228 272 235 M188 229 L148 211', INK, 6);
  line(c, 'M157 221 C152 241 164 267 178 274', '#86683f', 2.6);
  for (const [x, y] of [[157, 226], [158, 241], [165, 257], [175, 270]]) oval(c, x, y, 4, 4, '#f8db9b');
  oval(c, 147, 241, 9, 11, INK); oval(c, 147, 240, 6.5, 8, '#f6cb63'); oval(c, 149, 237, 2.8, 3, '#fff2b1');
}

export function createMamaPotatoTexture(pose: MamaPose = 'welcome') {
  const comic = comicMama(pose !== 'welcome');
  if (comic) return comicTexture(comic);
  const cached = mama.get(pose);
  if (cached) return cached;
  const plate = castPlate(c => {
    drawBoot(c, 205, 484, { color: '#735044', soleColor: '#49322a', height: 46 });
    drawBoot(c, 309, 484, { color: '#855543', soleColor: '#49322a', height: 45 });
    drawFist(c, 390, pose === 'scream' ? 241 : 322, 26, SKIN, SKIN_SHADOW, { angle: -.65, lineWidth: 8 });
    drawCelBody(c, tracePotatoBody, {
      baseColor: SKIN, shadowColor: SKIN_SHADOW, shadowOffsetX: 29, shadowOffsetY: -22,
      highlight: { x: 346, y: 203, rx: 25, ry: 14 }, drawDetails: drawPotatoSkin, lineWidth: 12,
    });
    coiffure(c); mamaEyes(c, pose); apron(c);
    shape(c, 'M149 322 Q142 305 132 308 Q117 317 92 300 L75 321 Q98 351 132 349 Q152 346 149 322Z',
      SKIN_SHADOW, INK, 7);
    if (pose === 'release') {
      // Thumb rolls back; fingers fan and point after the departing cloth.
      shape(c, 'M110 319 Q105 332 91 334 Q77 335 62 329 L43 320 Q36 314 42 309 L61 313 L36 298 Q28 291 35 286 Q40 282 50 289 L70 299 L49 277 Q43 269 49 265 Q56 261 65 272 L84 290 Q78 271 87 270 Q92 269 97 284Z',
        SKIN, INK, 6);
      line(c, 'M72 315 Q83 317 91 309 M86 288 l4 10', '#a3633a', 3);
    } else {
      drawFist(c, 89, 302, 27, SKIN, SKIN_SHADOW, { angle: -.72, lineWidth: 7 });
      line(c, 'M70 315 Q77 319 84 316', '#915534', 3.5);
    }
  });
  mama.set(pose, plate);
  return plate;
}

function steakCut(c: Brush) {
  const trace = (p: Brush) => {
    p.beginPath(); p.moveTo(91, 237);
    p.bezierCurveTo(86, 171, 147, 109, 232, 84);
    p.bezierCurveTo(307, 57, 372, 75, 404, 124);
    p.bezierCurveTo(426, 161, 419, 206, 437, 242);
    p.bezierCurveTo(474, 305, 432, 396, 356, 409);
    p.bezierCurveTo(302, 417, 286, 380, 232, 387);
    p.bezierCurveTo(153, 402, 102, 363, 99, 306);
    p.quadraticCurveTo(99, 268, 91, 237); p.closePath();
  };
  drawCelBody(c, trace, {
    baseColor: wash(c, 69, 410, '#ffe4b4', '#e8b589', '#d09971'), shadowColor: '#8b493c',
    shadowOffsetX: 14, shadowOffsetY: -24, lineWidth: 12,
    highlight: { x: 336, y: 91, rx: 22, ry: 5, rot: .15, color: '#fff5c6' },
  });
  const lean = 'M112 236 C106 183 150 135 227 105 C291 79 353 85 384 128 C411 166 398 211 416 250 C448 304 411 365 361 374 C310 384 290 348 231 360 C167 375 123 347 121 300Z';
  shape(c, lean, wash(c, 99, 377, '#d87559', '#b94e45', '#a34340'), '#6e3a31', 6);
  c.save(); c.clip(new Path2D(lean));
  // The filet and strip are separate muscles divided by the T. Each has
  // its own marbling direction; the outside edge is dark and caramelized.
  shape(c, 'M106 139 Q173 158 220 146 Q269 129 319 90 L315 107 Q256 150 216 157 Q165 168 111 154Z M332 108 Q313 147 283 164 Q268 172 267 187 Q293 162 311 159 Q331 151 352 114Z',
    '#ec997a');
  shape(c, 'M335 196 Q353 180 363 156 Q371 137 385 136 Q368 159 366 175 Q367 183 384 184 Q367 185 355 191 L330 213Z M378 240 Q396 231 415 228 L419 237 Q400 234 386 245 Q377 254 366 257Z',
    '#ec997a');
  line(c, 'M137 190 Q148 168 157 165 M142 195 l13 -16 M371 326 q18 -13 27 -37 M377 337 q27 -18 34 -40 M369 346 q13 -5 17 -11',
    '#843f36', 5);
  line(c, 'M150 186 l10 -13 M373 335 q16 -11 22 -23', '#dd8768', 2.5);
  shape(c, 'M118 280 Q135 336 187 342 Q234 341 252 334 Q285 328 311 343 Q362 369 408 324 Q394 370 355 380 Q321 390 275 366 Q244 355 204 371 Q138 373 116 320Z', '#813b35');
  c.restore();
  // A proud raised T-bone with a rounded top bar, tapered stem and marrow.
  shape(c, 'M154 143 Q143 134 153 126 Q161 119 173 126 Q202 134 232 128 Q261 119 281 105 Q293 96 301 105 Q312 115 301 125 Q278 141 253 147 Q241 150 242 166 L243 186 Q243 200 233 201 Q224 202 221 189 L218 158 Q217 149 205 149 Q176 154 154 143Z',
    '#ffe3ad', '#794e3c', 5);
  line(c, 'M158 132 Q187 145 219 138 M254 133 Q277 124 294 111 M230 154 l3 33', '#fff6d5', 5);
  line(c, 'M141 358 q15 12 29 14 M183 376 l7 1 M368 388 q24 -9 34 -24', '#fff0c3', 5);
}

function steakFace(c: Brush, pose: SteakPose) {
  const roaring = pose === 'growl';
  for (const [x, y, rx] of [[166, 239, 26], [251, 228, 32]]) {
    oval(c, x, y, rx + 4, 28, INK, -.2);
    oval(c, x, y, rx - 2, 23, '#fff2c7', -.2);
    oval(c, x - 10, y + 2, roaring ? 6 : 10, 14, '#3c2420');
    oval(c, x - 7, y - 4, 3.5, 4, '#fff8e1');
  }
  shape(c, 'M121 199 Q142 200 188 220 L193 235 Q164 226 131 216Z M210 222 Q250 185 291 175 Q305 179 296 191 L289 203 Q256 203 215 233Z', '#5d332b', INK, 7);
  line(c, 'M133 205 l25 9 M232 211 Q259 192 283 188', '#b8795c', 4);
  shape(c, 'M200 239 Q194 258 185 262 Q186 273 207 267', '#d06d53', '#71392f', 4);
  const jaw = roaring ? 'M144 289 Q184 263 231 272 Q257 277 280 259 Q293 292 274 326 Q252 351 211 347 Q167 343 144 289Z'
    : 'M148 293 Q184 303 216 290 Q255 279 274 255 Q287 265 281 285 Q260 329 208 332 Q168 331 148 293Z';
  shape(c, jaw, '#4c2127', INK, 8);
  c.save(); c.clip(new Path2D(jaw));
  shape(c, roaring ? 'M135 269 L288 249 L281 281 Q274 281 268 292 L257 287 Q210 305 161 292Z'
    : 'M137 285 L281 243 L284 267 Q248 305 205 311 Q176 316 154 306Z', '#fff1ca', '#62372b', 3);
  shape(c, roaring ? 'M239 268 l18 -4 l-1 24 l-15 5Z' : 'M238 279 l20 -10 l-2 21 l-17 9Z', '#f8bd42', '#80522e', 3.5);
  if (roaring) shape(c, 'M188 343 Q205 310 233 322 Q255 307 275 325 L264 350Z', '#df7a7c');
  c.restore();
  line(c, 'M289 259 q9 7 9 15 M182 341 q16 8 28 6', '#79392f', 5);
}

export function createGiantSteakTexture(pose: SteakPose = 'strut') {
  const cached = steak.get(pose);
  if (cached) return cached;
  const comic = comicMeat('steak', undefined, pose === 'growl' ? 'windup' : 'standing');
  if (comic) {
    // The cinematic faces left while the combat drawing is registered right.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = comic.width;
    const context = canvas.getContext('2d')!;
    context.translate(canvas.width, 0);
    context.scale(-1, 1);
    context.drawImage(comic, 0, 0);
    const texture = makeTexture(canvas);
    steak.set(pose, texture);
    return texture;
  }
  const plate = castPlate(c => {
    const forward = pose === 'strut', back = pose === 'backstep';
    const nearLeg = forward ? 'M190 359 L235 364 L208 445 L159 458 L153 432Z'
      : back ? 'M180 355 L229 361 Q233 380 225 402 L197 427 L152 417 L178 390Z' : 'M180 354 L233 361 L219 446 L164 452Z';
    shape(c, nearLeg, '#6e3d32', INK, 10);
    shape(c, forward ? 'M321 372 L366 360 L390 422 L356 445 L320 417Z' : 'M319 361 L370 358 L388 456 L334 450Z', '#7f4535', INK, 10);
    for (const [x, y] of [[back ? 162 : 185, back ? 448 : 485], [365, forward ? 454 : 482]]) {
      drawBoot(c, x, y, { width: 91, height: 67, scaleX: -1, color: '#533535', soleColor: '#32282c', lineWidth: 10 });
      line(c, `M${x - 25} ${y - 46} l49 12`, '#251e20', 15);
      line(c, `M${x - 25} ${y - 46} l49 12`, '#b67e49', 8);
      oval(c, x + 6, y - 38, 8, 8, '#efbd68'); oval(c, x + 6, y - 38, 3.5, 3.5, '#704937');
    }
    // His off hand rests on his hip when carrying; the working arm is an
    // independent registered plate so its palm can support the moving carton.
    shape(c, 'M392 203 Q425 195 446 223 Q474 247 460 287 L435 321 L398 296 Q427 263 417 253 L385 243Z',
      wash(c, 204, 321, '#cf6c54', '#914438'), INK, 10);
    steakCut(c); steakFace(c, pose);
    shape(c, 'M436 268 l27 13 l-13 27 l-35 -13Z', '#534046', INK, 6);
    oval(c, 442, 287, 5, 5, '#d99c53');
    drawFist(c, 419, 312, 25, '#cb6950', '#9c463b', { mirrorThumb: true, angle: -.7, lineWidth: 8 });
  });
  steak.set(pose, plate);
  return plate;
}

let liftingArm: ReturnType<typeof castPlate> | undefined;
/** Working arm, shoulder at (225,76), upturned palm at (44,72). */
export function createSteakLiftingArmTexture() {
  liftingArm ??= makeTexture(renderStickerSprite(384, 6, c => {
    c.scale(1.5, 1.5);
    shape(c, 'M235 58 Q240 70 225 90 Q195 127 152 120 Q110 119 66 89 L63 64 Q104 68 136 77 Q153 60 169 54 Q202 42 235 58Z',
      wash(c, 47, 121, '#dd815f', '#c4674d', '#944136'), INK, 8);
    line(c, 'M139 80 Q158 80 166 87 M180 59 Q194 54 207 56', '#eea076', 5);
    shape(c, 'M81 65 L102 69 L90 106 L69 96Z', '#594047', INK, 6);
    oval(c, 87, 80, 5, 5, '#f1c06c');
    shape(c, 'M77 67 Q67 60 61 45 Q56 36 51 41 Q46 46 52 63 Q35 60 25 52 Q16 43 12 50 Q7 57 21 72 Q16 76 24 83 Q33 94 48 95 Q60 103 76 93Z',
      '#d67654', INK, 6);
    line(c, 'M24 72 q10 11 20 11 M26 60 q10 10 22 12', '#9e4a38', 3);
  }));
  return liftingArm;
}
