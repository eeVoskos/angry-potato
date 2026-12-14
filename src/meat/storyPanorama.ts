import type * as THREE from 'three';
import { plane, REAR_FOOT_ROW, texture } from './chapterScene';
import { VIEW_WIDTH, type BrawlLevel } from './contracts';
import { canvasArt } from './ink';
import { PaintedLane } from './paintedLane';
import { napkin } from './picnicCloth';
import { isRescueStage } from './rescueRoute';

export function hasStoryPanorama(id: string) {
  return id === 'poolside-bbq-ambush' || id === 'sausage-alley' || isRescueStage(id);
}

export class StoryPanorama extends PaintedLane {
  private readonly clues;
  private readonly width;

  constructor(camera: THREE.Camera, scene: THREE.Scene, level: BrawlLevel) {
    const width = level.encounters.at(-1)!.stop;
    super(camera, scene, { stage: level.id, width, skyDrift: level.id === 'smokehouse-express' ? .24 : 0 });
    this.width = width;
    const height = REAR_FOOT_ROW + 22;
    const clues = texture(canvasArt(width, height, c => {
      level.encounters.forEach((fight, i) => {
        napkin(c, fight.stop - 270, REAR_FOOT_ROW - 10, i % 2 ? .22 : -.20);
        if (!fight.boss) napkin(c, fight.stop - 77, REAR_FOOT_ROW - 6, .28);
      });
    }));
    this.clues = clues;
    clues.repeat.x = VIEW_WIDTH / width;
    const sheet = plane(VIEW_WIDTH, height, { map: clues });
    sheet.position.set(VIEW_WIDTH / 2, -height / 2, 0);
    sheet.renderOrder = -3000;
    this.root.add(sheet);
  }

  update(left: number, time: number) {
    super.update(left, time);
    this.clues.offset.x = left / this.width;
  }

  dispose() {
    super.dispose();
    this.clues.dispose();
  }
}
