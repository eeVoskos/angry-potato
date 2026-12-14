import { type HeroId } from '../data/heroes';
import { sweetPotatoArt } from '../meat/meatCutouts';
import { line, oval, shape, wash, type Brush } from '../meat/ink';
import { createComicHeroTexture, createPotatoTexture, drawBoot, drawFist, drawPotatoFuriousFlames, getPotatoPortraitDataUrl,
  INK, makeTexture, renderStickerSprite, type PotatoMood } from './spriteFactory';

// Both cousins use the original puppet registration: boot soles at 486,
// right shoulder clear for the common articulated arm and workshop grips.
function fryCarton(c: Brush) {
  for (const [x, y, angle, h] of [[141, 133, -.23, 120], [180, 91, -.16, 170], [218, 118, -.05, 140],
    [252, 67, .06, 184], [292, 101, .13, 154], [328, 133, .23, 120]]) {
    c.save(); c.translate(x, y); c.rotate(angle);
    shape(c, `M0 9 L9 0 L39 5 L34 ${h} L3 ${h + 4}Z`, wash(c, 0, h, '#ffe899', '#ffbf50', '#e19337'), INK, 7);
    line(c, `M9 16 L10 ${h - 17} M17 8 l13 2`, '#fff3b8', 4);
    line(c, `M30 28 l-2 31 M26 79 l-1 9`, '#ca8736', 3);
    c.restore();
  }
  shape(c, 'M115 201 Q177 233 214 217 Q256 259 317 218 L381 190 L344 423 Q251 456 160 422Z',
    wash(c, 185, 437, '#fa7056', '#c54142', '#963639'), INK, 12);
  shape(c, 'M125 213 L149 225 L186 422 L164 416Z M338 227 L368 209 L338 415 L318 421Z', '#9d363a');
  line(c, 'M137 228 l31 162 M180 410 Q245 431 302 414', '#ffa27b', 6);
  // A little paper bow tie and a crooked brass diner badge.
  shape(c, 'M203 364 l34 12 l27 -17 l3 30 l-29 -7 l-31 16Z', '#5cd4bc', INK, 6);
  oval(c, 237, 380, 8, 9, '#f8c765');
  line(c, 'M286 367 l32 -7', '#ffd77e', 8);
}

function curledChip(c: Brush) {
  shape(c, 'M121 318 C88 270 111 195 168 159 Q193 132 226 146 C265 128 307 146 342 174 Q382 201 380 242 C408 284 382 348 335 376 Q279 425 211 408 Q149 393 121 318Z',
    wash(c, 132, 410, '#ffea9d', '#f6c260', '#de9743'), INK, 12);
  // The folded lip and irregular fried ridges read as a chip even in silhouette.
  shape(c, 'M119 304 Q105 224 174 170 Q140 229 160 302 Q175 368 221 400 Q150 389 119 304Z',
    '#e29d4c', '#bb783e', 4);
  line(c, 'M138 296 Q126 235 163 197 M155 314 Q157 337 171 350 M177 194 Q196 170 212 170 M307 173 q31 11 45 38 M345 285 q9 -30 4 -46',
    '#ffecaa', 8);
  for (const [x,y] of [[160,268],[179,205],[192,330],[322,206],[349,316],[299,369]]) {
    oval(c,x,y,5,3,'#be8047',-.4); oval(c,x+4,y+6,2,1.5,'#ffe19a');
  }
  // Knotted mint bib, little star and a curl of peel.
  shape(c, 'M161 348 Q240 390 332 337 Q321 400 274 434 Q232 456 177 399Z',
    wash(c, 340, 440, '#8ee3cd', '#46acaa'), INK, 9);
  line(c, 'M180 364 Q243 393 314 353', '#ddfff0', 6);
  shape(c, 'M249 390 l5 9 l10 2 l-7 7 l1 10 l-10 -5 l-9 4 l2 -10 l-7 -7 l11 -1Z','#ffda75',INK,3);
  shape(c, 'M221 151 C198 114 207 84 237 86 Q265 86 255 110 Q246 123 236 113 Q251 105 236 100 Q217 100 236 142Z',
    '#e9ab52', INK, 6);
}

