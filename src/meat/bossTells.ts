import type { Group, Texture } from 'three';
import type { VfxSystem } from '../game/vfxSystem';
import { disposeMeshes, HEIGHT_PIXELS, LANE_PIXELS, PIXELS, plane, texture, worldZ } from './chapterScene';
import type { MeatView } from './contracts';
import { canvasArt, INK, line, oval, PAPER, shape } from './ink';
import {
  betweenKitchenPoints, CRACKS_TRACE_END, dockBumpers, MOVES, SPOON_SWEEP, STEAM_SWITCH_BEAT,
  type KitchenPoint, type MarkedAttack,
} from './kitchenMoves';
import { drawKitchenProp, paintKitchenRoute } from './kitchenTells';
import { PEPPER_SWEEP, SKATE_TRACE_END } from './kitchenCrews';
import { comicEquipment } from '../art/equipmentArt';

type Sticker = ReturnType<typeof plane>;
type Prop = 'bumper' | 'plates' | 'plate' | 'fries' | 'peppercorn' | 'spoon' | 'switch' | 'fork' | 'trace' | 'crack' | 1 | 2 | 3;

function propArt(kind: Prop) {
  if (kind === 'fork' || kind === 'spoon') {
    const tool = comicEquipment(kind);
    if (tool) return canvasArt(72, 72, c => {
      // Turn the held weapon end down into the marked sweep or stuck pose.
      c.translate(38, 28);
      c.rotate(2.5);
      c.drawImage(tool, -41, -41, 82, 82);
    });
  }
  return canvasArt(72, 72, c => {
    switch (kind) {
      case 'bumper':
        shape(c, 'M5 55L16 18L56 18L67 55L57 63H15Z', '#b27952', INK, 4);
        shape(c, 'M11 46L18 23H55L63 46Z', '#ecad59', INK, 2);
        line(c, 'M14 41L29 24M29 45L47 24M47 45L57 33', '#753b3d', 5);
        line(c, 'M15 56H58', '#f0b978', 2);
        break;
      case 'plates':
      case 'plate': {
        const base = kind === 'plate' ? 37 : 53;
        for (let i = 0; i < (kind === 'plate' ? 1 : 5); i++) {
          c.save();
          c.translate(12 + i * 2, base - 12 - i * 8);
          c.rotate(i * .065);
          drawKitchenProp(c, 'plate');
          c.restore();
        }
        break;
      }
      case 'fries':
      case 'peppercorn':
        c.translate(12, 12);
        drawKitchenProp(c, kind);
        break;
      case 'fork':
        line(c, 'M17 7Q27 16 47 47L52 56M40 55L47 65L62 54L54 44M46 49L54 60', INK, 8);
        line(c, 'M16 7Q27 19 47 47L52 56M40 55L47 65L62 54L54 44M46 49L54 60', '#e8c4a3', 4);
        break;
      case 'spoon':
        line(c, 'M14 7Q27 24 44 51', INK, 11);
        line(c, 'M14 7Q27 24 44 51', '#dfab72', 5);
        oval(c, 48, 54, 14, 18, INK, -.58);
        oval(c, 47, 52, 10, 14, '#deae7c', -.58);
        oval(c, 45, 49, 5, 8, '#9d6350', -.58);
        break;
      case 'switch':
        shape(c, 'M17 65L21 51H49L56 65Z', '#697d80', INK, 4);
        line(c, 'M34 56L44 21', INK, 11);
        line(c, 'M34 56L44 21', '#d6a76a', 5);
        oval(c, 45, 19, 12, 10, INK);
        oval(c, 45, 18, 8, 7, '#fa8658');
        oval(c, 42, 15, 4, 2, PAPER);
        break;
      case 'crack':
        line(c, 'M1 38L12 32L22 46L33 26L45 42L56 29L71 38M22 46L19 63M45 42L51 56M33 26L38 13',
          '#264761', 7);
        line(c, 'M1 38L12 32L22 46L33 26L45 42L56 29L71 38M22 46L19 63M45 42L51 56M33 26L38 13',
          '#e3fffe', 3);
        break;
      case 'trace':
        line(c, 'M2 29H70M2 43H70', '#236d88', 6);
        line(c, 'M2 28H70M2 42H70', '#d6ffff', 2.5);
        break;
      default:
        oval(c, 36, 36, 29, 29, INK);
        oval(c, 36, 35, 24, 24, '#fff1c5');
        c.fillStyle = '#773b42';
        c.font = 'bold 39px sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(String(kind), 36, 38);
    }
  }, 2);
}

