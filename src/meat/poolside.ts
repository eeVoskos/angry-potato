import type * as THREE from 'three';
import { t } from '../i18n/index';
import { plane, texture } from './chapterScene';
import { VIEW_WIDTH } from './contracts';
import { box, canvasArt, line, noise, oval, shape, wash, type Brush } from './ink';
import { PaintedLane } from './paintedLane';
import { gingham, napkin } from './picnicCloth';

const PAN = 3072;
const ENAMEL = '#4d7178';
const WOOD = '#825c48';
const WATER = '#81d9d6';
const GRILLS = [1375, 1640];

function sky(c: Brush) {
  const random = noise(121);
  c.fillStyle = wash(c, 0, 236, '#84c6d6', '#bde3dc', '#fff0c1');
  c.fillRect(0, 0, 1440, 292);
  oval(c, 618, 93, 41, 41, '#fff6ce');
  for (const [x, y, s] of [[55, 86, 1.1], [289, 54, .64], [761, 108, .84], [978, 70, 1.18], [1279, 113, .74]]) {
    c.save(); c.translate(x, y); c.scale(s, s);
    shape(c, 'M0 9 Q6 -2 26 0 Q27 -15 43 -12 Q52 -32 71 -19 Q79 -16 82 -8 Q103 -13 108 0 Q122 -2 139 9 Q81 16 0 9Z', '#fff6dc');
    line(c, 'M13 13 Q73 17 118 13 M114 19 l34 -1', '#f7edcd', 3);
    c.restore();
  }
  shape(c, 'M0 201 Q88 188 153 150 T313 159 Q402 193 473 161 T645 150 Q730 195 848 162 T1054 157 Q1134 177 1213 140 T1384 178 L1440 201 V292 H0Z',
    '#97b8a6');
  shape(c, 'M0 212 Q117 167 224 185 T421 181 Q539 159 637 197 T848 184 T1067 177 Q1167 202 1283 173 Q1356 161 1440 212 V292 H0Z', '#83aa96');
  for (let x = 0; x < 1440; x += 15) {
    const top = 192 + 8 * Math.sin(x / 53);
    oval(c, x, top, 12 + random() * 10, 6 + random() * 11, '#79a295');
  }
  for (let i = 0; i < 1800; i++) box(c, random() * 1440, random() * 292, 1 + random() * 2, .8, '#567f850c');
}

function palm(c: Brush, x: number, y: number, size: number, facing: number) {
  c.save(); c.translate(x, y); c.scale(size * facing, size);
  shape(c, 'M-7 0 Q8 -66 -11 -124 L-5 -128 Q21 -80 5 0Z', '#ad8b60', '#847753', 1.8);
  for (let i = 1; i < 7; i++) {
    const y = -i * 16, x = 3 * Math.sin(i * .62);
    line(c, `M${x - 4} ${y - 2} q4 3 9 0`, '#897858', 1.5);
  }
  c.translate(-9, -122);
  shape(c, 'M0 0 Q-40 -9 -60 32 Q-58 2 -29 -7 Q-52 -8 -69 2 Q-50 -20 -24 -17 Q-42 -29 -61 -25 Q-27 -43 -2 -10 Q-14 -38 -33 -48 Q-9 -49 4 -18 Q16 -44 46 -44 Q28 -34 16 -14 Q43 -27 64 -15 Q41 -14 27 -5 Q62 -6 70 25 Q50 7 24 3 Q45 18 44 47 Q28 19 0 0Z', '#528879', '#527b6c', 1.4);
  line(c, 'M-48 13 Q-28 -9 -4 -3 M8 -4 Q30 -17 47 -17 M7 0 Q27 7 38 24', '#8eb895', 2);
  c.restore();
}

