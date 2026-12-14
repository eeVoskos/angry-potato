import * as THREE from 'three';
import { disposeMeshes, LANE_PIXELS, PIXELS, plane, REAR_FOOT_ROW, screenLayer, texture, worldZ } from './chapterScene';
import { VIEW_HEIGHT, VIEW_WIDTH } from './contracts';
import { box, canvasArt, type Brush } from './ink';
import { sceneryTexture, type SceneryLayer } from '../world/sceneryAssets';

const BACKDROP_HEIGHT = 292;
const DECK_TOP = 279;
const DECK_HEIGHT = VIEW_HEIGHT - DECK_TOP;
type Paint = (c: Brush) => void;

type LaneArt = {
  sky: Paint;
  panorama: Paint;
  width: number;
  deck: Paint;
  skyDrift?: number;
} | {
  plate: HTMLImageElement;
  width: number;
} | {
  stage: string;
  width: number;
  skyDrift?: number;
};

/** Scrolls the stage paintings behind the cast and keeps the fighting floor
 * registered to the lane. Older route previews can still use a single plate. */
export class PaintedLane {
  protected readonly root: THREE.Group;
  private readonly landmarks: THREE.Texture<HTMLCanvasElement | HTMLImageElement>;
  private readonly stageSky?: THREE.Texture;
  private readonly layers?: {
    sky: THREE.CanvasTexture;
    deck: THREE.CanvasTexture;
    rearFade: THREE.CanvasTexture;
    floor: ReturnType<typeof plane>;
    skyDrift: number;
  };
  private cancelLoad?: () => void;

  constructor(camera: THREE.Camera, scene: THREE.Scene, private readonly art: LaneArt) {
    this.root = screenLayer(camera, 65);
    if ('stage' in art) {
      this.stageSky = this.stageSheet(art.stage, 'sky', -3004);
      this.landmarks = this.stageSheet(art.stage, 'plate', -3003);
      return;
    }
    if ('plate' in art) {
      const image = art.plate;
      // Usually preloaded from the map. A short decode on first entry can
      // still show the stage's sky and street colors behind the actors.
      this.landmarks = texture(canvasArt(2, VIEW_HEIGHT, c => {
        const horizon = c.createLinearGradient(0, 250, 0, REAR_FOOT_ROW);
        horizon.addColorStop(0, '#b4cdc1');
        horizon.addColorStop(1, '#bfb498');
        box(c, 0, 0, 2, VIEW_HEIGHT, horizon);
      }));
      const load = () => {
        this.landmarks.image = image;
        this.landmarks.needsUpdate = true;
      };
      if (image.complete && image.naturalWidth > 0) load();
      else {
        image.addEventListener('load', load, { once: true });
        this.cancelLoad = () => image.removeEventListener('load', load);
      }
      this.landmarks.repeat.x = VIEW_WIDTH / art.width;
      this.addSheet(this.landmarks, VIEW_HEIGHT, -3003);
      return;
    }

    const sky = this.addLayer(1440, art.sky, -3004);
    this.landmarks = this.addLayer(art.width, art.panorama, -3003);
    const deck = texture(canvasArt(VIEW_WIDTH, DECK_HEIGHT, art.deck));
    deck.wrapS = THREE.RepeatWrapping;
    const fade = canvasArt(2, DECK_HEIGHT, c => {
      const ramp = c.createLinearGradient(0, 0, 0, BACKDROP_HEIGHT - DECK_TOP);
      ramp.addColorStop(0, '#000');
      ramp.addColorStop(1, '#fff');
      box(c, 0, 0, 2, DECK_HEIGHT, ramp);
    });
    const rearFade = new THREE.CanvasTexture(fade);
    const floor = plane(VIEW_WIDTH / PIXELS, DECK_HEIGHT / LANE_PIXELS, { map: deck, alphaMap: rearFade });
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = worldZ(DECK_TOP + DECK_HEIGHT / 2 - REAR_FOOT_ROW);
    floor.renderOrder = -3001;
    scene.add(floor);
    this.layers = { sky, deck, rearFade, floor, skyDrift: art.skyDrift ?? 0 };
  }

  private addSheet(map: THREE.Texture, height: number, order: number) {
    const sheet = plane(VIEW_WIDTH, height, { map });
    sheet.renderOrder = order;
    sheet.position.set(VIEW_WIDTH / 2, -height / 2, 0);
    this.root.add(sheet);
    return sheet;
  }

  private stageSheet(stage: string, layer: SceneryLayer, order: number) {
    const map = sceneryTexture(stage, layer, () => { sheet.visible = true; });
    const sheet = this.addSheet(map, VIEW_HEIGHT, order);
    sheet.visible = false;
    return map;
  }

  private addLayer(width: number, paint: Paint, order: number): THREE.CanvasTexture {
    const map = texture(canvasArt(width, BACKDROP_HEIGHT, paint));
    map.wrapS = THREE.RepeatWrapping;
    map.repeat.x = VIEW_WIDTH / width;
    this.addSheet(map, BACKDROP_HEIGHT, order);
    return map;
  }

  protected landmarkOffset(left: number) { return left * .84; }

  update(left: number, time: number) {
    if ('stage' in this.art && this.stageSky) {
      const sky = this.stageSky;
      const span = this.art.width;
      const distance = Math.max(0, span - VIEW_WIDTH);
      const skyWidth = VIEW_WIDTH + distance * .28 + (this.art.skyDrift ? VIEW_WIDTH / 2 : 0);
      const normal = Math.max(0, Math.min(left, distance));
      this.landmarks.repeat.x = VIEW_WIDTH / span;
      this.landmarks.offset.x = normal / span;
      sky.repeat.x = VIEW_WIDTH / skyWidth;
      const drift = this.art.skyDrift ? (.5 - .5 * Math.cos(time * this.art.skyDrift)) * VIEW_WIDTH / 2 : 0;
      sky.offset.x = (normal * .28 + drift) / skyWidth;
      return;
    }
    if (!this.layers) {
      this.landmarks.offset.x = left / this.art.width;
      return;
    }
    const { sky, deck, floor, skyDrift } = this.layers;
    sky.offset.x = (left * .24 + time * skyDrift) / sky.image.width;
    this.landmarks.offset.x = this.landmarkOffset(left) / this.art.width;
    floor.position.x = (left + VIEW_WIDTH / 2) / PIXELS;
    deck.offset.x = left / VIEW_WIDTH;
  }

  dispose() {
    this.cancelLoad?.();
    disposeMeshes(this.root);
    this.landmarks.dispose();
    this.stageSky?.dispose();
    if (this.layers) {
      const { sky, deck, rearFade, floor } = this.layers;
      disposeMeshes(floor);
      sky.dispose();
      deck.dispose();
      rearFade.dispose();
    }
  }
}
