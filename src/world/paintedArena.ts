import * as THREE from 'three';
import type { ArenaTheme, LevelDef } from '../types';
import { TRAIL } from '../data/trail';
import { fitPainting, floorFrame, FRONT_Z, REAR_Z, StageFloor, STAGE_PITCH } from './stageFloor';
import { TrailBarriers } from './trailBarriers';
import { LayeredTrail } from './layeredTrail';

export interface PaintedArena {
  group: THREE.Group;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  skyColor: THREE.Color;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
  openGate: (index: number) => void;
  setViewHeight: (height: number, viewWidth?: number) => void;
  backZ: (x: number) => number;
  entryHop: (x: number, direction: number) => number;
}

export function buildPaintedArena(level: LevelDef, traveling = false): PaintedArena {
  return traveling || level.theme === 'colosseum' ? buildPanorama(level, traveling) : buildShowcase(level);
}

// The existing playable belt remains independent of the painted scenery.
const TRAIL_REAR: Partial<Record<ArenaTheme, number>> = {
  garden: -4.2, cellar: -3, meadow: -4.3, forest: -4, backyard: -4.1, greenhouse: -3.3,
};

function buildPanorama(level: LevelDef, traveling: boolean): PaintedArena {
  const centerX = traveling ? TRAIL.paintingCenterX : 0;
  const width = traveling ? TRAIL.paintingWidth : 40;
  const scenery = new LayeredTrail(level.theme, traveling);
  const group = new THREE.Group();
  group.add(scenery.group);
  const gates = traveling ? TRAIL.gates : [];
  const endX = traveling ? TRAIL.maxX : 16;
  const rear = TRAIL_REAR[level.theme] ?? REAR_Z;
  const bounds = { minX: traveling ? TRAIL.minX : -16, maxX: traveling ? gates[0] - TRAIL.edgeInset : endX,
    minZ: rear, maxZ: FRONT_Z };
  const floor = { backZ: () => rear };
  const barriers = new TrailBarriers(group, bounds.minX - TRAIL.edgeInset, endX + TRAIL.edgeInset, traveling, level.floorAccent);
  barriers.layout(floor, FRONT_Z);
  let viewWidth = 64 / 3;
  function setViewHeight(value: number, shotWidth = viewWidth) {
    viewWidth = shotWidth;
    const leftExtra = traveling ? Math.max(0, shotWidth - (gates[0] - (centerX - width / 2))) :
      Math.max(0, shotWidth / 2 - width / 2 + 4);
    const rightExtra = traveling ? Math.max(0, (shotWidth - width) / 2) : leftExtra;
    scenery.frame(value, shotWidth, leftExtra, rightExtra);
  }
  setViewHeight(12);
  return {
    group, bounds,
    skyColor: new THREE.Color(level.skyBottom),
    backZ: floor.backZ,
    entryHop: (x, direction) => barriers.entryHop(x, direction),
    openGate(index) {
      if (index < 0 || index >= gates.length) return;
      const next = gates[index + 1];
      bounds.maxX = Math.max(bounds.maxX, next === undefined ? endX : next - TRAIL.edgeInset);
    },
    setViewHeight,
    update() {},
    dispose() {
      barriers.dispose();
      scenery.dispose();
    },
  };
}

function buildShowcase(level: LevelDef): PaintedArena {
  const centerX = 0;
  const width = 96;
  const floor = new StageFloor(level.theme, centerX, width, false);
  const group = new THREE.Group();
  const bounds = { minX: -16, maxX: 16, minZ: REAR_Z, maxZ: FRONT_Z };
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
  function paintGround(source?: HTMLImageElement): void {
    brush.clearRect(0, 0, swatch.width, swatch.height);
    brush.fillStyle = level.floorColor;
    brush.fillRect(0, 0, swatch.width, swatch.height);
    if (source) {
      // The entrance's uninterrupted foreground contains only the actual
      // walking material (stone, cork, sand, decking…), not the tall set pieces.
      const panelWidth = source.naturalWidth;
      groundAspect = (panelWidth * .80) / (source.naturalHeight * .16);
      brush.drawImage(source, panelWidth * .08, source.naturalHeight * .78,
        panelWidth * .80, source.naturalHeight * .16, 0, 0, swatch.width, swatch.height);
    }
    groundInk.needsUpdate = true;
  }
  paintGround();

  let height = 12;
  let imageAspect = 1376 / 768;
  function setViewHeight(value: number): void {
    height = value;
    const f = floorFrame(height);
    floor.frame = f;
    const fit = fitPainting(width, imageAspect, 3, f, floor.seamAt(.5));
    painting.scale.y = fit.height;
    paper.map!.repeat.set(fit.repeats, 1);
    paper.map!.offset.set((1 - fit.repeats) / 2, 0);
    const tileHeight = width / (3 * groundAspect);
    for (let col = 0; col <= laneColumns; col++) {
      const localX = col / laneColumns * width - width / 2;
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
    painting.position.set(centerX,
      elevation * Math.cos(STAGE_PITCH) - 30 * Math.sin(STAGE_PITCH),
      -elevation * Math.sin(STAGE_PITCH) - 30 * Math.cos(STAGE_PITCH));
  }
  setViewHeight(height);

  let disposed = false;
  const texture = new THREE.TextureLoader().load(`./art/arenas/${level.theme}.jpg`, image => {
    if (disposed) return;
    image.colorSpace = THREE.SRGBColorSpace;
    image.wrapS = THREE.MirroredRepeatWrapping;
    imageAspect = image.image.naturalWidth / image.image.naturalHeight;
    paper.map = image;
    paper.needsUpdate = true;
    paintGround(image.image);
    setViewHeight(height);
  });
  return {
    group, bounds, setViewHeight,
    backZ: x => floor.backZ(x),
    entryHop: () => 0,
    skyColor: new THREE.Color(level.skyBottom),
    openGate() {},
    update() {},
    dispose() {
      disposed = true;
      texture.dispose();
      placeholder.dispose();
      geometry.dispose();
      paper.dispose();
      groundInk.dispose();
      groundMaterial.dispose();
      laneGeometry.dispose();
    },
  };
}