function waterslide(c: Brush) {
  c.save(); c.translate(214, 0);
  for (const x of [-61, -5, 36, 178]) {
    line(c, `M${x} ${x < 1 ? 78 : 168} V224`, '#6d8884', 8);
    line(c, `M${x - 2} ${x < 1 ? 78 : 168} V224`, '#d5d8b0', 3);
  }
  line(c, 'M-63 198 L-6 137 M-60 136 L-8 195', '#a5aa90', 5);
  line(c, 'M-108 215 L-62 91 M-94 215 L-48 91', ENAMEL, 4);
  for (let i = 0; i < 10; i++) line(c, `M${-104 + i * 4.4} ${205 - i * 12} l14 0`, '#a4b9a2', 2.7);
  shape(c, 'M-77 74 L6 73 L9 85 L-75 88Z', '#789795', ENAMEL);
  line(c, 'M-74 73 V52 M-9 72 V51', ENAMEL, 3);
  shape(c, 'M-88 53 Q-61 31 -39 28 Q-16 33 8 49 L9 54 Q-36 50 -88 56Z', '#de856a', '#94776a', 2.3);
  shape(c, 'M-64 52 L-39 29 L-43 52Z M-20 51 L-39 29 L-6 50Z', '#ffe3a1');
  // Two exposed lips give the bend a trough and a visible open mouth.
  const bend = 'M-37 77 C-7 73 -8 101 27 110 C65 120 134 96 157 121 C190 152 120 166 79 157 C35 149 38 172 67 183 C106 197 207 173 225 211';
  line(c, bend, '#4c7587', 24);
  line(c, bend, '#468fb0', 19);
  c.save(); c.translate(0, -4);
  line(c, bend, '#79c5d4', 11);
  line(c, bend, '#c3e5dc', 3);
  c.restore();
  for (const seam of ['M12 100 l-6 13', 'M87 109 l2 15', 'M159 131 l15 3', 'M84 149 l-3 15', 'M151 182 l1 15']) line(c, seam, '#6293a6', 2.5);
  oval(c, 227, 212, 12, 8, '#447e95', -.38);
  shape(c, 'M220 213 Q231 205 238 216 Q246 229 258 229 Q263 228 264 224 Q275 225 267 233 Q280 230 284 234 Q256 247 220 235 Q239 234 233 229Z', '#e1f6e6', '#8bc7c6', 1.5);
  c.restore();
}

function splashPad(c: Brush, x: number) {
  c.save(); c.translate(x, 248);
  oval(c, 0, 1, 118, 10, '#b3e6d8');
  oval(c, -1, 1, 95, 6, '#79c9c9');
  shape(c, 'M-6 -82 Q-1 -70 -6 0 Q0 5 8 0 Q6 -65 10 -83Z', '#efa660', '#9e8560', 2.5);
  // The mushroom fountain sheds water in uneven curtains, leaving air beneath the cap.
  for (let i = 0; i < 17; i++) {
    const x = (i - 8) * 5.5, end = x * 1.83;
    const y = -75 - Math.cos(i) * 3;
    line(c, `M${x} ${y} Q${end} -61 ${end + 3} ${-9 - (i % 4) * 4}`, i % 3 ? '#b8e6dbba' : '#fff5dce0', i % 3 ? 2.5 : 4);
    oval(c, end + 3, -3 - (i % 5), 2.4, 1.3, '#e5f7dc');
  }
  shape(c, 'M-53 -75 Q-48 -109 -13 -120 Q5 -131 26 -117 Q48 -104 53 -78 Q26 -69 -4 -72 Q-32 -69 -53 -75Z',
    wash(c, -125, -72, '#ffaa75', '#df7862', '#ce6a54'), '#aa745f', 2.8);
  oval(c, -21, -102, 8, 4, '#ffedb5', -.43);
  oval(c, 8, -111, 11, 5, '#ffe9af', .2);
  oval(c, 32, -92, 7, 4, '#ffe8ac', .55);
  line(c, 'M-49 -77 Q-6 -69 48 -79', '#fff1bd', 3);
  napkin(c, 4, -49, -.24);
  c.restore();
}

