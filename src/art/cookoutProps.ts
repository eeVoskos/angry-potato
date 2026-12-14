import { canvasArt, line, noise, oval, shape, wash } from '../meat/ink';
import { gingham, napkin } from '../meat/picnicCloth';

/** Painted at twice camera resolution; all positions remain in deck units. */
function paintCookoutProps() {
  const umber = '#513727';
  const table = canvasArt(262, 158, c => {
    for (const [x, slope] of [[36, -15], [202, 24], [59, 30], [192, -28]]) {
      shape(c, `M${x} 79 l12 -1 l${slope} 70 l-9 2Z`, '#ac7552', umber, 3);
      line(c, `M${x + 4} 93 l${slope * .72} 49`, '#d29862', 2);
    }
    shape(c, 'M8 79 L220 70 L252 79 L250 89 L18 102Z', '#a76d4a', umber, 3);
    gingham(c, 'M8 78 L220 68 L251 79 L246 94 Q237 100 221 96 L198 100 Q181 105 162 100 L93 108 Q76 113 58 108 L20 113Z', 4, 66, 250, 49);
    line(c, 'M22 94 L241 82', '#9a4e4080', 2);
    for (const [x, y] of [[69, 77], [192, 74]]) {
      oval(c, x + 2, y + 2, 28, 6, '#a76e51');
      oval(c, x, y, 28, 6, '#f6e4b9'); oval(c, x, y - 1, 19, 3, '#c39f77');
      oval(c, x, y - 1.5, 17, 2, '#fff3cd');
    }
    // Lemon cordial catches the sunlight above a wicker hamper.
    shape(c, 'M20 43 Q19 37 25 36 L28 27 L40 27 L41 37 Q49 39 48 44 L46 73 Q35 80 19 74Z',
      wash(c, 37, 75, '#dfebc9', '#eabd59', '#d99a43'), umber, 2.5);
    line(c, 'M27 48 l-1 18 M30 29 l8 -1', '#fff4cf', 2.5);
    shape(c, 'M25 24 l16 -1 l1 6 l-17 1Z', '#d86953', umber, 2);
    line(c, 'M107 54 Q105 19 129 17 Q154 14 160 51', umber, 8);
    line(c, 'M107 54 Q105 19 129 17 Q154 14 160 51', '#d69558', 4);
    shape(c, 'M91 48 L168 42 L175 47 L165 75 Q133 83 102 78Z',
      wash(c, 44, 79, '#f1c27b', '#b87c50'), umber, 3);
    for (let x = 103; x <= 160; x += 11) line(c, `M${x} 53 l5 22`, '#996646', 2);
    line(c, 'M94 54 L170 47 M101 64 L167 56 M104 72 L166 65', '#8d6043', 2.7);
    line(c, 'M96 52 L167 46 M103 62 L164 55', '#ffe0a1', 2);
    gingham(c, 'M89 45 Q113 49 132 44 L152 42 L148 53 Q140 61 131 58 L122 65 L116 58 Q102 62 92 55Z', 88, 40, 67, 25);
  }, 2);

  // Hinge, compartment and lid stay behind Mama; the rolled front rim then
  // conceals her boots. The corrugated side gusset is where Steak grips it.
  const boxBack = canvasArt(218, 132, c => {
    c.translate(111, 120);
    shape(c, 'M-82 -53 L-91 -97 Q-93 -110 -82 -111 L56 -116 Q65 -117 68 -109 L82 -69 L88 -58Z',
      wash(c, -115, -55, '#fff1c8', '#e3bb85', '#ba875e'), umber, 4);
    shape(c, 'M-78 -98 Q-79 -104 -71 -104 L53 -109 L66 -74 L-66 -68Z', '#edc994', '#b28a5f', 2.4);
    line(c, 'M-73 -97 L49 -102 L61 -76 M-80 -60 L76 -67', '#fff2c5', 3);
    shape(c, 'M-86 -57 L73 -65 L96 -51 L72 -21 L-79 -17 L-102 -42Z',
      '#b88b62', umber, 4);
    gingham(c, 'M-93 -44 Q-74 -55 -65 -51 L31 -59 Q57 -62 82 -53 L72 -26 L-78 -22Z',
      -97, -61, 183, 44);
  }, 2);
  const boxFront = canvasArt(218, 132, c => {
    c.translate(111, 120);
    const front = 'M-102 -42 L70 -52 L96 -57 L83 -9 L65 -1 L-82 4Z';
    shape(c, front, wash(c, -54, 4, '#ffdf9e', '#e9b97e', '#d69a66'), umber, 4);
    c.save(); c.clip(new Path2D(front));
    const random = noise(611);
    for (let i = 0; i < 310; i++) {
      const x = -97 + random() * 191, y = -52 + random() * 56;
      line(c, `M${x} ${y} l${.4 + random() * 1.4} -.3`, i % 3 ? '#9d674431' : '#ffe9ad99', .75);
    }
    c.restore();
    shape(c, 'M67 -48 L95 -56 L83 -10 L65 -2Z', '#ce935e', '#906240', 2);
    line(c, 'M72 -43 L87 -48 L78 -14Z M-79 -32 L-75 -8 M-79 0 L59 -5', '#b17b4d', 2);
    shape(c, 'M-102 -42 L68 -52 L97 -58 L97 -52 L68 -45 L-100 -35Z', '#fff0c6', umber, 2.5);
    // A red cookhouse seal with crossed fork and spatula, printed into the kraft.
    c.rotate(-.055);
    oval(c, -10, -22, 22, 16, '#974f3f'); oval(c, -10, -22, 19, 13.5, '#f4cf90');
    oval(c, -10, -22, 17, 11.7, '#a9513e');
    line(c, 'M-20 -15 l16 -13 M-18 -29 l17 14 M-19 -30 l-3 3 l5 5 l4 -3Z M-7 -27 l4 3 l5 -4 M-5 -26 l4 -4',
      '#ffdf9d', 1.8);
    line(c, 'M-61 -22 l19 -1 M-55 -18 l9 -.5 M21 -25 l20 -.5 M26 -21 h9', '#b27a51', 1.7);
  }, 2);

  const cloth = canvasArt(64, 60, c => {
    c.translate(32, 11); c.scale(1.35, 1.35);
    napkin(c, 0, 0, 0);
    line(c, 'M-14 24 Q-6 20 -1 25 M4 22 l7 -2 M-15 5 q3 -3 6 -1', '#fff8e2', 1);
  }, 2);
  return { table, boxBack, boxFront, cloth };
}

let props: ReturnType<typeof paintCookoutProps> | undefined;
export const cookoutProps = () => props ??= paintCookoutProps();
