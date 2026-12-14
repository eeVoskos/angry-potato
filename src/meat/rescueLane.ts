import type * as THREE from 'three';
import { cookoutProps } from '../art/cookoutProps';
import { t } from '../i18n/index';
import type { BrawlLevel } from './contracts';
import { box, canvasArt, line, noise, oval, shape, wash, type Brush } from './ink';
import { PaintedLane } from './paintedLane';
import { napkin } from './picnicCloth';
import type { RescueSetting } from './rescueRoute';

// Landmarks are elevations behind the walking belt. Around each encounter
// they have their own silhouette; the ground tile never scrolls under the feet.
const palette = {
  diner:    ['#627e87','#ffe2b1','#598d8b','#e9ccaa','#af7765'],
  driveThru:['#605c90','#f6b68c','#a96d6b','#a9958b','#73666c'],
  cellar:   ['#394755','#b29c70','#705d54','#bb9a7a','#806858'],
  express:  ['#8fa6ba','#fce3a5','#5e7a70','#ca9c71','#8a644e'],
  freezer:  ['#4f768b','#d9f6ea','#8dbbc4','#c8e6e4','#91b6c1'],
  volcano:  ['#483346','#ed9365','#834f50','#bd8b74','#785756'],
} as const;
const dark = '#574852', cream = '#fff0c5', chrome = '#a6c4bd';

function plate(c: Brush, x: number, y: number, w: number, h: number, fill: string, edge = dark) {
  shape(c,`M${x+6} ${y} h${w-12} q6 0 6 6 v${h-12} q0 6 -6 6 h-${w-12} q-6 0 -6 -6 v-${h-12} q0 -6 6 -6Z`,fill,edge,3);
}

function lettering(c: Brush, word: string, x: number, y: number, size: number, color = cream, width?: number) {
  c.save(); c.translate(x,y);
  c.font = `900 ${size}px Trebuchet MS, sans-serif`;
  c.textAlign = 'center'; c.fillStyle = color; c.fillText(t(word), 0, 0, width);
  c.restore();
}

function sky(c: Brush, setting: RescueSetting) {
  const [top,horizon,far] = palette[setting];
  box(c,0,0,1440,292,wash(c,0,285,top,horizon));
  if (setting === 'express' || setting === 'driveThru' || setting === 'volcano') {
    oval(c,685,82,42,42,setting === 'volcano' ? '#ffb773' : '#ffedb8');
    for (let i = 0; i < 2; i++) {
      c.save(); c.translate(720*i,0);
      shape(c,'M0 168 Q85 136 146 143 L235 86 L305 142 Q379 107 417 132 L512 67 L566 118 Q637 148 720 168 V292 H0Z',far);
      shape(c,'M468 110 l44 -43 l29 31 l-23 -9 l-14 12 l-9 -3Z',setting === 'volcano' ? '#e79c6c' : '#e5d9bc');
      if (setting === 'volcano') {
        line(c,'M514 90 l-11 24 l16 8 l-17 19 l10 8 l-12 23','#f2aa64',4);
        for (let k=0;k<9;k++) oval(c,500+k*6,58-k*5,13+k*2,7+k,'#986966');
      } else {
        for (let k=0;k<6;k++) oval(c,58+k*105,45+(k%3)*12,24+k*3,5,'#f4e6cb95');
      }
      shape(c,'M0 206 Q100 161 183 187 T355 179 T545 186 T720 206 V292 H0Z',top);
      c.restore();
    }
  } else {
    // Window reflections, barrel-vault brickwork, or the freezer's insulated panels.
    const brick = setting === 'cellar';
    for (let y=0;y<292;y+=brick ? 29 : 86) {
      for (let x=brick && y%58 ? -47 : 0;x<1440;x+=brick ? 94 : 160) {
        box(c,x+1,y+1,brick ? 91 : 156,brick ? 26 : 82,brick ? '#8e766a48' : '#b5ddda4d');
        line(c,`M${x+2} ${y+4} h${brick ? 85 : 149}`,brick ? '#c3a78c4d' : '#d4ede47a',2);
      }
    }
    for (let x=84;x<1440;x+=320) {
      if (brick) {
        shape(c,`M${x} 220 V130 q0 -101 84 -101 q84 0 84 101 v90Z`,'#4b4c51','#a88b70',11);
        for (let k=14;k<165;k+=22) line(c,`M${x+k} 97 v104`,'#6f645b',5);
      } else if (setting === 'diner') {
        plate(c,x,38,209,110,'#a0c4c1');
        line(c,`M${x+14} 131 l75 -79 m-48 81 l74 -78 m43 72 l57 -62`,'#d6e3cf',6);
        line(c,`M${x+105} 40 v105`,chrome,7);
      } else {
        oval(c,x,80,45,45,'#608091'); oval(c,x,80,39,39,'#a6c6cd');
        for (let k=0;k<5;k++) {
          c.save(); c.translate(x,80); c.rotate(k*2*Math.PI/5);
          shape(c,'M0 -4 Q-30 -40 -8 -33 Q6 -26 7 -9Z','#7495a6'); c.restore();
        }
        oval(c,x,80,8,8,'#556e80');
      }
    }
  }
  const r = noise(923);
  for (let n=0;n<1650;n++) oval(c,r()*1440,r()*292,1+r()*2,.9,'#fff0cb12');
}

