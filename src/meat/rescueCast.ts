import { createGiantSteakTexture, createSteakLiftingArmTexture } from '../art/cookoutCast';
import { comicMeat } from '../art/comicArt';
import type { MeatKind, MeatView } from './contracts';
import { canvasArt, cutout, INK, line, noise, oval, PAPER, shape, wash, type Brush } from './ink';
import { baronArt, boot, burgerArt, chickenArt, chopArt, colonelArt, eyes, mitt, sausageArt, stackerArt } from './meatCutouts';
import { kitchenCrew, type KitchenCrew } from './kitchenCrews';
import { drawKitchenProp } from './kitchenTells';

function bacon(c: Brush) {
  const ribbon = 'M39 39 Q53 40 59 30 Q67 16 85 21 L104 30 Q88 47 95 59 Q105 77 86 94 Q76 107 88 121 L63 135 Q41 119 50 99 Q59 83 49 72 Q38 61 39 39Z';
  shape(c, ribbon, wash(c, 22,134,'#f49878','#ca5546','#953b39'), INK, 3.5);
  c.save(); c.clip(new Path2D(ribbon));
  line(c,'M54 26 Q43 50 62 70 Q76 84 61 105 Q55 117 73 133 M79 19 Q64 39 79 60 Q94 78 75 100 Q65 116 85 129','#ffd1a3',6);
  line(c,'M62 26 Q53 49 69 66 M67 112 q-2 9 7 15','#ffae85',2);
  c.restore();
}

function dumpling(c: Brush, cx: number, cy: number, r: number) {
  const random = noise(571);
  oval(c,cx,cy,r+2,r*.91+2,INK);
  const color = c.createRadialGradient(cx-r*.32,cy-r*.38,1,cx,cy,r);
  color.addColorStop(0,'#e9a366'); color.addColorStop(.65,'#ba694a'); color.addColorStop(1,'#864838');
  oval(c,cx,cy,r,r*.91,color);
  for (let i=0;i<55;i++) {
    const a = random()*Math.PI*2, radius = Math.sqrt(random())*(r-4);
    oval(c,cx+Math.cos(a)*radius,cy+Math.sin(a)*radius*.9,1+random()*2,1+random(),i%4 ? '#95563a' : '#76804b',a);
  }
}

function chef(c: Brush) {
  bacon(c);
  shape(c,'M44 96 Q63 105 93 94 L98 128 Q75 144 47 130Z',wash(c,93,140,'#fff5d3','#9db5ad'),INK,3);
  shape(c,'M40 37 Q25 35 29 24 Q32 15 44 20 Q44 6 58 9 Q67 1 78 11 Q97 5 100 18 Q108 27 97 34 L90 45 L45 46Z',PAPER,INK,3);
  line(c,'M44 36 Q66 40 92 33 M53 20 l3 11 M76 17 l-2 12','#abc4bb',2);
  eyes(c,75,63,1.08);
  shape(c,'M74 79 Q64 70 55 80 L47 78 Q53 94 74 85 Q85 91 96 78 Q84 83 80 76Z','#583a34',INK,2);
  line(c,'M106 105 l18 -50',INK,6);
  shape(c,'M117 57 l-1 -24 l12 -17 l12 4 l-4 22 l-11 17Z',wash(c,18,55,'#ffedc5','#7faba8'),INK,3);
  line(c,'M124 39 l6 -13 M128 41 l6 -13','#697e7a',2);
  mitt(c,106,102,1.15);
}

function doubleDecker(c: Brush) {
  // A burger bus: two storeys of pickle windows, tomato bumpers and little wheels.
  for (const x of [42,94]) { oval(c,x,132,13,14,INK); oval(c,x,132,7,7,'#9dafaa'); oval(c,x,132,3,3,'#fbcb66'); }
  shape(c,'M15 117 Q69 109 122 115 L117 131 Q66 140 22 130Z','#df9452',INK,3);
  for (const y of [72,100]) {
    shape(c,`M16 ${y} Q64 ${y-9} 119 ${y-2} l3 13 q-48 13 -107 5Z`,wash(c,y,y+18,'#9d633c','#5b3b37'),INK,3);
    shape(c,`M15 ${y+1} l5 -8 q46 -7 98 -1 l2 6 l-21 2 l-12 9 l-12 -8Z`,'#f4c45d',INK,2);
    for (const x of [31,55,80]) oval(c,x,y-5,8,4,'#84ae64');
  }
  shape(c,'M13 63 Q17 22 62 24 Q112 16 124 61 Q74 75 13 63Z',wash(c,20,70,'#ffd88a','#d5914a'),INK,3.4);
  for (const [x,y] of [[32,48],[50,34],[77,31],[101,41],[61,47]]) oval(c,x,y,3.5,1.4,PAPER,-.4);
  eyes(c,86,57,1.05);
  line(c,'M109 70 q11 1 11 -11 l7 -9',INK,4);
  oval(c,130,48,6,9,'#427e80');
  mitt(c,23,88,1.1); mitt(c,121,97);
}