function picnic(c: Brush, x: number) {
  c.save(); c.translate(x, 268);
  line(c, 'M-23 -7 L-45 -154', WOOD, 5);
  shape(c, 'M-128 -119 Q-107 -145 -46 -159 Q7 -149 39 -138 L39 -132 Q27 -128 15 -133 Q0 -121 -19 -125 Q-34 -114 -53 -119 Q-74 -105 -90 -115 Q-109 -106 -128 -114Z',
    '#e88269', WOOD, 2.5);
  shape(c, 'M-90 -115 Q-74 -141 -46 -157 Q-64 -133 -54 -119 Q-72 -108 -90 -115Z M-19 -125 Q-18 -144 -45 -157 Q-6 -149 15 -133 Q1 -123 -19 -125Z', '#ffe7b8');
  for (const leg of ['M-55 -52 l-19 53', 'M30 -55 l22 55', 'M-56 -52 l24 47', 'M39 -53 l-19 53']) line(c, leg, WOOD, 7);
  shape(c, 'M-84 -56 L57 -62 L79 -49 L-76 -43Z', '#bf9671', WOOD, 2);
  gingham(c, 'M-79 -56 L42 -61 L67 -50 L58 -34 Q43 -28 30 -36 Q12 -31 -6 -33 L-62 -29 L-73 -44 L-87 -42Z', -88, -62, 156, 35);
  shape(c, 'M-20 -63 Q-20 -86 -5 -86 Q14 -88 14 -64 L10 -63 Q9 -81 -4 -81 Q-14 -80 -15 -63Z', '#d0a365', WOOD, 2);
  shape(c, 'M-28 -67 L22 -70 L18 -52 L-23 -50Z', '#d8aa6c', WOOD, 2.4);
  line(c, 'M-27 -65 L21 -68 M-23 -58 L17 -61 M-13 -64 l3 11 M3 -66 l2 11', '#a5754f', 2.3);
  shape(c, 'M-82 -23 L-32 -25 L-25 -19 L-81 -16Z M23 -25 L77 -27 L85 -22 L26 -19Z', '#b98965', WOOD, 2);
  c.restore();
}

function kettle(c: Brush, x: number, size: number, red: boolean) {
  c.save(); c.translate(x, 271); c.scale(size, size);
  const base = red ? '#bb6256' : '#63767a', dark = red ? '#804b49' : '#445a62';
  for (const leg of ['M-16 -50 l-14 48', 'M12 -49 l18 49', 'M0 -42 l-3 32']) {
    line(c, leg, ENAMEL, 5.5); line(c, leg, '#c6d1bb', 2.4);
  }
  oval(c, -29, -1, 5, 5, dark); oval(c, 30, -1, 5, 5, dark);
  shape(c, 'M-37 -71 Q-32 -43 -11 -40 Q20 -33 34 -69Z', wash(c, -73, -41, base, dark), dark, 2.8);
  line(c, 'M-28 -61 q7 14 17 14', '#f6d0a2', 2.4);
  oval(c, -1, -69, 36, 8, '#d4d8bb'); oval(c, -1, -69, 32, 5, '#96584a');
  line(c, 'M-24 -70 l31 -2 M-14 -66 l33 -3 M2 -65 l26 -3', '#596a68', 1.7);
  // The enamel lid is hung open by its handle; embers and corn show through the grate.
  shape(c, 'M-54 -75 Q-65 -94 -51 -112 Q-40 -123 -25 -122 Q-18 -112 -25 -93Z', base, dark, 2.8);
  line(c, 'M-54 -75 Q-52 -99 -25 -122 M-53 -111 q-9 -8 -3 -12 q3 -3 9 1', dark, 4);
  oval(c, -7, -71, 11, 3.5, '#f7c861', -.14);
  line(c, 'M-11 -73 l2 4 M-6 -74 l2 4', '#ba8954', 1.4);
  shape(c, 'M5 -70 Q3 -77 8 -83 Q9 -78 12 -78 Q17 -86 16 -90 Q27 -79 17 -70Z', '#ed9b56');
  c.restore();
}