function wheel(c: Brush, x: number, y: number, r: number) {
  for (const [ratio,ink] of [[1,dark],[.74,'#899b93'],[.41,'#566267'],[.17,cream]] as const) oval(c,x,y,r*ratio,r*ratio,ink);
}
function lamp(c: Brush,x: number,y: number,color: string) {
  line(c,`M${x} 0 V${y}`,dark,3);
  shape(c,`M${x-31} ${y+18} q7 -23 31 -24 q24 2 31 24Z`,color,dark,2.5);
  oval(c,x,y+18,27,4,'#ffdf98'); oval(c,x,y+19,12,3,'#fff3c2');
}
function sign(c: Brush,x: number,y: number,text: string,color: string,w=166) {
  plate(c,x-w/2,y,w,42,color); line(c,`M${x-w/2+9} ${y+5} h${w-20}`,cream,2);
  lettering(c, text, x, y + 29, 23, cream, w - 16);
}
function crate(c: Brush,x: number,y: number,w=64,h=49,ice=false) {
  plate(c,x,y,w,h,ice ? '#a0cacf' : '#b48a66');
  line(c,`M${x+5} ${y+5} l${w-12} ${h-11} M${x+6} ${y+h-6} l${w-13} -${h-13}`,ice ? '#d9eeea' : '#dfb58a',5);
  for (const dx of [6,w-6]) for (const dy of [7,h-7]) oval(c,x+dx,y+dy,1.6,1.6,dark);
}
function kettle(c: Brush,x: number,y: number,r: number) {
  shape(c,`M${x-r} ${y} q0 ${r*1.38} ${r} ${r*1.34} q${r} 0 ${r} -${r*1.34}Z`,wash(c,y,y+r*1.34,'#d6a37a','#925e52'),dark,4);
  oval(c,x,y,r+4,r*.21,'#583f3f'); oval(c,x,y-1,r-3,r*.16,'#d88751');
  for (let i=-1;i<=1;i++) {
    oval(c,x+i*r*.45,y-3-Math.abs(i)*3,7,3,'#f7bc76');
    line(c,`M${x+i*r*.44} ${y-13} q-13 -12 0 -23 t1 -20`,'#f4e6c398',3);
  }
  line(c,`M${x-r+11} ${y+13} q5 34 20 42`,'#edc290',3);
}

