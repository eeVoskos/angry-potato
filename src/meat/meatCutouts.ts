import { cutout, INK, line, oval, PAPER, shape, wash, type Brush } from './ink';
import { drawPotatoFuriousFlames } from '../art/spriteFactory';

export function boot(c: Brush, x: number, y: number, size = 1) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  shape(c, 'M-7 -12 L3 -13 L5 -8 Q14 -8 15 -2 Q12 2 -9 0 Q-11 -3 -7 -12Z', '#493443', INK, 2.5);
  line(c, 'M-6 -2 Q3 -1 12 -3', '#a78368', 2);
  line(c, 'M5 -7 L9 -6', '#e5b991', 2);
  c.restore();
}

export function mitt(c: Brush, x: number, y: number, size = 1) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  shape(c, 'M-7 6 Q-13 -1 -9 -6 Q-7 -9 -4 -7 Q-2 -12 2 -8 Q7 -11 9 -5 Q13 -4 10 3 Q9 9 1 10Z', '#bd7153', INK, 2.4);
  line(c, 'M-4 -6 L-3 -2 M1 -7 L2 -3 M6 -6 L7 -3', '#713c37', 1.5);
  c.restore();
}

export function eyes(c: Brush, x: number, y: number, scale: number) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  shape(c, 'M-14 -4 L-1 0 Q-2 9 -8 7 Q-14 6 -14 -4Z M3 0 L13 -6 Q17 4 9 6 Q4 8 3 0Z', PAPER, INK, 1.8);
  oval(c, -4.5, 2, 2.2, 3, INK);
  oval(c, 11, 1, 2.2, 3.2, INK);
  line(c, 'M-16 -7 L-1 -2 M2 -2 L14 -9', INK, 3.3);
  c.restore();
}

export function sweetPotatoArt(mood: 'idle' | 'attack' | 'hurt' | 'down' | 'furious') {
  return cutout(128, 128, c => {
    if (mood === 'furious') {
      c.save();
      c.scale(.25, .25);
      drawPotatoFuriousFlames(c);
      c.restore();
    }
    // Match the hero sheet's boot line (y=121) and right shoulder (90,77).
    // The tapered root and trailing vine change the silhouette around the rig.
    boot(c, 50, 121, .82);
    boot(c, 75, 121, .9);
    mitt(c, 33, mood === 'attack' || mood === 'furious' ? 75 : 83, .9);
    shape(c, 'M39 33 Q31 26 26 26 C18 24 15 16 9 13 C22 10 36 14 38 26Z',
      '#689461', INK, 2.6);
    shape(c, 'M35 27 Q32 15 42 12 Q45 7 55 6 C54 16 52 25 41 28Z', '#a6c967', INK, 2.6);
    line(c, 'M17 16 Q27 18 34 26 M49 13 Q41 19 38 28', '#476c51', 1.6);
    line(c, 'M35 24 Q36 31 44 37', INK, 4.5);
    line(c, 'M35 24 Q36 31 44 37', '#85a55d', 2.4);

    const root = 'M38 29 Q45 32 54 33 C76 34 94 50 95 68 C97 83 88 94 82 103 Q76 112 85 117 '
      + 'C73 119 56 112 47 104 C33 91 34 71 38 55 Q42 39 36 32 Q34 28 38 29Z';
    shape(c, root, wash(c, 28, 116, '#f8a45b', '#e47b38', '#b45232'), INK, 3);
    shape(c, 'M40 34 Q50 44 43 65 C35 90 53 108 74 114 Q55 111 46 101 C33 84 37 67 40 54 Q43 43 40 34Z',
      '#b95836');
    line(c, 'M52 38 Q67 39 73 45 M77 48 l2 2', '#ffcb86', 3);
    line(c, 'M42 70 q-2 6 -1 10 M45 90 q1 5 4 7 M56 103 q5 4 11 5 M85 86 l3 -6', '#a44a31', 1.7);
    oval(c, 49, 52, 2.6, 1.3, '#b66037', -.6);
    oval(c, 49, 71, 1.7, 1.2, '#a75031');
    oval(c, 54, 89, 2.2, 1.3, '#f0a665', .4);
    oval(c, 77, 97, 2.5, 1.2, '#ab5533', -.8);

    if (mood === 'hurt') {
      line(c, 'M55 59 l8 6 -9 3 M84 59 l-6 5 7 3', INK, 3.4);
      oval(c, 70, 82, 5, 6, INK, .2);
    } else if (mood === 'down') {
      line(c, 'M54 63 q4 -9 11 -4 q7 7 -1 11 q-8 3 -8 -3 q0 -4 5 -3 '
        + 'M75 62 q5 -8 10 -3 q5 6 -1 10 q-7 3 -7 -2 q0 -4 4 -3', INK, 2.7);
      line(c, 'M63 83 q4 -4 8 -1 t7 0', INK, 2.3);
    } else {
      shape(c, 'M53 59 Q60 54 68 62 Q68 73 61 73 Q53 72 53 59Z M74 62 Q79 55 87 55 Q90 67 82 70 Q75 71 74 62Z',
        PAPER, INK, 2.3);
      oval(c, 64, 65, 2.6, 4, INK);
      oval(c, 84, 62, 2.6, 3.7, INK);
      if (mood === 'attack' || mood === 'furious') {
        line(c, 'M52 56 l16 6 M74 60 l13 -8', INK, 3.6);
        shape(c, 'M59 83 Q69 73 82 74 Q82 84 76 87 Q67 89 59 83Z', INK);
        shape(c, 'M63 82 Q71 76 80 76 L78 81 Q70 84 63 82Z', PAPER);
      } else {
        line(c, 'M53 55 q8 -2 14 4 M76 57 q6 -5 11 -5', INK, 2.9);
        line(c, 'M62 82 Q73 86 81 76', INK, 2.8);
      }
    }
  });
}