export function ladyLadleArt(holdingSpoon = true) {
  return cutout(144, 150, c => {
    boot(c, 45, 145, 1.1);
    boot(c, 79, 145, 1.1);
    ladyLadle(c, holdingSpoon);
  });
}

function ladyLadle(c: Brush, holdingSpoon: boolean) {
  dumpling(c,63,67,41);
  shape(c,'M19 87 Q64 101 108 84 L103 119 Q96 137 64 138 Q28 137 23 120Z',wash(c,87,136,'#e9ba7e','#ad6650','#794b48'),INK,3.5);
  line(c,'M23 99 Q67 110 105 95','#ffcf95',4);
  shape(c,'M26 41 Q51 12 84 29 L98 42 Q61 32 35 53Z','#82aaa1',INK,3);
  shape(c,'M30 35 l-19 -7 l4 17 l15 0 l-14 8 l6 9 l16 -16Z','#c9d8a6',INK,2);
  eyes(c,72,63,1.12); oval(c,78,81,7,5,'#6a3234');
  if (holdingSpoon) {
    line(c,'M99 111 L124 39',INK,7); line(c,'M99 110 l25 -72','#c79364',3);
    oval(c,126,31,12,16,INK,.33); oval(c,126,30,9,13,'#e3ab77',.33); oval(c,128,27,5,8,'#a66651',.33);
  }
  mitt(c,104,98); mitt(c,19,98,.9);
}

function conductor(c: Brush) {
  shape(c,'M31 124 Q45 100 39 77 Q32 48 58 35 Q86 20 99 44 Q110 61 91 82 Q75 99 84 124Z',wash(c,31,128,'#e39362','#a94f3b'),INK,4);
  line(c,'M50 52 q9 -14 23 -14 M46 65 l10 6 M45 72 l8 5','#ffd0a1',3);
  shape(c,'M35 85 l22 5 l17 11 l13 -17 l7 42 l-58 7Z',wash(c,83,136,'#526e82','#37465d'),INK,3);
  line(c,'M43 92 l17 24 l10 -12 M89 92 l-10 20','#99adb3',2);
  for (const y of [113,123]) oval(c,71,y,2.5,2.5,'#edc36c');
  shape(c,'M32 38 Q24 25 39 18 Q60 5 93 17 L102 28 L89 39 Q73 38 57 48Z','#44596c',INK,3);
  shape(c,'M45 36 Q69 25 99 28 L110 34 Q97 43 77 41 L55 47Z','#34353c',INK,2);
  oval(c,65,24,7,6,'#f4c56c'); eyes(c,80,59,1);
  line(c,'M82 77 l19 -2 l6 -8','#dcb06d',6);
  shape(c,'M112 88 l-3 -30 q12 3 21 -2 l4 28 q-9 7 -22 4Z','#db7357',INK,2);
  line(c,'M112 106 l-3 -50','#ae8659',4); mitt(c,108,103);
}

function skater(c: Brush) {
  shape(c,'M30 84 Q15 65 28 46 Q41 24 74 40 Q91 48 103 41 L116 47 L111 62 Q96 67 97 82 Q101 109 78 119 Q45 137 30 109Z',
    wash(c,32,124,'#f2aa86','#c66561','#a15552'),INK,3.5);
  shape(c,'M100 49 l15 -15 q-3 -10 4 -13 q7 -3 10 4 q11 -2 11 6 q1 7 -10 8 l-16 18Z',PAPER,INK,3);
  line(c,'M35 49 l18 10 M31 57 l15 10 M39 42 l16 9','#b65e51',2.5);
  shape(c,'M28 64 Q57 65 91 52 L96 64 Q77 84 37 79Z','#568b9e',INK,3);
  oval(c,72,66,12,8,INK,-.22); oval(c,73,65,9,5,'#d9ffff',-.22);
  line(c,'M57 100 Q76 110 88 88',INK,3);
  shape(c,'M29 81 q-18 -3 -22 8 l18 2 l-16 9 l24 0 l9 -14Z','#e66057',INK,2.5);
  for (const x of [48,88]) {
    boot(c,x,133,1.25);
    line(c,`M${x-8} 136 l2 6 m13 -9 l2 7 M${x-17} 144 q36 3 41 -9`,INK,4);
    line(c,`M${x-17} 143 q36 3 40 -8`,'#d7eeea',2);
  }
  mitt(c,106,90); mitt(c,23,101);
}