function diner(c: Brush,i: number) {
  for (const x of [-186,-85,16,117]) {
    plate(c,x,181,86,66,'#c56559'); line(c,`M${x+8} 192 h67`, '#f4b592',3);
    for (let k=15;k<82;k+=19) line(c,`M${x+k} 203 v30`,'#a65750',2);
  }
  plate(c,-197,228,395,45,'#91ae9e'); plate(c,-202,222,405,13,cream);
  for (const x of [-150,-40,70,163]) {
    line(c,`M${x} 244 v27`,dark,9); oval(c,x,271,14,3,chrome);
    oval(c,x,243,20,6,'#9a4945'); oval(c,x,240,20,5,'#e48870');
  }
  lamp(c,-105,59,'#dc7764'); lamp(c,124,42,'#75a59a');
  if (i===0) {
    line(c,'M-133 119 L134 112',dark,5);
    for (let k=0;k<6;k++) {
      const x=-120+k*43;
      shape(c,`M${x} 114 l29 -1 l-1 43 l-9 -3 l-7 3 l-12 -4Z`,cream,'#aa8a72',2);
      line(c,`M${x+5} 125 h18 m-17 7 h14 m-13 7 h10`,'#bd8066',2);
    }
  } else if (i===1) {
    plate(c,-51,95,101,119,'#dbb28b'); plate(c,-43,106,84,68,'#876c66');
    for (const x of [-26,0,26]) { box(c,x-6,132,12,58,chrome); oval(c,x,126,11,11,'#e18871'); }
  } else if (i===2) {
    for (let k=0;k<11;k++) { oval(c,-38,216-k*4,60,10,'#91aea9'); oval(c,-38,213-k*4,59,9,'#f6ebc9'); }
    sign(c,103,134,'PASS','#517e7b',101);
  } else {
    shape(c,'M-118 164 l34 -32 h177 l35 32Z',chrome,dark,4);
    plate(c,-105,181,210,40,'#647474');
    for (let k=0;k<8;k++) line(c,`M${-94+k*24} 194 l13 -9`,dark,4);
    sign(c,0,79,'FLAT TOP','#aa5149');
  }
}

function car(c: Brush,x: number,y: number,body: string) {
  c.save(); c.translate(x,y);
  shape(c,'M-89 -15 l15 -20 l38 -6 l24 -29 h52 l30 29 l27 7 l7 26 l-11 9 h-173Z',body,dark,4);
  shape(c,'M-26 -42 l20 -23 h43 l21 23Z','#a6cbc5',dark,3);
  line(c,'M18 -62 v20 M-76 -17 h153',cream,3);
  wheel(c,-52,0,16); wheel(c,55,0,16); c.restore();
}
function driveThru(c: Brush,i: number) {
  car(c,-142,251,i%2 ? '#9cb4a3' : '#ce846a');
  line(c,'M-105 203 V120 M106 203 V120',dark,7);
  shape(c,'M-141 119 l29 -23 h230 l26 23 l-10 10 h-267Z','#cc6957',dark,3);
  for (let x=-127;x<130;x+=28) line(c,`M${x} 118 l19 -18`,cream,7);
  if (i<2) {
    plate(c,-41,141,104,117,'#4c676b'); plate(c,-34,148,90,83,'#eac58c');
    if (!i) for(let y=158;y<=218;y+=10) line(c,`M-23 ${y} h67`,'#5e696b',4);
    else { lettering(c,'MENU',10,168,17,dark); for (let k=0;k<4;k++) line(c,`M-20 ${177+12*k} h${55-k*6}`,dark,2); }
  } else {
    plate(c,-98,134,195,129,'#e1b48e'); plate(c,-77,149,151,69,'#596366');
    if (i===2) { box(c,-70,206,135,8,chrome); sign(c,0,51,'PICK UP','#799a83'); }
    else { for(let x=-67;x<80;x+=23) line(c,`M${x} 151 v65`,chrome,6); sign(c,0,51,'LIFT  ↓','#845b65'); }
  }
}

function cellar(c: Brush,i: number) {
  line(c,'M-204 109 h91 q18 0 18 18 v33 h206 v75','#704e43',11);
  line(c,'M-204 106 h91 q21 0 21 18 v32 h206','#c99566',4);
  if (i===0) {
    for (const y of [131,205]) {
      plate(c,-142,y+35,278,11,'#976d52');
      for(let k=0;k<7;k++) {
        const x=-133+k*39; plate(c,x,y,29,35,k%2 ? '#97ad86' : '#bd937c');
        box(c,x,y-3,29,6,'#d7b17c'); box(c,x+4,y+11,21,10,cream);
      }
    }
  } else if (i===1) {
    kettle(c,-51,177,61); kettle(c,86,195,44);
  } else if (i===2) {
    line(c,'M-116 107 h233',dark,8);
    for(let k=0;k<6;k++) {
      const x=-97+k*37;
      line(c,`M${x} 108 l-12 ${50+k%2*21}`,chrome,5);
      oval(c,x-14,164+k%2*21,12,16,'#ac8769',.4);
    }
    kettle(c,98,225,34);
  } else {
    plate(c,-98,106,178,149,'#6f6260');
    for(let x=-78;x<75;x+=24) line(c,`M${x} 119 v124`,'#40474c',9);
    wheel(c,92,194,29); crate(c,-169,215);
  }
}

