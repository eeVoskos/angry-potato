import { createMamaPotatoTexture } from '../art/cookoutCast';
import { cookoutProps } from '../art/cookoutProps';
import { familyTexture } from '../art/familyCast';
import type { HeroId } from '../data/heroes';
import { FilmStrip } from '../ui/filmStrip';
import { oval, type Brush } from './ink';
import { servingRoom } from './rescueLane';

function progress(t: number, start: number, length: number) {
  const p = Math.max(0,Math.min(1,(t-start)/length));
  return p*p*(3-2*p);
}
function sticker(c: Brush, image: CanvasImageSource, x: number, foot: number, size: number, tilt=0) {
  c.save(); c.translate(x,foot); c.rotate(tilt);
  c.drawImage(image,-size/2,-size*.95,size,size); c.restore();
}

/** A silent visual answer to the opening, played over the victory fanfare.
 * The save is already written; the reunion is always safe to skip. */
export class RescueFilm {
  private readonly canvas = document.createElement('canvas');
  private readonly strip: FilmStrip;
  private readonly kitchen = servingRoom();
  private readonly pool = new Image();
  private readonly props = cookoutProps();
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(host: HTMLElement, private readonly party: HeroId[]) {
    this.canvas.width = 1280; this.canvas.height = 720;
    this.canvas.style.cssText = 'display:block;width:100%;height:100%;min-height:0;object-fit:contain';
    this.pool.src = './art/arenas/waterpark.jpg';
    this.strip = new FilmStrip(host,'Mama springs out of the takeaway carton. Back at the pool she sets her last checkered napkin on the table for the party.',this.canvas,6.2);
    this.draw(0);
  }

  update(dt: number, skip: boolean) {
    if (this.strip.advance(dt,skip)) return true;
    const time = this.strip.time;
    this.draw(this.reduced ? time < 1.3 ? .8 : time < 3.2 ? 2.55 : 5.5 : time);
    return false;
  }
  close() { this.strip.close(); }

  private draw(t: number) {
    const c = this.canvas.getContext('2d')!;
    c.setTransform(1.6,0,0,1.6,0,0);
    const picnic = t >= 3.2;
    c.drawImage(this.kitchen,0,0);
    if (picnic && this.pool.complete && this.pool.naturalWidth) c.drawImage(this.pool,0,0,800,450);
    const open = progress(t,.92,.48), leap = progress(t,1.35,1.12), settle = progress(t,2.48,.53);
    const mamaX = picnic ? 545 : 545-118*leap-24*settle;
    const floor = picnic ? 370 : 379;
    if (!picnic) {
      oval(c,538,388,99,8,'#49394750');
      // Use the hinged lid here rather than the opening film's permanently
      // upright lid. The liner and back edge of the same carton sit below it.
      const back = this.props.boxBack, scale = back.width/218;
      c.drawImage(back,0,67*scale,back.width,65*scale,434,323,218,65);
      const edge = 22 - open*94 + (1-open)*2*Math.sin(t*26);
      c.save(); c.translate(539,319);
      c.fillStyle='#e4ba83'; c.strokeStyle='#674739'; c.lineWidth=4;
      c.beginPath(); c.moveTo(-84,2); c.lineTo(-98,edge+6); c.quadraticCurveTo(-99,edge,-89,edge-1);
      c.lineTo(79,edge-8); c.lineTo(91,edge-4); c.lineTo(81,-7); c.closePath(); c.fill(); c.stroke();
      c.restore();
    }
    // The party watches the carton wobble, then runs up to meet her.
    for (const [i, hero] of this.party.entries()) {
      const size = picnic ? 140 : 144;
      const x = picnic ? 122+i*99 : 53+i*63 + 100*progress(t,0,.85) + 50*settle;
      const feet = floor + (i%2)*13;
      oval(c,x,feet+3,31,5,'#64484b50');
      sticker(c,familyTexture(hero,t<1.35 ? 'grumpy' : 'happy').image,x,feet,size,
        picnic ? .05*Math.sin(t*5+i) : -.09*Math.sin(t*9+i)*(1-open));
    }
    if (picnic) c.drawImage(this.props.table,317,226,290,175);
    if (picnic || open>.05) {
      const height = picnic ? floor : floor + 112*(1-open) - 88*Math.sin(leap*Math.PI);
      c.save();
      if (!picnic) { c.beginPath(); c.rect(0,0,800,385); c.clip(); }
      sticker(c,createMamaPotatoTexture(picnic || leap>.65 ? 'welcome' : 'release').image,mamaX,height,195);
      c.restore();
      const lay = picnic ? progress(t,4.3,1.1) : 0;
      c.save(); c.translate(mamaX-68-45*lay,height-66+8*lay);
      c.rotate((1-lay)*(-.28+.18*Math.sin(t*9))); c.scale(1+.35*lay,1-.72*lay);
      c.drawImage(this.props.cloth,-4,-7,47,42); c.restore();
    }
    if (!picnic) {
      c.drawImage(this.props.boxFront,434,256,218,132);
    }
    const fade = Math.max(0,1-Math.abs(t-3.2)/.20);
    if (fade) { c.fillStyle=`rgba(255,237,189,${fade})`; c.fillRect(0,0,800,450); }
  }
}