const artists: Record<MeatKind, () => HTMLCanvasElement> = {
  chicken:chickenArt, sausage:sausageArt, burger:burgerArt, colonel:colonelArt, baron:baronArt,
  chop: chopArt, stacker: stackerArt,
  rasher: () => cutout(144,150,c => {
    boot(c,58,144); boot(c,83,143); bacon(c); eyes(c,75,68,.94);
    line(c,'M66 85 q10 -6 17 -3',INK,2.8); mitt(c,41,88,.8); mitt(c,95,82,.9);
  }),
  meatball: () => cutout(110,106,c => {
    boot(c,41,100); boot(c,66,100); dumpling(c,52,54,41);
    eyes(c,63,48,1.07); line(c,'M53 67 q9 8 23 1',INK,3); mitt(c,17,70,.7); mitt(c,92,66,.85);
  }),
  shortorder: () => cutout(144,150,c => { boot(c,55,145,1.25); boot(c,85,145,1.25); chef(c); }),
  doubledeck: () => cutout(144,150,doubleDecker),
  ladle: ladyLadleArt,
  conductor: () => cutout(144,150,c => { boot(c,45,145,1.2); boot(c,79,144,1.2); conductor(c); }),
  hock: () => cutout(144,150,skater),
  steak: () => canvasArt(512,512,c => {
    // The opening's actor faces left. Register his cupped palm under the
    // shoulder and mirror the complete sheet into the combat rig's right-facing pose.
    c.translate(512,0); c.scale(-1,1);
    c.drawImage(createSteakLiftingArmTexture().image,11,250,146,146);
    c.drawImage(createGiantSteakTexture('growl').image,0,0,512,512);
  }, 1.5),
};
const sheets = new Map<MeatKind, HTMLCanvasElement>();
export function meatSheet(kind: MeatKind) {
  const comic = comicMeat(kind);
  if (comic) return comic;
  let sheet = sheets.get(kind);
  if (!sheet) { sheet = artists[kind](); sheets.set(kind,sheet); }
  return sheet;
}

export type CrewPose = 'standing' | 'ready' | 'release';

const lightGear = {
  cadet: { hat: 'M43 59L46 36Q62 33 80 42L89 54Q66 54 43 59Z', seam: 'M51 50L80 47', item: 'corn' },
  fryer: { hat: 'M39 48Q66 37 100 47L98 58Q67 49 42 58L15 72L22 59L8 56Z', seam: 'M49 49Q70 44 92 49', item: 'fries' },
  runner: { hat: 'M37 52Q39 29 65 29Q88 28 108 51L133 56Q110 66 91 55Z', seam: 'M51 46Q67 37 86 46', item: 'ticket' },
  lobber: { hat: 'M22 52L31 33Q61 12 88 28L102 45Q73 32 45 52L19 66Z', seam: 'M34 42Q58 25 81 29', item: 'peppercorn' },
  slinger: { hat: 'M41 46L38 30Q63 15 95 29L99 43L117 48Q95 54 78 46Z', seam: 'M46 39Q70 29 96 37', item: 'flag' },
  frost: { hat: 'M29 64L27 49Q40 26 73 29Q94 29 101 51L89 57L78 49L55 50L43 74L28 75Z', seam: 'M36 49Q54 34 74 37', item: 'frost' },
  ember: { hat: 'M31 43Q44 29 82 33L103 46L115 48L101 58L39 55L28 63Z', seam: 'M39 47Q68 37 96 46', item: 'ember' },
} as const;