function cousinFace(c: Brush, hero: 'fries' | 'crisp', mood: PotatoMood) {
  const baby = hero === 'crisp', y = baby ? 257 : 278;
  const fierce = mood === 'furious' || mood === 'angry';
  for (const [x, side] of [[211, -1], [295, 1]]) {
    if (mood === 'dazed' || mood === 'hurt') {
      line(c, `M${x-11} ${y-4} l19 12 m-2 -16 l-15 20`, INK, 7);
    } else {
      oval(c, x, y, baby ? 23 : 21, baby ? 30 : 23, INK);
      oval(c, x, y, baby ? 18 : 16, baby ? 24 : 18, '#fff8d9');
      oval(c, x+5, y+2, baby ? 13 : 8, baby ? 19 : 12, '#432a25');
      oval(c, x+8, y-5, 4, 5, '#fffefa');
    }
    const tilt = fierce ? -side * 17 : side * 6;
    line(c, `M${x-21} ${y-24-tilt/2} q18 -7 39 ${tilt}`, INK, baby ? 6 : 10);
  }
  if (baby) {
    oval(c, 174, 288, 14, 7, '#e88d62', -.2); oval(c, 328, 285, 14, 7, '#e88d62', .2);
    if (fierce || mood === 'hurt') oval(c,254,321,17,17,INK);
    else line(c,'M227 311 Q250 342 279 306',INK,7);
    shape(c,'M248 318 l13 -1 q0 14 -9 12Z','#fff4d9',INK,3);
  } else {
    shape(c,'M248 307 Q235 291 216 307 Q196 323 181 305 Q186 341 217 334 Q241 334 251 318 Q272 340 297 323 Q310 314 313 302 Q287 320 268 303 Q255 296 248 307Z', '#55332c',INK,5);
    line(c, fierce ? 'M234 349 q17 -16 37 -11' : 'M229 343 q18 16 43 -5', INK, 6);
  }
}

const textures = new Map<string, ReturnType<typeof makeTexture>>();
const portraits = new Map<string, string>();
export function familyTexture(hero: HeroId, mood: PotatoMood, frame?: number) {
  const comic = createComicHeroTexture(hero, mood, frame);
  if (comic) return comic;
  if (hero === 'angry') return createPotatoTexture(mood);
  const key = `${hero}:${mood}`;
  let texture = textures.get(key);
  if (!texture) {
    const body = hero === 'sweet' ? sweetPotatoArt(
      mood === 'dazed' ? 'down' : mood === 'angry' ? 'attack' : mood === 'grumpy' || mood === 'happy' ? 'idle' : mood
    ) : renderStickerSprite(512, 9, c => {
      if (mood === 'furious') drawPotatoFuriousFlames(c);
      const leather = hero === 'fries' ? '#694033' : '#528d89';
      drawBoot(c, 201, 486, {color: leather, soleColor:'#402e30', height:55});
      drawBoot(c, 303, 486, {color: leather, soleColor:'#402e30', height:55});
      drawFist(c, 109, mood === 'happy' ? 287 : 329, 27, '#edb575', '#bd7951');
      if (hero === 'fries') fryCarton(c); else curledChip(c);
      cousinFace(c, hero, mood);
    });
    texture = makeTexture(body);
    textures.set(key, texture);
  }
  return texture;
}

export function familyPortrait(hero: HeroId, mood: PotatoMood = 'grumpy'): string {
  if (hero === 'angry') return getPotatoPortraitDataUrl(mood);
  const key = `${hero}:${mood}`;
  if (!portraits.has(key)) portraits.set(key, familyTexture(hero, mood).image.toDataURL());
  return portraits.get(key)!;
}
