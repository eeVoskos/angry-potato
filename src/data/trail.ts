import type { ArenaTheme } from '../types';

// The path opens where the fight ends. The next ambush starts farther
// along the road, leaving a stretch to move, collect drops and see the scenery.
export const TRAIL = {
  startX: -7,
  minX: -12,
  maxX: 68,
  paintingCenterX: 28,
  paintingWidth: 100,
  edgeInset: .6, // Keep Potato's center just inside the edge of the shot.
  gates: [11, 34, 52],
  arrivals: [17, 40, 55],
  bossX: 61,
} as const;

export function encounterTarget(total: number, leg: number): number {
  return Math.ceil(total * [0.25, 0.65, 1][leg]);
}

export function canFrameEncounter(playerX: number, halfWidth: number, leg: number, alreadyHeld = false): boolean {
  const center = TRAIL.gates[leg] - halfWidth;
  const leftEdge = center - halfWidth + TRAIL.edgeInset;
  return playerX >= leftEdge + (alreadyHeld ? 0 : Math.min(2, halfWidth * .3));
}

export function trailCameraFrame(playerX: number, halfWidth: number, leg: number, cleared: number, wasHeld: boolean) {
  const stop = TRAIL.gates[cleared];
  const travel = Math.max(0, TRAIL.paintingWidth / 2 - halfWidth);
  const rightmost = stop === undefined ? TRAIL.paintingCenterX + travel : stop - halfWidth;
  const leftmost = Math.min(TRAIL.paintingCenterX - travel, rightmost);
  // On a narrow screen, follow Potato into the encounter before taking the
  // fixed shot. Once inside, backpedaling no longer takes the camera with him.
  const held = stop !== undefined && cleared === leg && canFrameEncounter(playerX, halfWidth, leg, wasHeld);
  let target = playerX + 1.8;
  if (held) {
    target = rightmost;
  } else if (cleared > leg) {
    // Reveal a little of the road on the last KO, without panning past Potato
    // if he finished the fight at the left of the screen.
    const reveal = Math.min(TRAIL.gates[leg] - halfWidth + 2, playerX + halfWidth - TRAIL.edgeInset);
    target = Math.max(target, reveal);
  }
  return { held, rightmost, focusX: Math.max(leftmost, Math.min(rightmost, target)) };
}

export const LANDMARKS: Record<Exclude<ArenaTheme, 'colosseum'>, readonly [string, string, string]> = {
  garden: ['Carrot Rows', 'Washing Shed', 'Harvest Weighbridge'],
  pantry: ['Pantry Shelves', 'Mixing Station', 'Copper Oven'],
  cellar: ['Barrel Racks', 'Basket Hoist', 'Preserve Shelves'],
  meadow: ['Clover Field', 'Leaf Bridge', 'Bellflower Mound'],
  forest: ['Forest Edge', 'Hollow Trunk', 'Crown Tree'],
  backyard: ['Picnic Patio', 'Toy Racetrack', 'Croquet Wicket'],
  greenhouse: ['Sprouting Trays', 'Watering Station', 'Sun Medallion'],
  volcano: ['Cinder Flats', 'Roasting Rack', 'Chili Caldera'],
  castle: ['Outer Rampart', 'Chain Parapet', 'Pennant Court'],
  waterpark: ['Pool Deck', 'Wave-Pool Bridge', 'Waterslide'],
};