function train(c: Brush,i: number) {
  for(const x of [-123,121]) wheel(c,x,250,30);
  plate(c,-188,203,377,45,'#566466'); line(c,'M-170 235 h338','#be9771',5);
  if (i===0 || i===1 || i===4) {
    plate(c,-142,81,282,130,i===1 ? '#997062' : '#57736e');
    plate(c,-157,68,315,19,'#4e5356');
    for(const x of [-118,-39,40]) { plate(c,x,99,64,64,'#b6cebd'); line(c,`M${x+7} 149 l36 -40`,cream,3); }
    sign(c,0,170,['BRAKE VAN','DINING CAR','','','ENGINE'][i],'#4d635f');
    if (i===4) { shape(c,'M144 202 v-79 h28 l-3 -53 h34 l-8 55 v77Z','#515553',dark,3); oval(c,184,67,24,5,chrome); }
  } else {
    plate(c,-153,158,305,57,'#9f795c');
    for(let x=-139;x<150;x+=38) line(c,`M${x} 162 v48`,'#c4a680',4);
    if (i===2) {
      for(let n=0;n<11;n++) { oval(c,-123+n*24,148+(n%2)*3,19,12,dark); oval(c,-123+n*24,146+(n%2)*3,17,10,'#cc8963'); }
    } else shape(c,'M-143 156 l36 -23 l22 6 l20 -26 l31 11 l20 -38 l37 18 l14 -9 l46 33 l19 -9 l40 36Z','#494a4c',dark,4);
  }
}

function freezer(c: Brush,i: number) {
  if (i===0) {
    plate(c,-124,80,248,178,'#607c91');
    for(let x=-111;x<110;x+=31) {
      shape(c,`M${x} 91 h29 l4 146 l-17 12 l-12 -7Z`,'#a9dedccc','#739da9',2);
      line(c,`M${x+6} 98 l2 100`,'#d6f0e9',3);
    }
  } else if (i===1) {
    for(let k=0;k<5;k++) crate(c,-147+k*58,206,59,51,true);
    for(let k=0;k<3;k++) crate(c,-92+k*60,153,59,52,true);
  } else if (i===2) {
    plate(c,-130,109,260,133,'#87a1ac');
    for(const x of [-66,66]) {
      wheel(c,x,169,46);
      for(let a=0;a<4;a++) { c.save(); c.translate(x,169); c.rotate(a*Math.PI/2+.24); oval(c,0,-16,9,21,'#c0d8d5',.4); c.restore(); }
    }
    for(let x=-125;x<124;x+=21) shape(c,`M${x} 104 l7 27 l7 -27Z`,'#e1f4ec');
  } else {
    plate(c,-102,97,204,145,'#728f9f');
    for(let y=112;y<233;y+=14) line(c,`M-95 ${y} h191`,chrome,4);
    sign(c,0,56,'DISPATCH','#547a85');
    crate(c,105,207,67,51,true);
  }
}

function steakhouse(c: Brush,i: number) {
  const arch = 'M-146 260 V153 Q-148 38 -7 24 Q132 33 143 149 V260Z';
  shape(c,arch,i===1 ? '#55464b' : '#714d4b',dark,6);
  shape(c,'M-115 261 V153 Q-109 65 -6 53 Q96 60 112 153 V262Z',wash(c,54,257,'#52404a','#c97655','#f5ae62'),dark,4);
  for(let k=0;k<7;k++) {
    const a=Math.PI + k*Math.PI/6;
    line(c,`M${132*Math.cos(a)} ${152+121*Math.sin(a)} l${-21*Math.cos(a)} ${-22*Math.sin(a)}`,'#bb8265',4);
  }
  if (i===0) sign(c,0,132,'STEAKHOUSE','#6b4e4c',194);
  if (i===1) { crate(c,-150,198,106,60); crate(c,-112,146,82,52); crate(c,55,205,91,53); }
  if (i===2) {
    for(let k=0;k<3;k++) {
      const x=-105+k*100; kettle(c,x,201,37);
      for(let t=0;t<4;t++) line(c,`M${x-25+t*13} 198 l13 7`,dark,3);
    }
  }
  if (i===3) {
    plate(c,-129,219,260,40,'#594c4c');
    const props = cookoutProps();
    c.drawImage(props.boxBack,-74,132,148,92); c.drawImage(props.boxFront,-74,132,148,92);
    napkin(c,-38,188,-.25);
  }
}