function gate(c: Brush, x: number) {
  c.save(); c.translate(x, 0);
  // Through the opening: warm brick, striped awning and cobbles from the alley.
  shape(c, 'M-83 271 V148 Q-73 108 -8 101 Q70 100 87 138 V272Z', '#b58770', WOOD, 3);
  shape(c, 'M-70 268 V151 Q-59 118 -3 115 Q54 113 74 145 V269Z', '#806d66');
  for (let i = 0; i < 7; i++) {
    const x = -56 + i * 14;
    shape(c, `M${x} 158 l14 -1 l4 16 q-7 4 -14 0Z`, i % 2 ? '#dec5a3' : '#b97d6e');
  }
  shape(c, 'M-65 269 L14 202 L65 202 L78 269Z', '#c8aa87');
  line(c, 'M-35 257 l103 -6 M-19 243 l85 -6 M-4 231 l69 -4 M8 218 l56 -2', '#ab927a', 2);
  // Swing the slatted service gate out of the passage, above the back coping.
  shape(c, 'M-94 137 L-50 150 L-48 261 L-93 274Z', '#728e88', '#5d726b', 3);
  line(c, 'M-86 143 v120 M-76 147 v115 M-64 150 v110 M-88 247 l34 -76', '#b8bfa1', 3);
  for (const post of [-100, 91]) {
    shape(c, `M${post} 274 V121 l13 -3 v155Z`, '#cf9776', WOOD, 2.8);
    for (let y = 132; y < 271; y += 15) line(c, `M${post + 1} ${y} l11 -1`, '#a77763', 2);
  }
  shape(c, 'M-120 125 L-122 96 L53 86 L78 98 L57 115Z', '#658b81', '#526d63', 2.5);
  c.save(); c.translate(-23, 109); c.rotate(-.055);
  c.font = 'bold 15px Georgia, serif'; c.textAlign = 'center'; c.fillStyle = '#fff0c9'; c.fillText(t('SAUSAGE ALLEY'), 0, 0, 135);
  c.restore();
  napkin(c, -69, 194, -.18);
  c.restore();
}

function panorama(c: Brush) {
  const random = noise(782);
  for (const [x, s, facing] of [[66, .85, -1], [542, 1.03, 1], [967, .77, -1], [1478, .92, 1], [2023, 1.1, -1], [2760, .83, 1]]) palm(c, x, 220, s, facing);
  box(c, 0, 216, PAN, 60, WATER);
  for (let i = 0; i < 270; i++) {
    const x = random() * PAN, y = 218 + random() * 55, w = 6 + random() ** 2 * 28;
    line(c, `M${x} ${y} q${w * .35} 2 ${w} -1`, i % 3 ? '#b5ece1' : '#6bbfc2', 1.5);
  }
  waterslide(c);
  picnic(c, 650);
  splashPad(c, 1000);
  for (const [x, y] of [[474, 250], [1202, 239], [1866, 255]]) {
    oval(c, x, y + 3, 29, 5, '#6db6b6');
    oval(c, x, y, 25, 8, '#d87867'); oval(c, x, y - 2, 25, 6, '#ed9376');
    oval(c, x, y - 2, 13, 3.2, WATER);
    line(c, `M${x - 20} ${y - 4} l5 3 M${x + 12} ${y + 2} l5 2`, '#fff1c7', 4);
  }
  for (let x = 0; x < PAN; x += 48) {
    box(c, x, 268, 48, 12, (x / 48) % 4 === 0 ? '#d99a87' : '#d7dabc');
    box(c, x, 268, 47, 3, '#f5e8c9'); box(c, x + 47, 270, 1, 8, '#9daea0');
  }
  kettle(c, GRILLS[0], .89, false); kettle(c, GRILLS[1], 1.06, true);
  picnic(c, 1486);
  gate(c, 2335);
  for (const [x, y, a] of [[785, 258, -.3], [1260, 256, .51], [1824, 258, -.4], [2090, 255, .42], [2252, 257, -.54]]) napkin(c, x, y, a);
  c.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 3200; i++) oval(c, random() * PAN, random() * 280, .8 + random(), .6, '#fff2cb45');
  c.globalCompositeOperation = 'source-over';
}