/** The authored warning, its moving front and its props share simulation coordinates. */
export class BossTells {
  private readonly textures = new Map<Prop, Texture>();
  private readonly lines: Sticker[] = [];
  private readonly numbers: Sticker[] = [];
  private readonly props: Sticker[] = [];
  private readonly bumpers: Sticker[] = [];
  private readonly fractures: Sticker[] = [];
  private current?: MarkedAttack;
  private spoonHead?: Sticker;
  private played = -1;

  constructor(private readonly root: Group) {}

  private getTexture(kind: Prop) {
    let map = this.textures.get(kind);
    if (!map) {
      map = texture(propArt(kind));
      this.textures.set(kind, map);
    }
    return map;
  }

  private sticker(list: Sticker[], index: number, kind: Prop, order: number) {
    let sticker = list[index];
    if (!sticker) {
      sticker = plane(1, 1);
      sticker.renderOrder = order;
      this.root.add(sticker);
      list[index] = sticker;
    }
    const map = this.getTexture(kind);
    if (sticker.material.map !== map) {
      sticker.material.map = map;
      sticker.material.needsUpdate = true;
    }
    sticker.visible = true;
    return sticker;
  }

  private place(sticker: Sticker, m: MeatView, p: KitchenPoint, width: number, height: number, lift: number) {
    sticker.position.set((p.x - m.x) / PIXELS, lift, (p.z - m.z) / LANE_PIXELS);
    sticker.scale.set(width / PIXELS, height / HEIGHT_PIXELS, 1);
    sticker.rotation.set(0, 0, 0);
  }