export function sausageArt() {
  return cutout(84, 112, c => {
    boot(c, 25, 104, .86);
    boot(c, 49, 105);
    mitt(c, 14, 67, .78);
    // A curved casing, pinched and twisted at both ends.
    shape(c, 'M37 21 Q27 13 30 7 L37 10 L40 5 L44 12 L49 8 Q51 14 45 20Z', '#c95843', INK, 2.6);
    shape(c, 'M30 88 L24 99 L31 97 L35 101 L39 88Z', '#ca634a', INK);
    shape(
      c, 'M39 17 C56 12 67 24 64 41 C63 54 55 75 48 86 C40 98 18 94 16 81 C14 68 24 64 26 51 C28 39 20 21 39 17Z',
      wash(c, 16, 93, '#f78f56', '#d9523d', '#a53e3c'), INK, 3.1);
    shape(
      c, 'M38 18 Q26 28 32 46 Q35 58 24 74 Q17 91 38 91 Q21 96 17 83 Q15 75 21 65 Q29 52 26 37 Q25 23 38 18Z',
      '#b5493d');
    line(c, 'M43 22 Q53 18 58 27 M60 30 L60 32', '#ffd399', 3.2);
    line(c, 'M29 31 Q33 36 40 35 M29 36 Q32 40 36 40 M22 72 Q26 78 35 77 M20 78 Q22 81 28 82', '#8e3e36', 2.4);
    eyes(c, 47, 45, .95);
    shape(c, 'M38 62 Q45 56 55 57 L51 64 Q44 61 38 65Z', INK);
    line(c, 'M43 60 L51 59', '#ffe9be', 2);
    shape(c, 'M47 74 Q50 68 56 64 L61 69 Q57 79 51 81Z', '#843b37', INK, 2);
    mitt(c, 64, 64);
  });
}