function deck(c: Brush) {
  const random = noise(970);
  box(c, 0, 0, 960, 261, '#d2c4a0');
  // Perspective spacing is baked along depth; world X always scrolls 1:1 under both fighters.
  const rows = [3, 17, 36, 62, 94, 130, 173, 220];
  const colors = ['#edd9af', '#eedbb8', '#e7d4aa', '#f0dbb2', '#e9d7b4', '#c5dcd1', '#b8d5ce'];
  for (let row = 0; row < rows.length - 1; row++) {
    const top = rows[row], h = rows[row + 1] - top, w = 960 / (12 - row);
    for (let col = -1; col < 12 - row; col++) {
      const x = (col + (row % 2) * .5) * w;
      const stamp = (col + 12 - row) % (12 - row);
      box(c, x + 1, top + 1, w - 1.5, h - 1.5, colors[(row * 3 + stamp * 5) % colors.length]);
      line(c, `M${x + 3} ${top + h - 3} V${top + 2} h${w - 5}`, '#fff0ce94', 1.4);
    }
  }
  box(c, 0, 0, 960, 4, '#9ea898');
  for (let x = 0; x < 960; x += 12) line(c, `M${x + 3} 1 l-2 2`, '#788e86', 2);
  for (let i = 0; i < 1600; i++) box(c, random() * 960, 4 + random() * 216, .7 + random() * 1.6, .7, '#916f591a');
  // Ceramic wave frieze along the front fascia, below the playable lane.
  box(c, 0, 220, 960, 41, '#6d9d9b'); box(c, 0, 220, 960, 5, '#fff1cb'); box(c, 0, 225, 960, 3, '#93b3a5');
  for (let x = 0; x < 960; x += 60) {
    shape(c, `M${x} 245 q12 4 23 -6 q17 -15 34 -2 q-17 -5 -16 3 q2 6 19 4 v4 q-15 2 -24 -4 q-12 -7 -20 2 q-7 6 -16 4Z`, '#b4cebb');
    line(c, `M${x} 229 v31`, '#668f8e', 1.5);
  }
}

export class Poolside extends PaintedLane {
  private readonly smoke = texture(canvasArt(60, 36, c => {
    shape(c, 'M2 28 Q-1 18 10 18 Q8 9 20 9 Q25 -1 38 6 Q47 8 45 16 Q59 13 58 24 Q53 35 37 31 Q24 36 14 30 Q5 33 2 28Z', '#fff3dc');
  }));
  private readonly puffs: ReturnType<typeof plane>[] = [];

  constructor(camera: THREE.Camera, scene: THREE.Scene) {
    super(camera, scene, { sky, panorama, width: PAN, deck });
    for (let i = 0; i < GRILLS.length * 4; i++) {
      const puff = plane(22, 14, { map: this.smoke });
      puff.renderOrder = -3002;
      this.root.add(puff); this.puffs.push(puff);
    }
  }

  update(left: number, time: number) {
    super.update(left, time);
    const offset = this.landmarkOffset(left) % PAN;
    this.puffs.forEach((puff, i) => {
      const grill = Math.floor(i / 4);
      const p = (time * .32 + i * .25) % 1;
      const x = GRILLS[grill] - offset + 8 + 19 * p + Math.sin(p * 8) * 3;
      puff.visible = x > -30 && x < VIEW_WIDTH + 30;
      puff.position.set(x, -(grill ? 186 : 201) + 48 * p, 0);
      puff.scale.setScalar(.35 + p);
      puff.material.opacity = .48 * (1 - p);
    });
  }

  dispose() { super.dispose(); this.smoke.dispose(); }
}
