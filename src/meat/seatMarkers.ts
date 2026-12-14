import * as THREE from 'three';
import { disposeMeshes, plane, screenLayer, texture } from './chapterScene';
import { SEAT_COLORS, VIEW_HEIGHT, VIEW_WIDTH, type Slot } from './contracts';
import { box, canvasArt, INK, line, oval, PAPER, shape } from './ink';

function badge(slot: Slot, down: boolean) {
  return texture(canvasArt(48, 40, c => {
    c.translate(8, 0);
    shape(c, 'M16 35 L10 28 Q3 27 3 20 V9 Q3 3 10 2 L22 2 Q29 3 29 9 V21 Q28 27 22 28Z',
      SEAT_COLORS[slot - 1], INK, 3);
    line(c, 'M7 11 V8 Q7 5 11 5 H20', '#fffae2aa', 1.8);
    c.font = '900 19px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#282129';
    c.fillText(String(slot), 16, 16);
    if (down) {
      oval(c, 30, 19, 8.5, 8.5, INK);
      oval(c, 30, 19, 7, 7, '#b84e48');
      box(c, 26, 17.75, 8, 2.5, PAPER);
      box(c, 28.75, 15, 2.5, 8, PAPER);
      box(c, 1, 35, 30, 5, INK);
    }
  }, 2));
}

const labels = new Map<Slot, ReturnType<typeof badge>>();
export function seatBadge(slot: Slot) {
  if (!labels.has(slot)) labels.set(slot, badge(slot, false));
  return labels.get(slot)!;
}

export class SeatMarkers {
  private readonly root: THREE.Group;
  private readonly seats: ReturnType<SeatMarkers['create']>[];

  constructor(camera: THREE.Camera) {
    this.root = screenLayer(camera, 1);
    this.seats = ([1, 2, 3, 4] as const).map(slot => this.create(slot));
  }

  private create(slot: Slot) {
    const maps = [badge(slot, false), badge(slot, true)];
    const face = plane(48, 40, { map: maps[0], depthTest: false });
    const link = plane(1, 1.8, { color: SEAT_COLORS[slot - 1], depthTest: false });
    const meter = plane(1, 2.5, { color: '#96e5ac', depthTest: false });
    face.renderOrder = 51;
    link.renderOrder = 50;
    meter.renderOrder = 52;
    this.root.add(face, link, meter);
    return { face, link, meter, maps, x: 0, y: 0 };
  }

  clear() {
    for (const s of this.seats) s.face.visible = s.link.visible = s.meter.visible = false;
  }

  place(slot: Slot, anchorX: number, anchorY: number, down: boolean, revive: number) {
    if (anchorX < -45 || anchorX > VIEW_WIDTH + 45) return;
    const seat = this.seats[slot - 1];
    const top = Math.max(22, Math.min(VIEW_HEIGHT - 22, anchorY - 17));
    // Try the closest horizontal neighbors first, especially for four heroes
    // jumping together under the HUD. Compare against every occupied badge.
    for (let row = 0; row < 4; row++) {
      for (const dx of [0, -42, 42, -84, 84, -126, 126]) {
        const x = Math.max(24, Math.min(VIEW_WIDTH - 24, anchorX + dx));
        const y = Math.max(22, top - row * 40);
        if (this.seats.some(s => s.face.visible && Math.abs(s.x - x) < 41 && Math.abs(s.y - y) < 39)) continue;
        seat.x = x;
        seat.y = y;
        seat.face.material.map = seat.maps[down ? 1 : 0];
        seat.face.position.set(x, -y, 0);
        seat.face.visible = true;
        const bottom = y + 14;
        const length = Math.hypot(x - anchorX, bottom - anchorY);
        seat.link.visible = length > 5;
        seat.link.scale.x = length;
        seat.link.position.set((x + anchorX) / 2, -(bottom + anchorY) / 2, 0);
        seat.link.rotation.z = Math.atan2(anchorY - bottom, x - anchorX);
        seat.meter.visible = down && revive > 0;
        const filled = 28 * revive;
        seat.meter.position.set(x - 14 + filled / 2, -y - 17.5, 0);
        seat.meter.scale.x = filled;
        return;
      }
    }
  }

  dispose() {
    disposeMeshes(this.root);
    for (const seat of this.seats) for (const map of seat.maps) map.dispose();
  }
}