export function burgerArt(costume?: 'guard' | 'open' | 'plain') {
  return cutout(112, 96, c => {
    boot(c, 31, 88, .9);
    boot(c, 63, 89, 1.02);
    mitt(c, 15, 57, .9);
    shape(c, 'M15 58 Q48 64 81 57 L79 69 Q76 79 46 79 Q18 80 15 69Z', '#dd9154', INK, 2.7);
    line(c, 'M23 72 Q39 78 59 74', '#f8c27c', 2);
    shape(
      c, 'M14 50 Q19 47 26 50 Q32 45 39 50 Q46 47 55 49 Q69 46 80 51 Q89 57 79 66 Q48 72 19 64 Q10 63 14 50Z',
      '#71413a', INK, 3);
    line(c, 'M18 58 L23 59 M29 62 L34 62 M45 58 L50 60 M58 63 L61 61', '#ad6a4c', 2.4);
    shape(c, 'M12 46 L81 44 L81 52 L71 51 L54 62 L40 53 L20 55Z', '#ffc95b', INK, 1.8);
    shape(
      c,
      'M11 42 Q16 37 24 39 Q29 34 39 40 Q47 34 53 39 Q67 32 76 39 Q85 37 86 45 Q81 52 73 48 Q66 54 58 49 Q50 54 43 50 Q33 56 26 51 Q14 55 11 48Z',
      '#8a9b56', INK, 2.3);
    shape(
      c, 'M12 41 C13 22 24 11 44 10 C63 6 81 18 85 38 Q72 45 43 45 Q23 46 12 41Z',
      wash(c, 10, 45, '#fdd595', '#e6a05e', '#b96c43'), INK, 3);
    for (const [x, y, a] of [
           [ 24, 26, -.7 ], [ 34, 18, -.3 ], [ 49, 15, .12 ], [ 63, 17, .6 ], [ 41, 23, -.55 ], [ 74, 25, .7 ],
           [ 19, 34, -.85 ]]) {
      oval(c, x, y, 2.4, 1, '#fff0bd', a);
    }
    eyes(c, 50, 34, .81);
    if (costume === 'plain') return;
    if (costume) {
      shape(c, 'M14 27Q22 7 46 7Q70 5 79 22L63 21Q39 20 14 29Z', '#8faaa6', INK, 2.6);
      line(c, 'M19 23Q43 16 71 20', '#d0dcd0', 2.3);
      shape(c, 'M24 59Q46 63 64 56L62 72Q45 76 26 70Z', '#c3694c', INK, 2.1);
      line(c, 'M31 63q12 3 22 -1 M33 68q12 3 21 -1', '#e6ad6a', 1.8);
      line(c, 'M71 57L96 24', INK, 5);
      shape(c, 'M89 25L95 12L106 17L101 29Z', '#bccdc8', INK, 2);
      mitt(c, 74, 53, .74);
      c.save(); c.translate(costume === 'guard' ? 83 : 18, costume === 'guard' ? 60 : 71);
      c.rotate(costume === 'guard' ? .13 : .68);
      oval(c, 0, 0, 18, 21, INK);
      oval(c, 0, 0, 16, 19, '#527847');
      oval(c, 0, 0, 12, 15, '#b7bd6d');
      for (const [x, y] of [[-5, -7], [5, -6], [0, 1], [-4, 7], [5, 8]]) oval(c, x, y, 1.6, 3.1, '#f5d995', x / 8);
      c.restore();
      return;
    }
    // The forward-facing pan lid has a rolled edge, drawn handle and rivets.
    shape(
      c, 'M70 34 Q82 31 99 39 L99 60 Q96 73 84 81 Q71 77 65 63 L65 40Z',
      wash(c, 34, 82, '#becabe', '#849797', '#596871'), INK, 3);
    shape(c, 'M70 41 Q83 37 94 42 L93 59 Q91 68 83 74 Q74 69 70 60Z', '#778888', '#e5dfbe', 1.8);
    line(c, 'M73 44 L75 59 M77 42 L78 52', '#c8d3bd', 2.5);
    oval(c, 83, 55, 6.2, 7.8, INK);
    oval(c, 84, 53.5, 4.5, 5.5, '#d3aa68');
    oval(c, 85, 51.7, 1.6, 1.8, '#fff0bc');
    for (const [x, y] of [[ 69, 40 ], [ 95, 41 ], [ 68, 59 ], [ 94, 61 ], [ 83, 76 ]])
      oval(c, x, y, 1.4, 1.4, '#efe4c2');
  });
}