  update(m: MeatView, cameraLeft: number, vfx: VfxSystem) {
    for (const group of [this.props, this.numbers, this.fractures]) {
      group.forEach(sticker => { sticker.visible = false; });
    }
    const mark = m.special;
    const plan = mark?.plan;
    const active = m.action === 'attack', warning = m.action === 'windup', recovery = m.action === 'stunned';
    const p = m.actionProgress;
    const rolling = mark?.move === 'barrel' || mark?.move === 'bank';
    if (m.kind === 'baron' && m.alley) {
      dockBumpers(cameraLeft).forEach((bumper, i) => {
        const sticker = this.sticker(this.bumpers, i, 'bumper', -1600);
        this.place(sticker, m, bumper, 77, 58, .46);
        sticker.material.color.setHex(rolling && plan?.prop?.x === bumper.x ? 0xffffff : 0xc8b5ab);
      });
    } else {
      for (const sticker of this.bumpers) sticker.visible = false;
    }
    if (!mark || !plan) {
      for (const marker of this.lines) marker.visible = false;
      if (this.spoonHead) this.spoonHead.visible = false;
      return;
    }

    const spec = MOVES[mark.move];
    if (this.current !== mark) {
      this.current = mark;
      this.played = -1;
      plan.zones.forEach((zone, i) => {
        let marker = this.lines[i];
        if (!marker) {
          const canvas = document.createElement('canvas');
          canvas.width = 320; canvas.height = 128;
          marker = plane(1, 1, { map: texture(canvas) });
          marker.rotation.x = -Math.PI / 2;
          marker.renderOrder = -2002;
          this.root.add(marker);
          this.lines[i] = marker;
        }
        const map = marker.material.map!;
        const { width, depth, x, z } = paintKitchenRoute(map.image as HTMLCanvasElement,
          zone.from === zone.to ? [zone.from] : [zone.from, zone.to],
           spec.rx, spec.rz, mark.move === 'cracks' || mark.move === 'skateTrace' ? 'frost' : 'danger');
        map.needsUpdate = true;
        marker.userData = { x, z };
        marker.scale.set(width / PIXELS, depth / LANE_PIXELS, 1);
      });
    }

    const sequence = mark.move === 'plates' || mark.move === 'cross' || mark.move === 'bank' ||
      mark.move === 'fryVolley' || mark.move === 'grillCuts';
    const cracking = mark.move === 'cracks' || mark.move === 'skateTrace';
    const sweepTiming = mark.move === 'spoon' ? SPOON_SWEEP : mark.move === 'pepperGap' ? PEPPER_SWEEP : undefined;
    this.lines.forEach((marker, i) => {
      const zone = plan.zones[i];
      if (!zone) { marker.visible = false; return; }
      const spent = !warning && (!active || p >= zone.at);
      marker.visible = (warning || active) && !spent && !(sweepTiming && p >= sweepTiming.from && active);
      marker.position.set((marker.userData.x - m.x) / PIXELS, .07, (marker.userData.z - m.z) / LANE_PIXELS);
      const next = !i || p >= plan.zones[i - 1].at;
      marker.material.opacity = warning ? .41 + .18 * p : next ? .55 : .32;
      const center = betweenKitchenPoints(zone.from, zone.to, .5);
      if (sequence && marker.visible) {
        const badge = this.sticker(this.numbers, i, (i + 1) as 1 | 2 | 3, -1598);
        this.place(badge, m, center, 23, 23, .30);
      }
      if (cracking && (active || recovery)) {
        const duration = mark.move === 'cracks' ? CRACKS_TRACE_END : SKATE_TRACE_END;
        const traced = Math.min(1, p / duration * plan.zones.length - i);
        const cracked = recovery || spent;
        if (cracked || traced > 0) {
          const end = cracked ? zone.to : betweenKitchenPoints(zone.from, zone.to, traced);
          const middle = betweenKitchenPoints(zone.from, end, .5);
          const crack = this.sticker(this.fractures, i, cracked ? 'crack' : 'trace', -2000);
          crack.position.set((middle.x - m.x) / PIXELS, .074, (middle.z - m.z) / LANE_PIXELS);
          const dx = (end.x - zone.from.x) / PIXELS, dz = (end.z - zone.from.z) / LANE_PIXELS;
          crack.scale.set(Math.hypot(dx, dz), cracked ? 1.52 : 1.2, 1);
          crack.rotation.set(-Math.PI / 2, 0, -Math.atan2(dz, dx));
          crack.material.opacity = recovery ? .88 * (1 - p) : .94;
        }
      }
      if (active && spent && i > this.played && !rolling) {
        this.played = i;
        vfx.spawnHitBurst(center.x / PIXELS, .18, worldZ(center.z), cracking ? '#c9feff' : '#ffd3a5', 8);
        if (mark.move === 'steam') {
          for (const t of [.08, .28, .5, .72, .92]) {
            const point = betweenKitchenPoints(zone.from, zone.to, t);
            vfx.spawnSteamPuff(point.x / PIXELS, .3, worldZ(point.z), '#f6f1e0');
          }
        }
        if (zone.from === zone.to) {
          const radius = spec.rx / PIXELS;
          vfx.spawnShockwaveRing(center.x / PIXELS, worldZ(center.z), '#ffd187', .14, radius, .25,
            spec.rz / LANE_PIXELS / radius);
        }
      }
      if (mark.move === 'plates' && active && !spent) {
        const fall = Math.max(0, 1 - (zone.at - p) / .27);
        if (fall > 0) {
          const plate = this.sticker(this.props, i + 1, 'plate', -1599);
          this.place(plate, m, center, 85, 68, .30 + (1 - fall * fall) * 3.3);
          plate.rotation.z = (.6 - fall) * (i % 2 ? 1 : -1);
        }
      }
      if (mark.move === 'fryVolley' && active && !spent && p >= zone.at - .32) {
        const flight = 1 - (zone.at - p) / .32;
        const origin = { x: mark.fromX, z: mark.fromZ };
        const fries = this.sticker(this.props, i, 'fries', -1599);
        this.place(fries, m, betweenKitchenPoints(origin, center, flight), 53, 46, (1 - flight) + 2 * Math.sin(Math.PI * flight));
      }
    });

    if (this.spoonHead) this.spoonHead.visible = false;
    if (sweepTiming && active && p >= sweepTiming.from && p < sweepTiming.to) {
      if (!this.spoonHead) {
        const canvas = canvasArt(112, 56, c => {
          oval(c, 56, 28, 54, 26, '#872f38');
          oval(c, 56, 28, 50, 23, '#fff3bb');
          oval(c, 56, 28, 46, 20, '#e67a52');
        });
        this.spoonHead = plane(1, 1, { map: texture(canvas), opacity: .7 });
        this.spoonHead.scale.set(2 * spec.rx / PIXELS, 2 * spec.rz / LANE_PIXELS, 1);
        this.spoonHead.rotation.x = -Math.PI / 2;
        this.spoonHead.renderOrder = -2000;
        this.root.add(this.spoonHead);
      }
      const sweep = plan.zones[0];
      const at = betweenKitchenPoints(sweep.from, sweep.to, (p - sweepTiming.from) / (sweepTiming.to - sweepTiming.from));
      this.spoonHead.visible = true;
      this.spoonHead.position.set((at.x - m.x) / PIXELS, .079, (at.z - m.z) / LANE_PIXELS);
      const ladle = mark.move === 'spoon';
      const prop = this.sticker(this.props, 0, ladle ? 'spoon' : 'peppercorn', -1599);
      this.place(prop, m, at, ladle ? 99 : 65, ladle ? 82 : 53, ladle ? .68 : .28);
      prop.rotation.z = ladle ? -.67 : -p;
    }

    if (!plan.prop) return;
    const prop = plan.prop;
    if (mark.move === 'plates' && (warning || active && p < plan.zones[0].at)) {
      const tower = this.sticker(this.props, 0, 'plates', -1599);
      this.place(tower, m, prop, 111, 107, 1.07);
      tower.rotation.z = .06 * Math.sin(p * 9);
    } else if (mark.move === 'steam') {
      const lever = this.sticker(this.props, 0, 'switch', -1599);
      this.place(lever, m, prop, 64, 69, .67);
      lever.rotation.z = warning && p < STEAM_SWITCH_BEAT ? .07 : plan.zones[0].from.z > prop.z ? -.35 : .52;
    } else if (mark.move === 'cross' && active && p < plan.zones[1].at) {
      const i = p < plan.zones[0].at ? 0 : 1;
      const cut = plan.zones[i];
      const swing = Math.max(0, 1 - (cut.at - p) / .27);
      if (swing > 0) {
        const fork = this.sticker(this.props, 0, 'fork', -1599);
        this.place(fork, m, betweenKitchenPoints(cut.from, cut.to, swing), 105, 110, 1.28 - swing * .36);
        fork.rotation.z = (i ? .72 : -.72) * (1 - swing) + m.facing * .27;
      }
    } else if ((mark.move === 'spoon' || mark.move === 'cross') && (recovery || active && p >= plan.zones.at(-1)!.at)) {
      const stuck = this.sticker(this.props, 0, mark.move === 'spoon' ? 'spoon' : 'fork', -1599);
      this.place(stuck, m, prop, 98, 91, .87);
      stuck.rotation.z = m.facing * .27 + (recovery ? .18 * Math.sin(15 * p) * (1 - p) : 0);
      if (recovery && p > .80) stuck.position.y += (p - .8) * 2.5;
    }
  }

  dispose() {
    for (const map of this.textures.values()) map.dispose();
    for (const line of this.lines) line.material.map?.dispose();
    this.spoonHead?.material.map?.dispose();
    for (const group of [this.props, this.numbers, this.lines, this.bumpers, this.fractures]) group.forEach(disposeMeshes);
    if (this.spoonHead) disposeMeshes(this.spoonHead);
  }
}
