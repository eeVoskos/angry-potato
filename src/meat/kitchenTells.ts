import { canvasArt, line, oval, shape, type Brush } from './ink';
import { kitchenRoute, MOVES, type KitchenPoint, type MarkedAttack } from './kitchenMoves';

/** Paint the union of successive contact ellipses in normalized footprint
 * coordinates. An oblique skating lane has rounded ends just like a rail charge. */
export function paintKitchenMark(canvas: HTMLCanvasElement, mark: MarkedAttack) {
  const {motion,rx,rz} = MOVES[mark.move];
  const traveling = motion === 'dash' || motion === 'skate';
  const route = traveling ? kitchenRoute(mark) : [{ x: mark.toX, z: mark.toZ }];
  return paintKitchenRoute(canvas, route, rx, rz);
}

export function paintKitchenRoute(canvas: HTMLCanvasElement, route: readonly KitchenPoint[], rx: number, rz: number,
  palette: 'danger' | 'frost' = 'danger') {
  const traveling = route.length > 1;
  const xs = route.map(p => p.x), zs = route.map(p => p.z);
  const left = Math.min(...xs), right = Math.max(...xs), rear = Math.min(...zs), front = Math.max(...zs);
  const x = (left + right)/2, z = (rear + front)/2;
  const width = right - left + 2*rx, depth = front - rear + 2*rz;
  const c = canvas.getContext('2d')!;
  c.resetTransform(); c.clearRect(0,0,canvas.width,canvas.height);
  c.translate(canvas.width/2,canvas.height/2);
  c.scale(canvas.width*rx/width,canvas.height*rz/depth);
  c.lineCap = c.lineJoin = 'round';
  const colors = palette === 'frost' ? ['#285b7d', '#e1fffb', '#3d95ae'] : ['#773b42', '#fff4c2', '#d66b45'];
  for (const [i, radius] of [1, .93, .84].entries()) {
    const color = colors[i];
    c.beginPath();
    c.moveTo((route[0].x-x)/rx, (route[0].z-z)/rz);
    for (const p of route.slice(1)) c.lineTo((p.x-x)/rx, (p.z-z)/rz);
    c.lineWidth = 2*radius; c.strokeStyle = color; c.stroke();
    // A zero-length stroke need not paint a cap on every Canvas backend.
    if (!traveling || width === 2*rx && depth === 2*rz) oval(c,0,0,radius,radius,color);
  }
  c.strokeStyle = colors[1]; c.lineWidth = .08;
  c.beginPath();
  if (traveling) {
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      c.save();
      c.translate(((a.x+b.x)/2-x)/rx, ((a.z+b.z)/2-z)/rz);
      c.rotate(Math.atan2((b.z-a.z)/rz,(b.x-a.x)/rx));
      c.moveTo(-.22,-.36); c.lineTo(.23,0); c.lineTo(-.22,.36);
      c.restore();
    }
  } else { c.moveTo(-.3,0); c.lineTo(.3,0); c.moveTo(0,-.3); c.lineTo(0,.3); }
  c.stroke();
  return { x, z, width, depth };
}

export function kitchenProjectile(move: MarkedAttack['move']) {
  return canvasArt(48,48,c => {
    if (move === 'fryVolley' || move === 'pepperGap') {
      drawKitchenProp(c, move === 'fryVolley' ? 'fries' : 'peppercorn');
      return;
    }
    if (move === 'corn' || move === 'fries' || move === 'ticket' || move === 'peppercorn' || move === 'frost' || move === 'ember') {
      drawKitchenProp(c, move);
      return;
    }
    if (move === 'pea') {
      shape(c, 'M8 24Q8 8 25 8Q42 10 41 26Q38 42 23 41Q8 40 8 24Z', '#8aac55', '#435f42', 3);
      oval(c,20,18,5,3,'#e1d884',-.4);
      return;
    }
    if (move === 'cinder') {
      shape(c,'M6 26 L10 12 L25 6 L39 14 L43 29 L31 40 L16 38Z','#684247','#432f3e',3);
      shape(c,'M10 14 L24 9 L33 15 L18 21Z','#88635b');
      shape(c,'M16 36 l6 -11 l-3 -6 l9 -6 l-4 8 l4 5 l-9 9Z','#ffac51');
      oval(c,31,29,4,2,'#eb7744',-.5);
      return;
    }
    shape(c,'M7 27 Q3 20 10 18 Q14 8 23 13 Q31 6 37 15 Q46 20 39 29 Q39 37 28 37 Q18 43 11 34Z',
      '#d97e43','#593842',2.6);
    oval(c,18,19,5,3,'#ffdda1',-.4); oval(c,30,29,3,2,'#864a36');
  },2);
}

export function drawKitchenProp(c: Brush, prop: 'corn' | 'fries' | 'ticket' | 'peppercorn' | 'plate' | 'frost' | 'ember') {
  const ink = '#573a43';
  switch (prop) {
    case 'corn':
      shape(c, 'M9 31Q4 19 18 9Q34 4 41 20Q46 32 28 38Q16 42 9 31Z', '#f5c879', ink, 3);
      line(c, 'M16 29Q10 21 22 15M26 31L33 23M22 23L27 20', '#fff0b9', 3);
      break;
    case 'fries':
      shape(c, 'M10 37L4 9L12 6L19 31L17 11L27 7L29 28L35 11L43 14L33 37Z', '#fac66d', ink, 3);
      break;
    case 'ticket':
      shape(c, 'M6 13L34 7Q34 14 42 14L44 30Q37 29 37 37L10 42Q10 35 4 34Z', '#fce3a3', ink, 3);
      line(c, 'M13 19l21-5m-20 11 15-3m-14 8 18-4', '#b47157', 2);
      break;
    case 'peppercorn':
      for (const [x, y] of [[15, 28], [31, 27], [24, 14]]) {
        oval(c, x, y, 10, 9, ink, .3);
        oval(c, x, y, 8, 7, '#6f4951', .3);
        oval(c, x-2, y-2, 3, 2, '#b27d68');
      }
      break;
    case 'frost':
      shape(c, 'M5 26L12 12L27 8L42 20L36 35L18 40Z', '#99d3df', ink, 3);
      line(c, 'M8 26L19 25L28 10M19 25L18 37M19 25L40 21', '#e7fff1', 2.5);
      break;
    case 'plate':
      oval(c, 24, 25, 22, 11, ink, -.3);
      oval(c, 24, 25, 19, 8, '#fdf1ce', -.3);
      oval(c, 24, 24, 13, 5, '#9ab5b4', -.3);
      break;
    case 'ember':
      shape(c, 'M9 30Q6 23 19 13L23 5Q31 12 29 20L37 15Q47 31 32 40Q17 45 9 30Z', '#e77d54', ink, 3);
      shape(c, 'M16 28L26 17L28 26L34 24Q38 32 25 36Z', '#ffe18c');
      break;
  }
}