export function chopArt(spoon = true, pose: 'standing' | 'ready' | 'release' = 'standing') {
  return cutout(104, 104, c => {
    boot(c, 36, 96, .85);
    boot(c, 66, 96, .92);
    shape(c, 'M59 22L72 14Q68 3 77 4Q83 3 85 10Q94 10 94 16Q95 23 85 22L77 38Z', PAPER, INK, 3);
    shape(c, 'M54 16Q75 12 82 33Q84 43 78 57Q76 80 52 85Q24 91 16 69Q9 51 22 33Q32 19 54 16Z',
      wash(c, 15, 86, '#ffe2b7', '#df8a7c', '#a75058'), INK, 3.2);
    shape(c, 'M53 25Q70 20 75 33Q77 41 70 59Q65 75 46 77Q25 80 24 62Q21 46 32 36Q41 28 53 25Z',
      '#d77a75', '#ffe0b5', 3);
    line(c, 'M30 46q5-8 11-10m-14 17q-1 4 0 8', '#f6a894', 2.8);
    eyes(c, 52, 45, .91);
    line(c, 'M49 64q6-5 15-2', INK, 2.6);
    shape(c, 'M17 63q19 13 60 3l-3 9q-32 13-54-4l-8 5 3-10-7-4Z', '#a94450', INK, 2);
    line(c, 'M23 68q20 8 49 2', '#f4d5b6', 2);
    if (!spoon) return;
    const gripX = pose === 'ready' ? 78 : pose === 'release' ? 65 : 81;
    const gripY = pose === 'ready' ? 46 : pose === 'release' ? 60 : 69;
    c.save();
    c.translate(gripX, gripY);
    c.rotate(pose === 'ready' ? -.51 : pose === 'release' ? .83 : 0);
    line(c, 'M-2 4l12-36', INK, 5);
    line(c, 'M-2 4l12-36', '#c8935e', 2.5);
    oval(c, 11, -35, 8, 11, INK, .34);
    oval(c, 11, -35, 5.5, 8, '#bfcfc0', .34);
    if (pose !== 'release') oval(c, 12, -36, 4, 4, '#8aad55');
    c.restore();
    mitt(c, gripX, gripY, .83);
  });
}

export function stackerArt(shove = false) {
  return cutout(156, 121, c => {
    boot(c, 53, 114, 1.2);
    boot(c, 102, 114, 1.25);
    for (const [shoulder, restingHand, extendedHand] of [[37, 20, 15], [117, 135, 140]]) {
      const hand = shove ? extendedHand : restingHand;
      const y = shove ? 61 : 87;
      shape(c, `M${shoulder} 56Q${hand} ${y - 30} ${hand - 5} ${y - 14}Q${hand - 12} ${y + 8} ${shoulder} 95L${shoulder + 8} 77Z`,
        wash(c, 55, 94, '#e79559', '#ad5a48'), INK, 3);
      mitt(c, hand, y, shove ? 1.28 : 1.44);
    }
    shape(c, 'M36 87Q79 96 122 83L118 99Q80 112 37 101Z', '#d28649', INK, 3);
    for (const y of [53, 73]) {
      shape(c, `M32 ${y}Q82 ${y + 7} 123 ${y - 2}Q135 ${y + 8} 121 ${y + 19}Q83 ${y + 27} 34 ${y + 19}Q24 ${y + 8} 32 ${y}Z`, '#794842', INK, 3.1);
      shape(c, `M33 ${y}Q87 ${y + 10} 124 ${y - 3}L119 ${y + 7}L90 ${y + 8}L75 ${y + 15}L62 ${y + 8}L35 ${y + 7}Z`, '#edbc63', INK, 2);
      line(c, `M37 ${y + 12}l9 3m10 1 5 1m46 -2 8 -2`, '#ab6950', 2.4);
    }
    shape(c, 'M31 52Q37 12 78 12Q115 8 128 47Q114 66 31 57Z',
      wash(c, 12, 61, '#ffce84', '#d88d56'), INK, 3.5);
    for (const [x, y] of [[49, 41], [58, 26], [74, 22], [94, 24], [108, 33]]) oval(c, x, y, 3.4, 1.6, PAPER, -.45);
    eyes(c, 94, 45, 1.05);
    line(c, 'M87 63q7-5 17-3', INK, 3);
  });
}

export function rollingBaronArt() {
  return cutout(152, 162, c => {
    shape(c, 'M44 33Q76 21 109 32Q133 57 129 114Q120 138 78 140Q36 141 26 117Q21 61 44 33Z',
      wash(c, 33, 143, '#e3a462', '#a06449', '#72483e'), INK, 4.1);
    for (const x of [46, 65, 90, 110]) {
      line(c, `M${x} 40q${(x - 78) * .45} 45 -2 88`, '#7f4c3b', 3);
      line(c, `M${x + 5} 45q${(x - 78) * .45} 31 0 65`, '#e2a876', 1.9);
    }
    for (const y of [61, 108]) {
      shape(c, `M28 ${y}q48 18 101 0l-1 11q-51 21-101 0Z`, '#768889', INK, 2.9);
      line(c, `M31 ${y + 3}q44 16 94 1`, '#d2cbbc', 2.3);
    }
    oval(c, 78, 36, 39, 12, INK); oval(c, 78, 35, 35, 9, '#bfc8b4');
    shape(c, 'M62 33l-3-13 10 5 8-12 7 12 12-7-4 14Z', '#ffc75b', INK, 2.5);
    eyes(c, 91, 86, 1.14);
  });
}