function lightCutout(c: Brush, crew: KitchenCrew, pose: CrewPose) {
  if (crew.lightCostume === 'spoon') return;
  const { hat, seam, item } = lightGear[crew.lightCostume];
  const body = crew.light === 'chop' ? chopArt(false) : meatSheet(crew.light);
  c.drawImage(body, 8, 4, 118, 142);
  shape(c, hat, crew.cloth, INK, 3.5);
  line(c, seam, crew.trim, 3);
  if (crew.lightCostume === 'slinger') {
    shape(c, 'M66 41L62 29L80 26L84 38Z', '#f9ddaa', INK, 2);
    line(c, 'M67 32l11-2m-10 6l9-2', '#ad7051', 1.4);
  }

  const handX = item === 'flag' ? 104 : pose === 'release' ? 122 : 109;
  const handY = pose === 'ready' ? 53 : pose === 'release' ? 70 : 109;
  line(c, `M87 87Q104 82 ${handX} ${handY}`, INK, 8);
  line(c, `M87 87Q104 82 ${handX} ${handY}`, '#bb7550', 5);
  if (item === 'flag') {
    c.save();
    c.translate(handX, handY);
    c.rotate(pose === 'ready' ? -.19 : .28);
    line(c, 'M0 6V-37', INK, 5);
    shape(c, 'M1 -36Q12 -39 27 -33L17 -24L27 -15Q12 -20 1 -15Z', '#e66550', INK, 2.5);
    line(c, 'M6 -32L20 -31', '#ffdc9a', 2);
    c.restore();
  } else if (pose !== 'release') {
    c.save();
    c.translate(handX - 12, handY - 33);
    c.rotate(pose === 'ready' ? -.31 : .12);
    c.scale(.71, .71);
    drawKitchenProp(c, item);
    c.restore();
  }
  mitt(c, handX, handY, .80);
}

const shields = {
  tray: { edge: 'M-26 -28Q-29 -37 -20 -37H21Q29 -36 28 -26V24Q26 34 20 34H-23Q-29 31-29 22Z',
    line: 'M-20 -25H18V22H-20Z M-20 -5H18M-1 -25V22' },
  sheet: { edge: 'M-27 -31L21 -36L29 -25L25 28L-27 34L-31 20Z',
    line: 'M-22 -25L17 -30L22 -23L19 22L-20 27Z M-17 -14h5m-5 12h5m-5 12h5m23-27h5m-6 12h5m-6 12h5' },
  bumper: { edge: 'M-31 -22L-24 -30H26L31 -22V18L22 30H-24L-32 17Z',
    line: 'M-25 -14H24M-24 15H24M-25 5H-21M21 5H25' },
  lid: { edge: 'M1 -36Q30 -34 31 -4Q32 27 2 34Q-30 33-31 0Q-27 -32 1 -36Z',
    line: 'M-25 1Q-24 -27 -1 -29Q22 -30 24 -8M24 8Q16 29 -3 27Q-18 27 -23 16' },
  boiler: { edge: 'M-24 -33Q4 -41 23 -28L31 -13L27 24Q7 37 -23 30L-30 20L-30 -18Z',
    line: 'M-24 -15Q0 -20 24 -15M-27 17Q0 24 23 17M0 -7L8 -12' },
  pane: { edge: 'M-27 -29L16 -38L30 -21L27 23L6 35L-27 27Z',
    line: 'M-21 -23L13 -30L23 -19M-21 19L19 -14M-8 21L12 4M1 20L11 11' },
  iron: { edge: 'M-26 -33H25V13Q21 28 0 36Q-23 28-26 15Z',
    line: 'M-17 -25V13M-8 -25V18M8 -25V18M17 -25V13' },
} as const;

function guardCutout(c: Brush, crew: KitchenCrew, pose: CrewPose) {
  if (crew.armor === 'pickle') return;
  const { cloth, shield, trim, armor } = crew;
  const bun = burgerArt('plain');
  const raised = armor === 'bumper' && pose === 'release';
  if (raised) {
    // A planted lower patty under the lifted lid. Draw the separate halves
    // with the original boots and facial features from the same sheet.
    const half = bun.height * .5;
    c.drawImage(bun, 0, half, bun.width, half, 18, 80, 119, 67);
    shape(c, 'M33 82Q63 72 104 79L107 90Q68 99 34 91Z', '#f4b563', INK, 3.5);
    c.drawImage(bun, 0, 0, bun.width, half, 18, 8, 119, 62);
  } else {
    c.drawImage(bun, 18, 26, 119, 121);
  }
  const capLift = raised ? 19 : 0;
  shape(c, `M28 ${60-capLift}Q35 ${33-capLift} 58 ${30-capLift}Q84 ${23-capLift} 109 ${46-capLift}
    L112 ${57-capLift}Q74 ${41-capLift} 28 ${67-capLift}Z`, cloth, INK, 4);
  line(c, `M36 ${53-capLift}Q70 ${34-capLift} 100 ${47-capLift}`, trim, 3);
  shape(c, 'M20 92L34 80L57 92L54 103L27 112Z', shield, INK, 3);
  c.save();
  const braced = pose === 'standing';
  const cocked = pose === 'ready';
  c.translate(braced ? 108 : cocked ? 91 : 37, braced ? 100 : cocked ? 79 : 113);
  c.rotate(braced ? -.10 : cocked ? .28 : -.40);
  const cut = shields[armor];
  shape(c, cut.edge, shield, INK, 4);
  line(c, cut.line, trim, 2.5);
  oval(c, 2, 0, 8, 7, INK);
  oval(c, 2, 0, 5, 4, trim);
  c.restore();
}

