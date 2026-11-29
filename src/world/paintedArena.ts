import * as THREE from 'three';
import type { LevelDef } from '../types';
import { TRAIL } from '../data/trail';
import { fitPainting, floorFrame, FRONT_Z, REAR_Z, StageFloor, STAGE_PITCH } from './stageFloor';
import { TrailBarriers } from './trailBarriers';

export interface PaintedArena {
  group: THREE.Group;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  skyColor: THREE.Color;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
  waterslideSplashPos?: THREE.Vector3;
  openGate: (index: number) => void;
  setViewHeight: (height: number, viewWidth?: number) => void;
  backZ: (x: number) => number;
  entryHop: (x: number, direction: number) => number;
}

export function buildPaintedArena(level: LevelDef, traveling = false): PaintedArena {
  const centerX = traveling ? TRAIL.paintingCenterX : 0;
  const width = traveling ? TRAIL.paintingWidth : 96;
  const floor = new StageFloor(level.theme, centerX, width, traveling);
  const group = new THREE.Group();
  const gates = traveling ? TRAIL.gates : [];
  const endX = traveling ? TRAIL.maxX : 16;
  const bounds = { minX: traveling ? TRAIL.minX : -16, maxX: traveling ? gates[0] - TRAIL.edgeInset : endX,
    minZ: REAR_Z, maxZ: FRONT_Z };
  const barriers = traveling || level.theme === 'colosseum'
    ? new TrailBarriers(group, bounds.minX - TRAIL.edgeInset, endX + TRAIL.edgeInset, traveling, level.floorAccent)
    : null;
  const geometry = new THREE.PlaneGeometry(width, 1);
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  const c = canvas.getContext('2d')!;
  const provisionalEdge = floor.seamAt(0) * canvas.height;
  const gradient = c.createLinearGradient(0, 0, 0, provisionalEdge);
  gradient.addColorStop(0, level.skyTop);
  gradient.addColorStop(1, level.skyBottom);
  c.fillStyle = gradient;
  c.fillRect(0, 0, 2, 256);
  c.fillStyle = level.floorColor;
  c.fillRect(0, provisionalEdge, 2, 256);
  const placeholder = new THREE.CanvasTexture(canvas);
  placeholder.colorSpace = THREE.SRGBColorSpace;
  const paper = new THREE.MeshBasicMaterial({ map: placeholder, depthWrite: false });
  const painting = new THREE.Mesh(geometry, paper);
  painting.rotation.x = -STAGE_PITCH;
  painting.renderOrder = -20;
  group.add(painting);

  // Give the collision surface its own painted material. A long table leg or
  // tower in the scenery can never double as the floor underneath a fighter.
  const laneColumns = 120;
  const laneGeometry = new THREE.PlaneGeometry(width, 1, laneColumns, 2);
  const swatch = document.createElement('canvas');
  swatch.width = 1024;
  swatch.height = 256;
  const brush = swatch.getContext('2d')!;
  const groundInk = new THREE.CanvasTexture(swatch);
  groundInk.colorSpace = THREE.SRGBColorSpace;
  groundInk.wrapS = THREE.MirroredRepeatWrapping;
  groundInk.wrapT = THREE.MirroredRepeatWrapping;
  groundInk.repeat.set(3, 1);
  const colors = new Float32Array(laneGeometry.attributes.position.count * 4).fill(1);
  for (let i = 0; i <= laneColumns; i++) colors[i * 4 + 3] = 0;
  laneGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  const groundMaterial = new THREE.MeshBasicMaterial({ map: groundInk, vertexColors: true, transparent: true, depthWrite: false });
  const lane = new THREE.Mesh(laneGeometry, groundMaterial);
  lane.position.x = centerX;
  lane.renderOrder = -10;
  group.add(lane);

  let groundAspect = 6;
  function paintGround(source?: HTMLImageElement, panorama = false): void {
    brush.clearRect(0, 0, swatch.width, swatch.height);
    brush.fillStyle = level.floorColor;
    brush.fillRect(0, 0, swatch.width, swatch.height);
    if (source) {
      // The entrance's uninterrupted foreground contains only the actual
      // walking material (stone, cork, sand, decking…), not the tall set pieces.
      const panelWidth = source.naturalWidth / (panorama ? 3 : 1);
      groundAspect = (panelWidth * .80) / (source.naturalHeight * .16);
      brush.drawImage(source, panelWidth * .08, source.naturalHeight * .78,
        panelWidth * .80, source.naturalHeight * .16, 0, 0, swatch.width, swatch.height);
    }
    groundInk.needsUpdate = true;
  }
  paintGround();

  let height = 12;
  let imageAspect = traveling ? 4096 / 810 : 1376 / 768;
  let tiles = traveling ? 1 : 3;
  let viewportWidth = 0;
  function setViewHeight(value: number, viewWidth = viewportWidth): void {
    height = value;
    viewportWidth = viewWidth;
    const f = floorFrame(height);
    floor.frame = f;
    barriers?.layout(floor, bounds.maxZ);
    const horizon = Math.max(floor.seamAt(1/6), floor.seamAt(.5), floor.seamAt(5/6));
    const fit = fitPainting(width, imageAspect, tiles, f, horizon);
    // An ultrawide first encounter can see behind the trailhead. Extend the
    // entrance on that side rather than showing the next fight on the right.
    const extra = traveling ? Math.max(0, viewWidth - (TRAIL.gates[0] - (centerX - width / 2))) : 0;
    const extraU = extra / width * fit.repeats;
    painting.scale.x = 1 + extra / width;
    painting.scale.y = fit.height;
    paper.map!.repeat.set(fit.repeats + extraU, 1);
    paper.map!.offset.set((1 - fit.repeats) / 2 - extraU, 0);
    const tileHeight = width / (3 * groundAspect);
    for (let col = 0; col <= laneColumns; col++) {
      const localX = col / laneColumns * (width + extra) - width / 2 - extra;
      const rear = floor.backZ(centerX + localX);
      // The soft edge ends behind the rearmost boots; the solid ground runs
      // all the way past the camera's near edge, including during a shake.
      const depths = [rear - 1.9, rear - .5, FRONT_Z + 5.5];
      for (let row = 0; row < 3; row++) {
        const i = row * (laneColumns + 1) + col;
        laneGeometry.attributes.position.setXYZ(i, localX, 0, depths[row]);
        laneGeometry.attributes.uv.setXY(i, localX / width + .5, (FRONT_Z - depths[row]) * Math.sin(STAGE_PITCH) / tileHeight);
      }
    }
    laneGeometry.attributes.position.needsUpdate = true;
    laneGeometry.attributes.uv.needsUpdate = true;
    laneGeometry.computeBoundingSphere();
    const elevation = f.center + fit.centerY;
    painting.position.set(centerX - extra / 2,
      elevation * Math.cos(STAGE_PITCH) - 30 * Math.sin(STAGE_PITCH),
      -elevation * Math.sin(STAGE_PITCH) - 30 * Math.cos(STAGE_PITCH));
  }
  setViewHeight(height);

  let disposed = false;
  const loader = new THREE.TextureLoader();
  let backupTexture: THREE.Texture | undefined;
  const paint = (image: THREE.Texture, repeat: boolean) => {
    if (disposed) return;
    image.colorSpace = THREE.SRGBColorSpace;
    image.wrapS = THREE.MirroredRepeatWrapping;
    if (repeat) floor.useEntrancePanel();
    imageAspect = image.image.naturalWidth / image.image.naturalHeight;
    tiles = repeat ? 3 : 1;
    paper.map = image;
    paper.needsUpdate = true;
    paintGround(image.image as HTMLImageElement, !repeat);
    setViewHeight(height);
  };
  const texture = loader.load(`./art/${traveling ? 'trails' : 'arenas'}/${level.theme}.jpg`,
    image => paint(image, !traveling), undefined, () => {
      if (!disposed && traveling) {
        backupTexture = loader.load(`./art/arenas/${level.theme}.jpg`, image => paint(image, true));
      }
    });
  return {
    group, bounds, setViewHeight,
    backZ: x => floor.backZ(x),
    entryHop: (x, direction) => barriers?.entryHop(x, direction) ?? 0,
    skyColor: new THREE.Color(level.skyBottom),
    waterslideSplashPos: level.isFinalWaterslide ? new THREE.Vector3(traveling ? TRAIL.bossX + 2 : 6, 0, -3) : undefined,
    openGate(index) {
      if (index < 0 || index >= gates.length) return;
      const next = gates[index + 1];
      bounds.maxX = Math.max(bounds.maxX, next === undefined ? endX : next - TRAIL.edgeInset);
    },
    update() {},
    dispose() {
      disposed = true;
      barriers?.dispose();
      texture.dispose();
      backupTexture?.dispose();
      placeholder.dispose();
      geometry.dispose();
      paper.dispose();
      groundInk.dispose();
      groundMaterial.dispose();
      laneGeometry.dispose();
    },
  };
}