export function baronArt() {
  return cutout(152, 162, c => {
    // Scalloped, velvet-red cape and a mustard bottle's fluted nozzle crown.
    shape(
      c, 'M56 62 C28 73 36 116 8 134 Q20 145 30 138 Q37 149 48 140 Q59 151 73 143 L103 126 L99 73Z',
      wash(c, 65, 146, '#a2434c', '#742e43', '#512d3f'), INK, 3);
    line(c, 'M42 91 Q36 123 23 134 M54 105 Q49 129 43 137', '#b95a54', 2.6);
    boot(c, 58, 153, 1.2);
    boot(c, 91, 152, 1.3);
    shape(
      c,
      'M64 41 C82 29 109 39 113 61 C119 90 114 113 103 130 Q94 145 69 143 C46 143 36 128 41 113 Q52 86 48 68 Q45 50 64 41Z',
      wash(c, 35, 143, '#ef8960', '#c84e44', '#9a3c43'), INK, 3.6);
    shape(
      c, 'M60 45 Q49 65 59 86 Q62 99 51 119 Q46 134 68 142 Q42 140 41 123 Q40 116 45 106 Q52 87 48 67 Q47 54 60 45Z',
      '#a54842');
    line(c, 'M90 43 Q103 44 106 55 M108 58 L109 61', '#ffbc87', 3.4);
    shape(c, 'M52 45 L48 32 Q49 28 54 29 L60 36 L65 22 L74 32 L90 22 L86 42 Q69 51 52 45Z', '#e8a734', INK, 2.8);
    shape(c, 'M60 30 L64 19 L68 18 L73 6 Q75 4 78 7 L77 19 L81 22 L78 30Z', '#f8cd50', INK, 2.3);
    line(c, 'M52 39 Q69 44 86 35', '#ffe88b', 3.1);
    eyes(c, 85, 68, 1.45);
    // A waxed moustache and piped mustard sash are visible at gameplay size.
    shape(
      c,
      'M87 86 Q80 77 72 84 Q64 91 58 79 Q58 98 73 95 Q82 94 88 88 Q97 94 106 88 Q113 85 112 78 Q106 84 101 82 Q93 80 87 86Z',
      '#ffd250', '#855031', 2.4);
    line(c, 'M64 104 Q78 110 90 102 T110 101 M60 111 Q72 119 87 112 T107 110', '#ffcf46', 4.5);
    shape(c, 'M47 122 Q76 137 106 121 L104 133 Q76 148 43 132Z', '#533643', INK, 2);
    shape(c, 'M68 128 L82 130 L79 139 L65 137Z', '#f3ba49', INK, 2);
    shape(c, 'M40 68 Q48 59 57 62 L64 73 Q56 82 42 82 L36 79Z', '#e6aa49', INK, 2.8);
    line(c, 'M41 78 L39 84 M47 79 L45 86 M52 78 L51 84', '#f1c967', 2.8);
    mitt(c, 34, 95, 1.27);
    shape(c, 'M109 92 L126 85 L132 94 Q122 105 109 104Z', '#ab5647', INK, 2.6);
    line(c, 'M121 116 L135 64', INK, 6.5);
    line(c, 'M121 116 L135 64', '#c79149', 3.5);
    shape(
      c, 'M130 67 Q123 62 126 51 L129 44 L128 57 L132 58 L137 43 L135 59 L139 59 L145 46 L142 60 Q138 70 130 67Z',
      '#e1b96c', INK, 2);
    mitt(c, 127, 87, 1.1);
  });
}

// One three-toed cleat, drawn from the hock down. The kick turns the whole
// shape sideways instead of stretching a standing foot away from its leg.
function talon(c: Brush, x: number, y: number, size: number, angle = 0) {
  c.save(); c.translate(x, y); c.rotate(angle); c.scale(size, size);
  shape(c, 'M-5 -14 L3 -15 L4 -6 Q10 -9 18 -6 L10 -2 Q16 -3 20 0 Q16 3 5 3 Q-2 5 -10 2 Q-12 0 -8 -3 L-4 -4Z',
    '#e6a73e', INK, 2.3);
  line(c, 'M0 -10 l3 -1 M0 -7 l3 -1 M6 1 l7 -1', '#976337', 1.4);
  c.restore();
}