function bruiserCutout(c: Brush, crew: KitchenCrew, pose: CrewPose) {
  const costume = crew.heavyCostume;
  if (costume === 'wing') {
    c.drawImage(meatSheet('chicken'), 16, 7, 116, 144);
  } else if (costume === 'tumbler') {
    boot(c, 53, 140, 1.2); boot(c, 84, 140, 1.2);
    dumpling(c, 71, 78, 49);
    eyes(c, 85, 71, 1.18);
  } else if (costume === 'skater') {
    c.drawImage(chopArt(false), 12, 0, 110, 146);
    for (const x of [47, 78]) {
      line(c, `M${x-6} 131l2 10m16-10l-1 10m-22 1q26 5 39-7`, INK, 4.5);
      line(c, `M${x-11} 142q26 5 39-7`, '#d7f1ef', 2.4);
    }
  } else {
    c.drawImage(meatSheet('stacker'), 12, 4, 120, 143);
  }

  shape(c, 'M45 101Q72 108 101 97L99 115Q76 132 45 120Z', crew.cloth, INK, 3.5);
  line(c, 'M51 115Q73 122 92 111', crew.trim, 3);
  if (costume === 'griddle') {
    shape(c, 'M49 39Q35 28 42 18Q50 13 57 18Q71 3 83 16Q101 8 105 24Q106 33 97 37L95 44Z', PAPER, INK, 3);
  } else if (costume === 'drive') {
    shape(c, 'M48 36Q65 13 91 18L107 35Q77 28 53 43Z', crew.cloth, INK, 3.5);
    line(c, 'M62 35L66 25M73 32L77 21M84 31L89 22', crew.trim, 2.5);
  } else if (costume === 'baggage') {
    shape(c, 'M54 39L67 36L94 105L83 115Z M91 42L100 46L53 118L44 111Z', '#b47a51', INK, 3);
    shape(c, 'M61 72L78 69L81 83L65 89Z', crew.trim, INK, 2);
  } else if (costume === 'grill') {
    shape(c, 'M48 33L59 16L92 16L105 29L104 39Q67 28 48 41Z', '#584652', INK, 3.5);
    line(c, 'M54 32Q77 21 97 30', crew.trim, 2.6);
  }

  const skin = costume === 'wing' ? '#e7a452' : costume === 'skater' ? '#d58883' : '#bd775c';
  for (const [shoulder, palm, dominant] of [[45, 21, false], [101, 122, true]] as const) {
    const readyY = dominant || costume === 'wing' ? 47 : 65;
    const palmY = pose === 'ready' ? readyY : pose === 'release' ? (dominant ? 79 : 93) : 102;
    shape(c, `M${shoulder} 76Q${palm} ${palmY-28} ${palm} ${palmY}Q${palm} ${palmY+26} ${shoulder} 108Z`, skin, INK, 4);
    oval(c, palm, palmY, 16, 15, INK);
    oval(c, palm, palmY, 13, 12, skin);
    line(c, `M${palm-6} ${palmY-5}l1 7m6-9 1 7m6-8 1 6`, INK, 1.9);
    if (costume === 'griddle' || costume === 'grill') {
      shape(c, `M${palm-13} ${palmY+6}Q${palm} ${palmY+12} ${palm+13} ${palmY+6}l-5 11h-16Z`, crew.cloth, INK, 2.5);
    }
  }
}

export function kitchenCutout(m: Pick<MeatView, 'kind' | 'stage'>, pose: CrewPose): HTMLCanvasElement | undefined {
  const crew = kitchenCrew(m.stage);
  if (!crew) return undefined;
  if (m.stage === 'sausage-alley') return m.kind === 'chop' ? chopArt(true, pose) : undefined;
  if (m.kind !== crew.light && m.kind !== 'burger' && m.kind !== 'stacker') return undefined;
  return cutout(144, 150, c => {
    if (m.kind === 'burger') guardCutout(c, crew, pose);
    else if (m.kind === 'stacker') bruiserCutout(c, crew, pose);
    else lightCutout(c, crew, pose);
  });
}