const landmarks = { diner,driveThru,cellar,express:train,freezer,volcano:steakhouse };
function panorama(c: Brush, setting: RescueSetting, level: BrawlLevel, width: number) {
  const [, , far] = palette[setting];
  box(c,0,256,width,30,far);
  for(let x=0;x<width;x+=86) {
    line(c,`M${x} 259 l8 24 M${x+13} 262 h58`, '#f2c99870',2);
    if (setting === 'express') { box(c,x,258,62,8,'#5a5551'); line(c,`M${x} 270 h88`,chrome,4); }
  }
  level.encounters.forEach((fight,i) => {
    const x = 485+(fight.stop-960)*.84;
    c.save(); c.translate(x,0); landmarks[setting](c,i); c.restore();
    napkin(c,x+182,230,i%2 ? .25 : -.16);
    if (i<level.encounters.length-1) napkin(c,x+412,256,.16);
  });
}
function floor(c: Brush,setting: RescueSetting) {
  const [, , , light,shade] = palette[setting];
  box(c,0,0,960,261,wash(c,0,261,shade,light,light,shade));
  const r=noise(154);
  if (setting==='diner') {
    let top=0;
    for(let row=0;top<261;row++) {
      const h=18+row*4;
      for(let col=0;col<12;col++) box(c,col*80,top,79,h-1,(row+col)%2 ? '#dbba9f' : '#a5b6a7');
      top+=h;
    }
  } else if (setting==='express') {
    for(let y=4;y<261;y+=29) {
      line(c,`M0 ${y} H960`,shade,3);
      for(let x=22;x<960;x+=160) {
        oval(c,x,y+6,2,2,dark); line(c,`M${x+10} ${y+16} q53 -4 98 -1`,shade,1.4);
      }
    }
  } else if (setting==='freezer') {
    for(let k=0;k<40;k++) {
      const x=r()*960,y=r()*258;
      line(c,`M${x} ${y} l31 -7 l-8 5 l41 -4`,'#edfff298',1.6);
    }
  } else if (setting==='driveThru') {
    for(let x=30;x<960;x+=160) box(c,x,82,86,5,'#ead59e');
    for (const y of [14,21]) box(c,0,y,960,3,'#d8ba7c');
  } else {
    for(let y=12;y<261;y+=48) {
      line(c,`M0 ${y} H960`,shade,2);
      for(let x=(y%96===12 ? 0 : 60);x<960;x+=120) line(c,`M${x} ${y} l-6 47`,shade,2);
    }
  }
  for(let k=0;k<2400;k++) box(c,r()*960,r()*261,1+r()*2,1,k%3 ? '#fff0c723' : '#48425219');
  box(c,0,251,960,10,shade);
}

export function servingRoom() {
  return canvasArt(800,450,c => {
    sky(c,'volcano');
    c.save(); c.translate(545,13); steakhouse(c,0); c.restore();
    c.translate(0,270); floor(c,'volcano');
  });
}

export class RescueLane extends PaintedLane {
  constructor(camera: THREE.Camera, scene: THREE.Scene, level: BrawlLevel, setting: RescueSetting) {
    const width = Math.ceil(level.encounters.at(-1)!.stop*.84+960);
    super(camera, scene, {
      sky: c => sky(c, setting),
      panorama: c => panorama(c, setting, level, width),
      width,
      deck: c => floor(c, setting),
      skyDrift: setting === 'express' ? 65 : 0,
    });
  }
}