function crumbs(c: Brush, chips: number[][]) {
  for (const [x, y, s] of chips) {
    c.save(); c.translate(x, y); c.scale(s, s);
    shape(c, 'M-4 1 l2 -4 5 1 1 3 -5 2Z', '#b66830');
    line(c, 'M-3 0 l2 -3 3 1', '#ffcf78', 1.5);
    c.restore();
  }
}

export function chickenArt(pose: 'standing' | 'cocked' | 'kick' = 'standing') {
  return cutout(108, 116, c => {
    if (pose === 'kick') {
      talon(c, 27, 94, .80, .52);
      shape(c, 'M50 84 L64 78 L77 85 L89 76 L94 83 L79 96 Q76 99 71 95 L59 90Z', '#b87837', INK, 2.6);
      talon(c, 91, 82, .86, -1.03);
    } else if (pose === 'cocked') {
      talon(c, 34, 106, .78);
      shape(c, 'M49 89 L66 76 Q77 71 81 79 Q84 85 78 93 L74 96 L67 91 L67 85 L58 95Z', '#d69a42', INK, 2.5);
      talon(c, 73, 93, .9, .10);
    } else {
      talon(c, 34, 106, .78);
      talon(c, 58, 107, .98);
    }
    // An exposed, slanted ivory bone and ragged breaded bulb, rather than a bird's head.
    shape(c, 'M33 54 L19 27 Q9 29 8 20 Q7 12 14 10 Q19 9 22 14 Q24 5 31 7 Q41 10 36 19 L30 24 L46 47Z',
      wash(c, 7, 53, '#fff7d9', '#edd9ad', '#c9af8e'), INK, 2.8);
    line(c, 'M13 16 q2 -4 6 0 M24 21 q2 10 9 20', '#fffbea', 2.4);
    shape(c, 'M26 43 Q25 37 31 36 L36 37 L41 32 Q48 30 49 36 Q61 35 64 43 Q72 43 73 51 Q83 56 77 64 '
      + 'Q84 71 79 77 Q80 87 70 90 Q67 99 58 96 Q48 103 41 97 Q29 100 23 91 Q10 90 14 80 Q7 73 14 66 Q10 58 20 55 Q18 46 26 43Z',
      wash(c, 33, 99, '#f8ba5f', '#e99542', '#bd682f'), INK, 3);
    line(c, 'M19 66 Q14 73 21 78 M20 82 q0 5 8 7 M31 92 q4 5 11 2', '#ac592e', 3);
    crumbs(c, [[30, 46, .94], [43, 39, .7], [53, 44, .65], [23, 55, .72], [24, 75, .83], [35, 86, .8], [62, 89, .69]]);
    eyes(c, 57, 62, 1.02);
    shape(c, 'M47 78 Q55 70 71 71 Q69 81 63 83 Q55 86 47 78Z', INK);
    shape(c, 'M52 77 Q59 73 68 73 L65 77 L59 76 L57 79Z', PAPER);
    // Stubby breaded wing swept back, clear of the kicking toe.
    shape(c, 'M30 68 Q18 63 12 67 Q10 70 16 73 Q9 72 9 76 Q9 82 21 83 Q33 86 38 78Z', '#d6833b', INK, 2.4);
    line(c, 'M16 76 q6 4 13 2 M20 70 l6 2', '#ffc576', 1.8);
  });
}

export function colonelArt(airborne = false) {
  return cutout(164, 170, c => {
    // A broad kettle-blue campaign cloak; the long waxed-paper tabs spread
    // like wings when the Colonel throws himself into his bucket drop.
    const cloak = airborne
      ? 'M78 63 Q45 71 8 43 Q2 48 12 70 L6 69 Q12 88 27 98 L14 99 Q27 115 47 117 L36 123 Q60 132 81 112 Q119 112 145 90 L134 89 Q154 77 158 56 Q124 76 98 64Z'
      : 'M65 62 Q43 70 37 95 Q28 125 8 139 Q24 144 37 138 L31 147 Q55 151 73 139 L83 146 Q106 132 119 109 L109 67Z';
    shape(c, cloak, wash(c, 52, 147, '#477f85', '#32666f', '#30485a'), INK, 3.3);
    line(c, airborne ? 'M14 54 Q31 83 51 86 M20 98 l21 10 M132 79 l13 -11' : 'M47 92 Q40 124 23 137 M58 102 Q53 127 42 140', '#8fc6ad', 2.8);
    if (airborne) {
      talon(c, 53, 149, 1.1, .23); talon(c, 100, 147, 1.35, -.34);
    } else {
      talon(c, 58, 155, 1.08); talon(c, 99, 155, 1.29);
    }
    shape(c, 'M57 67 Q43 54 32 46 Q20 52 17 40 Q15 32 23 29 Q26 18 34 22 Q43 24 41 34 L73 52Z', '#f1ddb9', INK, 3.2);
    line(c, 'M22 36 q3 -6 8 -3 M35 39 l16 14', '#fff5da', 3);
    shape(c, 'M58 52 Q56 45 66 43 L74 46 Q80 41 88 47 Q100 46 105 54 Q120 55 120 66 Q131 69 126 82 '
      + 'Q138 90 131 100 Q138 110 128 117 Q130 132 116 135 Q106 148 95 142 Q84 152 71 144 Q55 149 47 139 '
      + 'Q34 138 36 127 Q25 120 31 109 Q24 97 35 90 Q29 79 41 73 Q40 61 52 60Z',
      wash(c, 43, 146, '#e7a755', '#cf813d', '#ab5c34'), INK, 3.8);
    crumbs(c, [[48, 78, 1.1], [39, 97, .8], [110, 66, .88], [118, 76, .88], [119, 115, 1.1], [61, 119, .8], [53, 129, .83]]);
    // Upturned turquoise pail as a shako, with a rolled rim, swinging handle
    // and a feather made of folded gold foil. No manufacturer's insignia.
    shape(c, 'M53 49 L50 26 Q71 15 96 19 L105 46 L114 49 Q100 59 75 59 L49 56Z',
      wash(c, 19, 59, '#78b3a9', '#478b8f', '#386b78'), INK, 3.4);
    shape(c, 'M51 27 Q65 17 96 19 L94 23 Q69 22 52 31Z', '#f1cf85', INK, 1.8);
    line(c, 'M56 38 Q57 58 77 51 Q87 47 89 34', '#273f4a', 3);
    line(c, 'M57 37 Q61 55 76 49 Q84 45 89 34', '#e1c89a', 2);
    shape(c, 'M86 38 Q88 24 85 13 L91 18 Q93 6 107 6 Q108 18 99 25 L103 24 Q97 34 86 38Z', '#f4be52', INK, 2.3);
    line(c, 'M87 37 l12 -21', '#ad733d', 1.8);
    line(c, 'M53 51 Q82 55 103 47', '#f3d18f', 3);
    eyes(c, 93, 80, 1.46);
    shape(c, 'M73 101 Q85 93 96 95 Q105 88 118 94 L113 106 Q107 115 93 111 Q81 109 73 101Z', INK);
    shape(c, 'M83 100 Q96 97 114 95 L110 100 L104 99 L101 103 L96 101 L93 104Z', PAPER);
    // Foil collar, rank chevrons and oversized oven mitts in the same palette as the cape.
    shape(c, 'M46 108 Q71 122 83 118 L97 112 L106 119 L87 131 L76 124 L63 131Z', '#eee1bb', INK, 2.4);
    shape(c, 'M65 130 l12 4 11 -5 -1 5 -10 5 -12 -4Z M65 138 l12 4 10 -5 -1 4 -9 6 -11 -5Z', '#f4cb72', '#83603e', 1.2);
    const mittX = airborne ? 134 : 124, mittY = airborne ? 63 : 110;
    c.save(); c.translate(mittX, mittY); c.rotate(airborne ? .43 : -.21);
    shape(c, 'M-11 10 Q-22 5 -20 -6 Q-18 -13 -12 -7 Q-12 -20 0 -21 Q15 -22 17 -11 L17 1 Q15 10 7 12 L6 19 L-11 18Z',
      '#6c9e99', INK, 3);
    line(c, 'M-8 -7 l15 13 M-4 -13 l16 14 M-8 4 l16 -17 M-10 12 l18 0', '#b4c7a9', 1.8);
    c.restore();
  });
}
