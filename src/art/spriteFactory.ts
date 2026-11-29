import * as THREE from 'three';
import type { VeggieKind, WeaponId } from '../types';
import { TOOL_ART } from './weaponPose';
import { drawMobCostume, type MobPose } from './mobCostume';

export type PotatoMood = 'grumpy' | 'angry' | 'furious' | 'hurt' | 'happy' | 'dazed';
type VeggieVariant = MobPose;
type PickupKind = 'butter' | 'popsicle';

const INK = '#1b120e';
const PAPER_RIM = '#fffdf7';
const CHAR_SIZE = 512;
const ITEM_SIZE = 256;

// ============================================================================
// Caches (so textures & data URLs are generated only once)
// ============================================================================
const potatoCanvasCache = new Map<PotatoMood, HTMLCanvasElement>();
const potatoTexCache = new Map<PotatoMood, THREE.CanvasTexture>();
const potatoPortraitCache = new Map<PotatoMood, string>();

const weaponCanvasCache = new Map<WeaponId, HTMLCanvasElement>();
const weaponTexCache = new Map<WeaponId, THREE.CanvasTexture>();
const weaponIconCache = new Map<WeaponId, string>();

let shieldTexCache: THREE.CanvasTexture | null = null;

const veggieCanvasCache = new Map<string, HTMLCanvasElement>();
const veggieTexCache = new Map<string, THREE.CanvasTexture>();
const veggiePortraitCache = new Map<string, string>();

const pickupTexCache = new Map<PickupKind, THREE.CanvasTexture>();
const slashTexCache = new Map<string, THREE.CanvasTexture>();
const popTexCache = new Map<string, THREE.CanvasTexture>();
let shadowTexCache: THREE.CanvasTexture | null = null;
const ringTexCache = new Map<string, THREE.CanvasTexture>();
const scrapTexCache = new Map<'leaf' | 'star', THREE.CanvasTexture>();

// ============================================================================
// Core Canvas & Texture Helpers
// ============================================================================
function createCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  return [canvas, ctx];
}

function makeTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function canvasToPortraitUrl(source: HTMLCanvasElement, targetSize = 256): string {
  if (source.width === targetSize && source.height === targetSize) {
    return source.toDataURL('image/png');
  }
  const [scaled, ctx] = createCanvas(targetSize, targetSize);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, targetSize, targetSize);
  return scaled.toDataURL('image/png');
}

function colorToRgba(color: string, alpha: number): string {
  const trimmed = color.trim();
  if (trimmed.startsWith('#')) {
    let hex = trimmed.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split('')
        .map((c) => c + c)
        .join('');
    }
    if (hex.length === 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  const rgbMatch = trimmed.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${alpha})`;
  }
  return `rgba(255, 220, 120, ${alpha})`;
}

/**
 * Renders solid cartoon artwork onto an offscreen canvas, automatically stamps
 * a crisp hand-cut paper-sticker white rim around the composite silhouette,
 * and sandwiches optional translucent under-glow and over-effects cleanly.
 */
function renderStickerSprite(
  size: number,
  rimRadius: number,
  drawSolidArt: (ctx: CanvasRenderingContext2D) => void,
  options?: {
    drawUnderGlow?: (ctx: CanvasRenderingContext2D) => void;
    hurtFlash?: boolean;
    drawOverEffects?: (ctx: CanvasRenderingContext2D) => void;
  }
): HTMLCanvasElement {
  const [artCanvas, artCtx] = createCanvas(size, size);
  drawSolidArt(artCtx);

  if (options?.hurtFlash) {
    artCtx.save();
    artCtx.globalCompositeOperation = 'source-atop';
    artCtx.fillStyle = 'rgba(255, 225, 236, 0.44)';
    artCtx.fillRect(0, 0, size, size);
    artCtx.restore();
  }

  // Create solid cream-white paper silhouette mask from the opaque art
  const [maskCanvas, maskCtx] = createCanvas(size, size);
  maskCtx.drawImage(artCanvas, 0, 0);
  maskCtx.globalCompositeOperation = 'source-in';
  maskCtx.fillStyle = PAPER_RIM;
  maskCtx.fillRect(0, 0, size, size);

  const [outCanvas, outCtx] = createCanvas(size, size);

  if (options?.drawUnderGlow) {
    outCtx.save();
    options.drawUnderGlow(outCtx);
    outCtx.restore();
  }

  // Stamp paper cutout rim radially in two rings so there are zero edge pinholes
  const innerSteps = 12;
  const innerR = rimRadius * 0.52;
  for (let i = 0; i < innerSteps; i++) {
    const a = (i / innerSteps) * Math.PI * 2;
    outCtx.drawImage(maskCanvas, Math.cos(a) * innerR, Math.sin(a) * innerR);
  }
  const outerSteps = 22;
  for (let i = 0; i < outerSteps; i++) {
    const a = (i / outerSteps) * Math.PI * 2;
    outCtx.drawImage(maskCanvas, Math.cos(a) * rimRadius, Math.sin(a) * rimRadius);
  }

  // Crisp composite art on top of the white sticker rim
  outCtx.drawImage(artCanvas, 0, 0);

  if (options?.drawOverEffects) {
    outCtx.save();
    options.drawOverEffects(outCtx);
    outCtx.restore();
  }

  return outCanvas;
}

// ============================================================================
// Reusable Cartoon Drawing Primitives
// ============================================================================
function fillAndStroke(
  ctx: CanvasRenderingContext2D,
  fill: string | CanvasGradient,
  lineWidth = 12,
  stroke = INK
): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function drawCelBody(
  ctx: CanvasRenderingContext2D,
  tracePath: (c: CanvasRenderingContext2D) => void,
  opts: {
    baseColor: string | CanvasGradient;
    shadowColor: string;
    shadowOffsetX?: number;
    shadowOffsetY?: number;
    highlight?: { x: number; y: number; rx: number; ry: number; rot?: number; color?: string };
    lineWidth?: number;
    drawDetails?: (c: CanvasRenderingContext2D) => void;
  }
): void {
  const lw = opts.lineWidth ?? 12;
  const shX = opts.shadowOffsetX ?? 26;
  const shY = opts.shadowOffsetY ?? -22;

  ctx.save();
  tracePath(ctx);
  ctx.fillStyle = opts.baseColor;
  ctx.fill();

  // Clip interior for cel-shadow, details, and glossy highlight
  ctx.save();
  ctx.clip();

  // Crisp cel shadow crescent along lower-left (light shines from upper-right)
  ctx.save();
  ctx.fillStyle = opts.shadowColor;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.translate(shX, shY);
  tracePath(ctx);
  ctx.fillStyle = opts.baseColor;
  ctx.fill();
  ctx.restore();

  if (opts.drawDetails) {
    ctx.save();
    opts.drawDetails(ctx);
    ctx.restore();
  }

  if (opts.highlight) {
    const h = opts.highlight;
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(h.rot ?? -0.45);
    ctx.fillStyle = h.color ?? 'rgba(255, 252, 240, 0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 0, h.rx, h.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tiny secondary specular dot
    ctx.beginPath();
    ctx.arc(h.rx * 1.15, h.ry * 0.9, Math.max(4, h.ry * 0.42), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore(); // end clip

  // Bold cartoon ink outline
  tracePath(ctx);
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

function drawBoot(
  ctx: CanvasRenderingContext2D,
  x: number,
  footBottomY: number,
  opts?: {
    color?: string;
    soleColor?: string;
    width?: number;
    height?: number;
    scaleX?: number;
    lineWidth?: number;
  }
): void {
  const color = opts?.color ?? '#4b2d19';
  const soleColor = opts?.soleColor ?? '#2b180d';
  const w = opts?.width ?? 68;
  const h = opts?.height ?? 42;
  const sx = opts?.scaleX ?? 1;
  const lw = opts?.lineWidth ?? 11;

  ctx.save();
  ctx.translate(x, footBottomY);
  ctx.scale(sx, 1);

  const trace = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.moveTo(-w * 0.42, -h * 0.85);
    c.quadraticCurveTo(w * 0.05, -h * 1.05, w * 0.34, -h * 0.56);
    c.quadraticCurveTo(w * 0.66, -h * 0.42, w * 0.62, -h * 0.08);
    c.quadraticCurveTo(w * 0.58, 0, w * 0.38, 0);
    c.lineTo(-w * 0.36, 0);
    c.quadraticCurveTo(-w * 0.54, 0, -w * 0.52, -h * 0.35);
    c.quadraticCurveTo(-w * 0.5, -h * 0.72, -w * 0.42, -h * 0.85);
    c.closePath();
  };

  trace(ctx);
  ctx.fillStyle = color;
  ctx.fill();

  ctx.save();
  ctx.clip();
  // Sole bar
  ctx.fillStyle = soleColor;
  ctx.fillRect(-w, -h * 0.28, w * 2, h * 0.4);
  // Glossy toe shine
  ctx.fillStyle = 'rgba(255, 250, 240, 0.35)';
  ctx.beginPath();
  ctx.ellipse(w * 0.24, -h * 0.48, w * 0.16, h * 0.14, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  trace(ctx);
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

function drawFist(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  baseColor: string,
  shadowColor: string,
  opts?: { angle?: number; lineWidth?: number; mirrorThumb?: boolean }
): void {
  const angle = opts?.angle ?? 0;
  const lw = opts?.lineWidth ?? 11;
  const thumbDir = opts?.mirrorThumb ? -1 : 1;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Main rounded mitten fist
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = baseColor;
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = shadowColor;
  ctx.beginPath();
  ctx.arc(-radius * 0.35, radius * 0.4, radius * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.38)';
  ctx.beginPath();
  ctx.ellipse(radius * 0.22, -radius * 0.32, radius * 0.34, radius * 0.2, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Cute thumb nub
  ctx.beginPath();
  ctx.ellipse(thumbDir * radius * 0.56, -radius * 0.25, radius * 0.42, radius * 0.32, thumbDir * 0.4, 0, Math.PI * 2);
  fillAndStroke(ctx, baseColor, lw * 0.85);

  ctx.restore();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number,
  fill: string,
  stroke = INK,
  lineWidth = 6,
  rotation = -Math.PI / 2
): void {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rotation + (i * Math.PI) / points;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (lineWidth > 0) {
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  ctx.restore();
}

function drawSparkle(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, fill = '#fff9d6'): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - size);
  ctx.quadraticCurveTo(cx + size * 0.16, cy - size * 0.16, cx + size, cy);
  ctx.quadraticCurveTo(cx + size * 0.16, cy + size * 0.16, cx, cy + size);
  ctx.quadraticCurveTo(cx - size * 0.16, cy + size * 0.16, cx - size, cy);
  ctx.quadraticCurveTo(cx - size * 0.16, cy - size * 0.16, cx, cy - size);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(2.5, size * 0.14);
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

function drawAngerVein(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const drawCross = (lw: number, stroke: string) => {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.lineCap = 'round';
    const d = 17;
    const c = 5;
    // Top-left curve
    ctx.beginPath();
    ctx.moveTo(-d, -c);
    ctx.quadraticCurveTo(-c, -c, -c, -d);
    ctx.stroke();
    // Top-right curve
    ctx.beginPath();
    ctx.moveTo(c, -d);
    ctx.quadraticCurveTo(c, -c, d, -c);
    ctx.stroke();
    // Bottom-right curve
    ctx.beginPath();
    ctx.moveTo(d, c);
    ctx.quadraticCurveTo(c, c, c, d);
    ctx.stroke();
    // Bottom-left curve
    ctx.beginPath();
    ctx.moveTo(-c, d);
    ctx.quadraticCurveTo(-c, c, -d, c);
    ctx.stroke();
  };

  drawCross(13, INK);
  drawCross(6, '#ff2d2d');
  ctx.restore();
}

function drawRoarActionLines(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius = 148): void {
  ctx.save();
  const angles = [-2.55, -2.15, -0.95, -0.55, -0.15];
  for (const a of angles) {
    const x1 = cx + Math.cos(a) * radius;
    const y1 = cy + Math.sin(a) * radius;
    const x2 = cx + Math.cos(a) * (radius + 36);
    const y2 = cy + Math.sin(a) * (radius + 36);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = 12;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#ffdf3b';
    ctx.stroke();
  }
  ctx.restore();
}

function drawDizzyStars(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy + 6, 84, 24, -0.08, 0, Math.PI * 2);
  ctx.setLineDash([12, 10]);
  ctx.lineWidth = 6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.setLineDash([]);

  drawStar(ctx, cx - 72, cy + 4, 24, 11, 5, '#ffe03d', INK, 6, -0.3);
  drawStar(ctx, cx + 68, cy - 8, 22, 10, 5, '#ffd166', INK, 6, 0.4);
  drawStar(ctx, cx + 6, cy - 22, 16, 7, 5, '#fff3a1', INK, 5, 0.1);
  ctx.restore();
}

function drawCrown(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  w: number,
  h: number,
  opts?: { rot?: number; gemColor?: string; goldColor?: string; lineWidth?: number }
): void {
  const rot = opts?.rot ?? 0;
  const gemColor = opts?.gemColor ?? '#e63946';
  const gold = opts?.goldColor ?? '#ffd13b';
  const lw = opts?.lineWidth ?? 10;

  ctx.save();
  ctx.translate(cx, baseY);
  ctx.rotate(rot);

  ctx.beginPath();
  ctx.moveTo(-w * 0.46, 0);
  ctx.lineTo(-w * 0.54, -h * 0.84);
  ctx.lineTo(-w * 0.22, -h * 0.44);
  ctx.lineTo(0, -h * 1.06);
  ctx.lineTo(w * 0.22, -h * 0.44);
  ctx.lineTo(w * 0.54, -h * 0.84);
  ctx.lineTo(w * 0.46, 0);
  ctx.quadraticCurveTo(0, h * 0.16, -w * 0.46, 0);
  ctx.closePath();

  ctx.fillStyle = gold;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#d99300';
  ctx.fillRect(-w * 0.6, -h * 0.26, w * 1.2, h * 0.5);
  ctx.fillStyle = 'rgba(255, 255, 230, 0.55)';
  ctx.beginPath();
  ctx.ellipse(w * 0.16, -h * 0.55, w * 0.14, h * 0.16, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Crown tip pearls
  const tips = [
    [-w * 0.54, -h * 0.84],
    [0, -h * 1.06],
    [w * 0.54, -h * 0.84],
  ];
  for (const [tx, ty] of tips) {
    ctx.beginPath();
    ctx.arc(tx, ty, Math.max(7, w * 0.08), 0, Math.PI * 2);
    fillAndStroke(ctx, '#fff3a8', lw * 0.72);
  }

  // Center jewel
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.26, w * 0.12, h * 0.16, 0, 0, Math.PI * 2);
  fillAndStroke(ctx, gemColor, lw * 0.65);

  ctx.restore();
}

function drawHeadband(
  ctx: CanvasRenderingContext2D,
  leftX: number,
  rightX: number,
  y: number,
  thickness: number,
  color: string,
  opts?: { stripeColor?: string; tailSide?: 'left'; lineWidth?: number }
): void {
  const lw = opts?.lineWidth ?? 10;
  ctx.save();

  // Flowing martial-arts knot & tails on the left
  const kx = leftX - 4;
  const ky = y + 4;
  ctx.beginPath();
  ctx.moveTo(kx, ky - 4);
  ctx.quadraticCurveTo(kx - 42, ky - 24, kx - 78, ky - 6);
  ctx.lineTo(kx - 66, ky + 14);
  ctx.quadraticCurveTo(kx - 34, ky + 2, kx, ky + 10);
  ctx.closePath();
  fillAndStroke(ctx, color, lw * 0.9);

  ctx.beginPath();
  ctx.moveTo(kx, ky + 6);
  ctx.quadraticCurveTo(kx - 36, ky + 24, kx - 72, ky + 44);
  ctx.lineTo(kx - 52, ky + 56);
  ctx.quadraticCurveTo(kx - 24, ky + 34, kx + 4, ky + 18);
  ctx.closePath();
  fillAndStroke(ctx, color, lw * 0.9);

  // Main headband strap across forehead
  ctx.beginPath();
  ctx.moveTo(leftX, y - thickness * 0.5);
  ctx.quadraticCurveTo((leftX + rightX) * 0.5, y - thickness * 0.15, rightX, y - thickness * 0.55);
  ctx.lineTo(rightX, y + thickness * 0.45);
  ctx.quadraticCurveTo((leftX + rightX) * 0.5, y + thickness * 0.82, leftX, y + thickness * 0.5);
  ctx.closePath();
  fillAndStroke(ctx, color, lw);

  if (opts?.stripeColor) {
    ctx.beginPath();
    ctx.moveTo(leftX + 12, y + 2);
    ctx.quadraticCurveTo((leftX + rightX) * 0.5, y + thickness * 0.25, rightX - 10, y - 2);
    ctx.lineWidth = Math.max(4, thickness * 0.22);
    ctx.strokeStyle = opts.stripeColor;
    ctx.stroke();
  }

  // Knot ball
  ctx.beginPath();
  ctx.arc(kx, ky + 4, thickness * 0.46, 0, Math.PI * 2);
  fillAndStroke(ctx, color, lw * 0.85);

  ctx.restore();
}

function drawFlowingCape(
  ctx: CanvasRenderingContext2D,
  shoulderX: number,
  shoulderY: number,
  outerColor: string,
  innerColor: string,
  trimColor = '#ffd166'
): void {
  ctx.save();
  // Dramatic sweeping villain / royal cape trailing to the left (safely inside canvas)
  ctx.beginPath();
  ctx.moveTo(shoulderX + 24, shoulderY);
  ctx.quadraticCurveTo(shoulderX - 42, shoulderY + 30, shoulderX - 126, shoulderY + 122);
  ctx.quadraticCurveTo(shoulderX - 156, shoulderY + 190, shoulderX - 134, shoulderY + 252);
  ctx.quadraticCurveTo(shoulderX - 82, shoulderY + 230, shoulderX - 46, shoulderY + 260);
  ctx.quadraticCurveTo(shoulderX + 4, shoulderY + 226, shoulderX + 42, shoulderY + 240);
  ctx.lineTo(shoulderX + 60, shoulderY + 24);
  ctx.closePath();

  ctx.fillStyle = outerColor;
  ctx.fill();

  ctx.save();
  ctx.clip();
  // Vibrant inner cape lining
  ctx.beginPath();
  ctx.moveTo(shoulderX - 108, shoulderY + 254);
  ctx.quadraticCurveTo(shoulderX - 62, shoulderY + 150, shoulderX + 14, shoulderY + 70);
  ctx.lineTo(shoulderX + 68, shoulderY + 264);
  ctx.closePath();
  ctx.fillStyle = innerColor;
  ctx.fill();

  // Golden hem stripe
  ctx.beginPath();
  ctx.moveTo(shoulderX - 142, shoulderY + 230);
  ctx.quadraticCurveTo(shoulderX - 82, shoulderY + 210, shoulderX - 46, shoulderY + 240);
  ctx.quadraticCurveTo(shoulderX + 4, shoulderY + 208, shoulderX + 52, shoulderY + 222);
  ctx.lineWidth = 14;
  ctx.strokeStyle = trimColor;
  ctx.stroke();
  ctx.restore();

  // Re-stroke bold cape outline
  ctx.beginPath();
  ctx.moveTo(shoulderX + 24, shoulderY);
  ctx.quadraticCurveTo(shoulderX - 42, shoulderY + 30, shoulderX - 126, shoulderY + 122);
  ctx.quadraticCurveTo(shoulderX - 156, shoulderY + 190, shoulderX - 134, shoulderY + 252);
  ctx.quadraticCurveTo(shoulderX - 82, shoulderY + 230, shoulderX - 46, shoulderY + 260);
  ctx.quadraticCurveTo(shoulderX + 4, shoulderY + 226, shoulderX + 42, shoulderY + 240);
  ctx.lineTo(shoulderX + 60, shoulderY + 24);
  ctx.closePath();
  ctx.lineWidth = 11;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

// ============================================================================
// 1. HERO: ANGRY POTATO
// ============================================================================
function tracePotatoBody(ctx: CanvasRenderingContext2D): void {
  // Organic lumpy russet potato silhouette, wider near bottom, facing right
  ctx.beginPath();
  ctx.moveTo(246, 134);
  ctx.bezierCurveTo(318, 128, 378, 174, 386, 248);
  ctx.bezierCurveTo(395, 318, 384, 396, 336, 434);
  ctx.bezierCurveTo(286, 466, 206, 466, 162, 430);
  ctx.bezierCurveTo(118, 394, 114, 324, 126, 258);
  ctx.bezierCurveTo(138, 186, 182, 139, 246, 134);
  ctx.closePath();
}

function drawPotatoSteamPuffs(ctx: CanvasRenderingContext2D): void {
  const drawPuff = (cx: number, cy: number, flip: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(flip, 1);

    // Motion swoosh line from head
    ctx.beginPath();
    ctx.moveTo(18, 52);
    ctx.quadraticCurveTo(10, 26, 0, 12);
    ctx.lineWidth = 8;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Puffy cartoon cloud
    ctx.beginPath();
    ctx.arc(-20, -6, 24, 0, Math.PI * 2);
    ctx.arc(8, -16, 28, 0, Math.PI * 2);
    ctx.arc(28, -2, 20, 0, Math.PI * 2);
    ctx.arc(2, 6, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#fff9f2';
    ctx.fill();

    // Clean outer cloud contour
    ctx.beginPath();
    ctx.moveTo(-36, 12);
    ctx.bezierCurveTo(-50, 2, -46, -28, -20, -30);
    ctx.bezierCurveTo(-12, -52, 26, -52, 34, -22);
    ctx.bezierCurveTo(54, -18, 54, 12, 30, 18);
    ctx.bezierCurveTo(18, 30, -14, 30, -24, 18);
    ctx.closePath();
    fillAndStroke(ctx, '#fff9f0', 9);
    ctx.restore();
  };

  drawPuff(132, 92, 1);
  drawPuff(368, 86, -1);
}

function drawPotatoFuriousFlames(ctx: CanvasRenderingContext2D): void {
  const drawFlameLayer = (scale: number, offsetY: number, fill: string, strokeWidth: number) => {
    ctx.save();
    ctx.translate(256, 295 + offsetY);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.moveTo(-162, 130);
    ctx.quadraticCurveTo(-208, 42, -165, -24);
    ctx.quadraticCurveTo(-194, -84, -140, -138);
    ctx.quadraticCurveTo(-122, -96, -98, -124);
    ctx.quadraticCurveTo(-78, -214, -16, -244);
    ctx.quadraticCurveTo(10, -188, 34, -218);
    ctx.quadraticCurveTo(96, -208, 114, -124);
    ctx.quadraticCurveTo(156, -146, 168, -74);
    ctx.quadraticCurveTo(208, -18, 174, 58);
    ctx.quadraticCurveTo(192, 118, 142, 152);
    ctx.quadraticCurveTo(0, 184, -162, 130);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (strokeWidth > 0) {
      ctx.lineWidth = strokeWidth;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
    ctx.restore();
  };

  drawFlameLayer(1.0, 0, '#ff3b00', 11);
  drawFlameLayer(0.84, 18, '#ff9500', 0);
  drawFlameLayer(0.66, 36, '#ffe45e', 0);
}

function drawSwimGoggles(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  // Goggle strap wrapping top of forehead
  ctx.beginPath();
  ctx.moveTo(156, 178);
  ctx.quadraticCurveTo(258, 134, 362, 172);
  ctx.lineTo(368, 200);
  ctx.quadraticCurveTo(258, 162, 148, 204);
  ctx.closePath();
  fillAndStroke(ctx, '#00b4d8', 10);

  // Two yellow goggle frames with cyan glossy lenses pushed up on forehead
  const drawLens = (cx: number, cy: number, rx: number, ry: number, rot: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);

    // Outer sunny yellow frame
    ctx.beginPath();
    ctx.ellipse(0, 0, rx + 10, ry + 10, 0, 0, Math.PI * 2);
    fillAndStroke(ctx, '#ffd166', 9);

    // Glossy cyan glass lens
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#72efdd';
    ctx.fill();

    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#00b4d8';
    ctx.fillRect(-rx, 0, rx * 2, ry + 4);
    // Diagonal cartoon glass shine stripes
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath();
    ctx.moveTo(-rx * 0.45, -ry * 1.2);
    ctx.lineTo(-rx * 0.05, -ry * 1.2);
    ctx.lineTo(-rx * 0.65, ry * 1.2);
    ctx.lineTo(-rx * 1.05, ry * 1.2);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(rx * 0.12, -ry * 1.2);
    ctx.lineTo(rx * 0.3, -ry * 1.2);
    ctx.lineTo(-rx * 0.3, ry * 1.2);
    ctx.lineTo(-rx * 0.48, ry * 1.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.lineWidth = 7;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
  };

  drawLens(234, 152, 34, 24, -0.14);
  drawLens(324, 156, 31, 23, 0.1);

  // Center bridge connector
  ctx.beginPath();
  ctx.roundRect(270, 144, 20, 14, 6);
  fillAndStroke(ctx, '#ff9f1c', 7);
  ctx.restore();
}

function drawPotatoFace(ctx: CanvasRenderingContext2D, mood: PotatoMood): void {
  // Face sits slightly right-of-center so Potato unmistakably looks RIGHT
  const leftEyeX = 242;
  const rightEyeX = 326;
  const eyeY = 266;
  const mouthX = 286;
  const mouthY = 344;

  if (mood === 'dazed') {
    for (const x of [leftEyeX, rightEyeX]) {
      ctx.beginPath();
      ctx.ellipse(x, eyeY, 29, 26, -.12, 0, Math.PI * 2);
      fillAndStroke(ctx, '#fff2ce', 7);
      ctx.beginPath();
      for (let i = 0; i <= 42; i++) {
        const angle = i * .21;
        const radius = 1 + i * .43;
        const px = x + radius * Math.cos(angle);
        const py = eyeY + radius * Math.sin(angle);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(mouthX - 22, mouthY);
    ctx.quadraticCurveTo(mouthX - 10, mouthY - 11, mouthX, mouthY);
    ctx.quadraticCurveTo(mouthX + 12, mouthY + 12, mouthX + 24, mouthY);
    ctx.lineWidth = 8;
    ctx.stroke();
    return;
  }

  if (mood === 'hurt') {
    // Tightly squeezed wincing > < eyes
    ctx.save();
    ctx.lineWidth = 13;
    ctx.strokeStyle = INK;

    // Left eye `>`
    ctx.beginPath();
    ctx.moveTo(leftEyeX - 24, eyeY - 22);
    ctx.lineTo(leftEyeX + 14, eyeY);
    ctx.lineTo(leftEyeX - 24, eyeY + 22);
    ctx.stroke();

    // Right eye `<`
    ctx.beginPath();
    ctx.moveTo(rightEyeX + 22, eyeY - 22);
    ctx.lineTo(rightEyeX - 14, eyeY);
    ctx.lineTo(rightEyeX + 22, eyeY + 22);
    ctx.stroke();

    // Open surprised O-mouth
    ctx.beginPath();
    ctx.ellipse(mouthX, mouthY + 4, 26, 32, 0, 0, Math.PI * 2);
    fillAndStroke(ctx, '#5c1623', 10);

    // Cute pink tongue inside
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(mouthX, mouthY + 4, 21, 27, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(mouthX + 2, mouthY + 24, 20, 14, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ff6b8b';
    ctx.fill();
    ctx.restore();
    ctx.restore();
    return;
  }

  if (mood === 'happy') {
    // Rosy cheerful cheeks
    ctx.fillStyle = 'rgba(255, 110, 120, 0.45)';
    ctx.beginPath();
    ctx.ellipse(leftEyeX - 22, eyeY + 34, 24, 14, 0, 0, Math.PI * 2);
    ctx.ellipse(rightEyeX + 20, eyeY + 34, 21, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Joyful upturned happy cartoon crescent eyes
    ctx.lineWidth = 13;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(leftEyeX, eyeY + 12, 24, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rightEyeX, eyeY + 12, 22, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    // Happy raised eyebrows
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(leftEyeX, eyeY - 12, 28, Math.PI * 1.2, Math.PI * 1.78);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rightEyeX, eyeY - 12, 25, Math.PI * 1.22, Math.PI * 1.8);
    ctx.stroke();

    // Big triumphant open grin!
    ctx.beginPath();
    ctx.moveTo(mouthX - 58, mouthY - 14);
    ctx.quadraticCurveTo(mouthX, mouthY - 4, mouthX + 54, mouthY - 18);
    ctx.quadraticCurveTo(mouthX + 46, mouthY + 48, mouthX - 4, mouthY + 46);
    ctx.quadraticCurveTo(mouthX - 52, mouthY + 42, mouthX - 58, mouthY - 14);
    ctx.closePath();
    ctx.fillStyle = '#6e1627';
    ctx.fill();

    ctx.save();
    ctx.clip();
    // Bright white top teeth row
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(mouthX - 62, mouthY - 24, 124, 22);
    // Happy pink tongue
    ctx.fillStyle = '#ff6b8b';
    ctx.beginPath();
    ctx.ellipse(mouthX, mouthY + 36, 36, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = 10;
    ctx.strokeStyle = INK;
    ctx.stroke();
    return;
  }

  // GRUMPY, ANGRY, FURIOUS cheeks
  if (mood === 'angry' || mood === 'furious') {
    const blushColor = mood === 'furious' ? 'rgba(255, 42, 20, 0.58)' : 'rgba(235, 65, 45, 0.45)';
    ctx.fillStyle = blushColor;
    ctx.beginPath();
    ctx.ellipse(leftEyeX - 24, eyeY + 34, 28, 16, -0.1, 0, Math.PI * 2);
    ctx.ellipse(rightEyeX + 18, eyeY + 32, 24, 15, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Expressive Eyes
  const eyeScale = mood === 'furious' ? 1.15 : 1.0;
  const drawGlaringEye = (cx: number, cy: number, rx: number, ry: number, browSlope: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * eyeScale, ry * eyeScale, 0, 0, Math.PI * 2);
    ctx.fillStyle = mood === 'furious' ? '#fff8e0' : '#ffffff';
    ctx.fill();

    ctx.save();
    ctx.clip();
    // Fierce iris/pupil looking right
    const pupilR = mood === 'furious' ? 9 : 13;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(cx + rx * 0.28, cy + 3, pupilR, 0, Math.PI * 2);
    ctx.fill();
    // Crisp catchlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + rx * 0.42, cy - 3, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Angry upper eyelid slice matching brow slope
    if (mood !== 'furious') {
      ctx.fillStyle = '#c88d55';
      ctx.beginPath();
      ctx.moveTo(cx - rx - 14, cy - ry - 14);
      ctx.lineTo(cx + rx + 14, cy - ry - 14);
      ctx.lineTo(cx + rx + 14, cy - ry * 0.35 + browSlope * 18);
      ctx.lineTo(cx - rx - 14, cy - ry * 0.35 - browSlope * 18);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * eyeScale, ry * eyeScale, 0, 0, Math.PI * 2);
    ctx.lineWidth = 9;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
  };

  drawGlaringEye(leftEyeX, eyeY, 27, 29, 1);
  drawGlaringEye(rightEyeX, eyeY, 24, 27, -1);

  // Bold V-Eyebrows
  const browDrop = mood === 'grumpy' ? 18 : mood === 'angry' ? 28 : 34;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = mood === 'grumpy' ? 16 : 19;
  ctx.lineCap = 'round';
  // Left eyebrow sloping down-right
  ctx.beginPath();
  ctx.moveTo(leftEyeX - 42, eyeY - 40);
  ctx.lineTo(leftEyeX + 36, eyeY - 38 + browDrop);
  ctx.stroke();
  // Right eyebrow sloping down-left
  ctx.beginPath();
  ctx.moveTo(rightEyeX + 38, eyeY - 42);
  ctx.lineTo(rightEyeX - 34, eyeY - 38 + browDrop);
  ctx.stroke();

  // Angry forehead scowl wrinkle between brows
  if (mood === 'angry' || mood === 'furious') {
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(286, eyeY - 36);
    ctx.lineTo(286, eyeY - 12);
    ctx.stroke();
  }
  ctx.restore();

  // Mouth per mood
  if (mood === 'grumpy') {
    // Stubborn pouting scowl
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(mouthX - 42, mouthY + 14);
    ctx.quadraticCurveTo(mouthX - 4, mouthY - 16, mouthX + 38, mouthY + 10);
    ctx.lineWidth = 12;
    ctx.strokeStyle = INK;
    ctx.stroke();
    // Little chin pout line
    ctx.beginPath();
    ctx.moveTo(mouthX - 12, mouthY + 26);
    ctx.quadraticCurveTo(mouthX, mouthY + 32, mouthX + 12, mouthY + 25);
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.restore();
  } else if (mood === 'angry') {
    // Gritted teeth snarl!
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(mouthX - 54, mouthY + 8);
    ctx.quadraticCurveTo(mouthX, mouthY - 22, mouthX + 52, mouthY + 4);
    ctx.quadraticCurveTo(mouthX + 46, mouthY + 38, mouthX, mouthY + 34);
    ctx.quadraticCurveTo(mouthX - 48, mouthY + 38, mouthX - 54, mouthY + 8);
    ctx.closePath();
    ctx.fillStyle = '#fffdf7';
    ctx.fill();

    ctx.save();
    ctx.clip();
    // Horizontal teeth clench line
    ctx.beginPath();
    ctx.moveTo(mouthX - 56, mouthY + 12);
    ctx.quadraticCurveTo(mouthX, mouthY + 4, mouthX + 56, mouthY + 12);
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK;
    ctx.stroke();
    // Vertical tooth dividers
    for (const tx of [-28, -8, 12, 32]) {
      ctx.beginPath();
      ctx.moveTo(mouthX + tx, mouthY - 20);
      ctx.lineTo(mouthX + tx, mouthY + 42);
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    ctx.restore();

    ctx.lineWidth = 10;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
  } else if (mood === 'furious') {
    // Huge roaring battle mouth with fangs/teeth & tongue!
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(mouthX - 60, mouthY - 6);
    ctx.quadraticCurveTo(mouthX, mouthY - 30, mouthX + 56, mouthY - 10);
    ctx.quadraticCurveTo(mouthX + 52, mouthY + 58, mouthX, mouthY + 54);
    ctx.quadraticCurveTo(mouthX - 54, mouthY + 56, mouthX - 60, mouthY - 6);
    ctx.closePath();
    ctx.fillStyle = '#5a0e1d';
    ctx.fill();

    ctx.save();
    ctx.clip();
    // Top white teeth bar
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.moveTo(mouthX - 60, mouthY - 28);
    ctx.lineTo(mouthX + 60, mouthY - 28);
    ctx.lineTo(mouthX + 52, mouthY + 4);
    ctx.quadraticCurveTo(mouthX, mouthY - 4, mouthX - 52, mouthY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Bottom teeth bar
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.moveTo(mouthX - 54, mouthY + 62);
    ctx.lineTo(mouthX + 54, mouthY + 62);
    ctx.lineTo(mouthX + 46, mouthY + 34);
    ctx.quadraticCurveTo(mouthX, mouthY + 42, mouthX - 46, mouthY + 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Screaming pink tongue
    ctx.fillStyle = '#ff5c7c';
    ctx.beginPath();
    ctx.ellipse(mouthX, mouthY + 34, 28, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = 10;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Classic red anger vein pop on forehead!
    drawAngerVein(ctx, 184, 200, 1.05);
    ctx.restore();
  }
}

function renderPotatoCanvas(mood: PotatoMood): HTMLCanvasElement {
  const cached = potatoCanvasCache.get(mood);
  if (cached) return cached;

  const isFurious = mood === 'furious';
  const isHurt = mood === 'hurt';
  const isHappy = mood === 'happy';

  const baseTone = isFurious ? '#d8823c' : '#cb8e52';
  const shadowTone = isFurious ? '#a64d1a' : '#9c6332';

  const canvas = renderStickerSprite(
    CHAR_SIZE,
    9,
    (ctx) => {
      // 1. Furious fiery comic flames behind Potato
      if (isFurious) {
        drawPotatoFuriousFlames(ctx);
      }

      // 2. Stubby cartoon boots planted cleanly near y = 486
      drawBoot(ctx, 206, 486, { color: '#4d2d18', soleColor: '#2d180c', width: 70, height: 44 });
      drawBoot(ctx, 306, 486, { color: '#5b351d', soleColor: '#2d180c', width: 72, height: 44 });

      // 3. Cute little clenched fist on the LEFT side (right side holds swinging weapon!)
      const fistY = isHappy ? 268 : isHurt ? 296 : isFurious ? 308 : 328;
      const fistX = isHappy ? 106 : 114;
      drawFist(ctx, fistX, fistY, 34, baseTone, shadowTone, { angle: isHappy ? -0.45 : -0.15 });

      // 4. Organic lumpy russet Potato body with cel-shading & dimples
      drawCelBody(ctx, tracePotatoBody, {
        baseColor: baseTone,
        shadowColor: shadowTone,
        shadowOffsetX: 30,
        shadowOffsetY: -26,
        highlight: { x: 312, y: 192, rx: 38, ry: 18, rot: 0.42, color: 'rgba(255, 246, 224, 0.48)' },
        lineWidth: 13,
        drawDetails: (c) => {
          // Subtle warm potato skin spots & tiny dimple arcs
          c.fillStyle = isFurious ? 'rgba(128, 52, 16, 0.42)' : 'rgba(122, 74, 34, 0.42)';
          const spots: Array<[number, number, number, number]> = [
            [168, 222, 10, 7],
            [154, 294, 8, 6],
            [194, 396, 12, 8],
            [356, 368, 9, 6],
            [244, 424, 11, 7],
            [348, 212, 7, 5],
            [184, 348, 7, 5],
          ];
          for (const [sx, sy, rx, ry] of spots) {
            c.beginPath();
            c.ellipse(sx, sy, rx, ry, -0.25, 0, Math.PI * 2);
            c.fill();
          }
          // Tiny curved potato-eye dimples
          c.strokeStyle = isFurious ? 'rgba(116, 44, 12, 0.5)' : 'rgba(110, 64, 28, 0.5)';
          c.lineWidth = 5;
          c.beginPath();
          c.arc(174, 260, 12, 0.2, 1.8);
          c.stroke();
          c.beginPath();
          c.arc(334, 404, 11, 1.3, 2.7);
          c.stroke();
        },
      });

      // 5. Mood headwear / head effects
      if (isHurt) {
        // Cartoon swollen pink bump on head!
        ctx.beginPath();
        ctx.ellipse(234, 134, 34, 26, -0.15, Math.PI * 0.92, Math.PI * 2.08);
        fillAndStroke(ctx, '#ff7597', 10);
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.beginPath();
        ctx.ellipse(244, 122, 11, 6, -0.2, 0, Math.PI * 2);
        ctx.fill();
        drawDizzyStars(ctx, 252, 76);
      }

      if (isHappy) {
        drawSwimGoggles(ctx);
        drawSparkle(ctx, 136, 136, 22, '#ffe66d');
        drawSparkle(ctx, 392, 128, 18, '#72efdd');
      }

      if (isFurious) {
        drawPotatoSteamPuffs(ctx);
      }

      // 6. Hilarious expressive Potato face
      drawPotatoFace(ctx, mood);
    },
    {
      hurtFlash: isHurt,
      drawUnderGlow: isFurious
        ? (ctx) => {
            const grad = ctx.createRadialGradient(256, 266, 72, 256, 266, 232);
            grad.addColorStop(0, 'rgba(255, 115, 0, 0.72)');
            grad.addColorStop(0.55, 'rgba(255, 45, 0, 0.36)');
            grad.addColorStop(1, 'rgba(255, 30, 0, 0)');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, CHAR_SIZE, CHAR_SIZE);
          }
        : undefined,
    }
  );

  potatoCanvasCache.set(mood, canvas);
  return canvas;
}

export function createPotatoTexture(mood: PotatoMood): THREE.CanvasTexture {
  const cached = potatoTexCache.get(mood);
  if (cached) return cached;
  const tex = makeTexture(renderPotatoCanvas(mood));
  potatoTexCache.set(mood, tex);
  return tex;
}

export function getPotatoPortraitDataUrl(mood: PotatoMood): string {
  const cached = potatoPortraitCache.get(mood);
  if (cached) return cached;
  const url = canvasToPortraitUrl(renderPotatoCanvas(mood), 256);
  potatoPortraitCache.set(mood, url);
  return url;
}

// ============================================================================
// 2. FIVE DISTINCT WEAPONS (256x256, grip near bottom-left, head UP-RIGHT)
// ============================================================================
function renderWeaponCanvas(weaponId: WeaponId): HTMLCanvasElement {
  const cached = weaponCanvasCache.get(weaponId);
  if (cached) return cached;

  const canvas = renderStickerSprite(TOOL_ART.pixels, 5, (ctx) => {
    ctx.save();
    // The palm anchor is partway down the painted wrap in this local space.
    ctx.translate(TOOL_ART.originX, TOOL_ART.originY);
    ctx.rotate(TOOL_ART.rotation);

    if (weaponId === 'sword') {
      // Broad gleaming silver medieval knight blade pointing straight up in local space
      ctx.beginPath();
      ctx.moveTo(-19, -22);
      ctx.lineTo(-17, -148);
      ctx.lineTo(0, -184);
      ctx.lineTo(17, -148);
      ctx.lineTo(19, -22);
      ctx.closePath();
      ctx.fillStyle = '#e7eff7';
      ctx.fill();

      ctx.save();
      ctx.clip();
      // Left shaded steel bevel
      ctx.fillStyle = '#9db3c9';
      ctx.fillRect(-24, -190, 24, 175);
      // Center ridge gleam
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, -178, 7, 155);
      // Diagonal metallic sheen bar
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.moveTo(-24, -90);
      ctx.lineTo(24, -124);
      ctx.lineTo(24, -104);
      ctx.lineTo(-24, -70);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.lineWidth = 7;
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Center fuller line
      ctx.beginPath();
      ctx.moveTo(0, -158);
      ctx.lineTo(0, -28);
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#6f879e';
      ctx.stroke();

      // Leather-wrapped grip
      ctx.beginPath();
      ctx.roundRect(-9, -12, 18, 52, 6);
      fillAndStroke(ctx, '#724024', 7);
      // Grip wrap bands
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#3f2010';
      for (const gy of [0, 12, 24]) {
        ctx.beginPath();
        ctx.moveTo(-8, gy);
        ctx.lineTo(8, gy + 5);
        ctx.stroke();
      }

      // Ornate gold crossguard
      ctx.beginPath();
      ctx.moveTo(-40, -16);
      ctx.quadraticCurveTo(-44, -30, -24, -27);
      ctx.lineTo(24, -27);
      ctx.quadraticCurveTo(44, -30, 40, -16);
      ctx.quadraticCurveTo(36, -6, 18, -10);
      ctx.lineTo(-18, -10);
      ctx.quadraticCurveTo(-36, -6, -40, -16);
      ctx.closePath();
      fillAndStroke(ctx, '#ffca2c', 7);

      // Gold pommel with sparkling blue gem
      ctx.beginPath();
      ctx.arc(0, 46, 16, 0, Math.PI * 2);
      fillAndStroke(ctx, '#ffca2c', 7);
      ctx.beginPath();
      ctx.arc(0, 46, 9, 0, Math.PI * 2);
      fillAndStroke(ctx, '#5bc0eb', 4.5);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(3, 43, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (weaponId === 'bat') {
      // Chunky cartoon metal spikes jutting from the bat barrel
      const drawSpike = (sx: number, sy: number, rot: number, len: number) => {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(0, -len);
        ctx.lineTo(10, 0);
        ctx.closePath();
        ctx.fillStyle = '#dfe8f0';
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = '#8d9fb0';
        ctx.fillRect(-12, -len, 12, len + 2);
        ctx.restore();
        ctx.lineWidth = 6.5;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.restore();
      };

      drawSpike(-20, -138, -1.18, 30);
      drawSpike(20, -148, 1.15, 32);
      drawSpike(0, -172, 0, 28);

      // Tapered wooden baseball bat silhouette
      ctx.beginPath();
      ctx.moveTo(-9, 44);
      ctx.lineTo(-9, 10);
      ctx.quadraticCurveTo(-13, -45, -24, -124);
      ctx.bezierCurveTo(-28, -166, -16, -180, 0, -180);
      ctx.bezierCurveTo(16, -180, 28, -166, 24, -124);
      ctx.quadraticCurveTo(13, -45, 9, 10);
      ctx.lineTo(9, 44);
      ctx.closePath();
      ctx.fillStyle = '#e5a35d';
      ctx.fill();

      ctx.save();
      ctx.clip();
      // Left wood cel-shadow
      ctx.fillStyle = '#b9712f';
      ctx.fillRect(-35, -185, 30, 235);
      // Bright glossy highlight
      ctx.fillStyle = '#fae0b8';
      ctx.beginPath();
      ctx.ellipse(9, -118, 6, 48, 0.05, 0, Math.PI * 2);
      ctx.fill();
      // Red athletic grip tape on handle
      ctx.fillStyle = '#e63946';
      ctx.fillRect(-16, -24, 32, 72);
      ctx.strokeStyle = '#9e1924';
      ctx.lineWidth = 4;
      for (let gy = -18; gy <= 38; gy += 11) {
        ctx.beginPath();
        ctx.moveTo(-14, gy);
        ctx.lineTo(14, gy + 7);
        ctx.stroke();
      }
      ctx.restore();

      ctx.lineWidth = 7.5;
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Bat handle bottom knob
      ctx.beginPath();
      ctx.ellipse(0, 48, 15, 9, 0, 0, Math.PI * 2);
      fillAndStroke(ctx, '#c77f39', 7);

      // Shiny cartoon gold stars on barrel!
      drawStar(ctx, 2, -134, 15, 7, 5, '#ffd166', INK, 4.5);
      drawStar(ctx, -4, -92, 11, 5, 5, '#ffbe0b', INK, 4);
    } else if (weaponId === 'axe') {
      // Sturdy dark wooden battle-axe handle
      ctx.beginPath();
      ctx.roundRect(-10, -164, 20, 214, 8);
      ctx.fillStyle = '#6c4026';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#472816';
      ctx.fillRect(-12, -166, 10, 220);
      // Red cloth grip wrap
      ctx.fillStyle = '#e63946';
      ctx.fillRect(-12, -12, 24, 48);
      ctx.restore();
      ctx.lineWidth = 7;
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Iron butt cap
      ctx.beginPath();
      ctx.ellipse(0, 50, 14, 9, 0, 0, Math.PI * 2);
      fillAndStroke(ctx, '#8e9eae', 6.5);

      // Twin sweeping crescent steel blades!
      const drawBlade = (dir: number) => {
        ctx.save();
        ctx.scale(dir, 1);
        ctx.beginPath();
        ctx.moveTo(8, -134);
        ctx.quadraticCurveTo(34, -144, 52, -166);
        ctx.bezierCurveTo(72, -128, 70, -82, 48, -54);
        ctx.quadraticCurveTo(32, -80, 8, -92);
        ctx.closePath();

        ctx.fillStyle = '#cfdbe6';
        ctx.fill();

        ctx.save();
        ctx.clip();
        // Darker inner iron
        ctx.fillStyle = '#7e93a8';
        ctx.fillRect(0, -176, 34, 130);
        // Razor-bright outer crescent edge
        ctx.beginPath();
        ctx.moveTo(52, -166);
        ctx.bezierCurveTo(72, -128, 70, -82, 48, -54);
        ctx.lineWidth = 13;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.restore();

        ctx.lineWidth = 7;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.restore();
      };

      drawBlade(-1);
      drawBlade(1);

      // Top steel finial spike
      ctx.beginPath();
      ctx.moveTo(-12, -148);
      ctx.lineTo(0, -184);
      ctx.lineTo(12, -148);
      ctx.closePath();
      fillAndStroke(ctx, '#dfe8f0', 7);

      // Bold crimson & iron center collar
      ctx.beginPath();
      ctx.roundRect(-18, -146, 36, 56, 8);
      fillAndStroke(ctx, '#4f5d6b', 7);
      ctx.beginPath();
      ctx.arc(0, -118, 10, 0, Math.PI * 2);
      fillAndStroke(ctx, '#e63946', 4.5);
    } else if (weaponId === 'mace') {
      // Fluttering purple ribbon tails near handle grip
      ctx.beginPath();
      ctx.moveTo(-8, 6);
      ctx.quadraticCurveTo(-28, 12, -34, 32);
      ctx.lineTo(-20, 31);
      ctx.quadraticCurveTo(-17, 18, -4, 16);
      ctx.closePath();
      fillAndStroke(ctx, '#9b5de5', 6);

      ctx.beginPath();
      ctx.moveTo(-6, 12);
      ctx.quadraticCurveTo(-18, 30, -16, 48);
      ctx.lineTo(-7, 40);
      ctx.quadraticCurveTo(-9, 26, 0, 18);
      ctx.closePath();
      fillAndStroke(ctx, '#7b2cbf', 6);

      // Sturdy handle wrapped with purple ribbon
      ctx.beginPath();
      ctx.roundRect(-10, -96, 20, 146, 8);
      ctx.fillStyle = '#6c4730';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#482d1d';
      ctx.fillRect(-12, -98, 10, 152);
      // Purple ribbon criss-cross wraps
      ctx.fillStyle = '#9b5de5';
      for (const ry of [-44, -24, -4, 16]) {
        ctx.fillRect(-12, ry, 24, 11);
      }
      ctx.restore();
      ctx.lineWidth = 7;
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Iron collar & pommel
      ctx.beginPath();
      ctx.roundRect(-16, -98, 32, 16, 6);
      fillAndStroke(ctx, '#8b99a8', 6.5);
      ctx.beginPath();
      ctx.arc(0, 50, 14, 0, Math.PI * 2);
      fillAndStroke(ctx, '#8b99a8', 6.5);

      // Spiked iron ball head!
      const headY = -132;
      const headR = 36;
      const spikeAngles = [0, 0.78, 1.57, 2.36, 3.14, 3.92, 4.71, 5.5];
      for (const a of spikeAngles) {
        ctx.save();
        ctx.translate(0, headY);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(-10, -headR + 6);
        ctx.lineTo(0, -headR - 26);
        ctx.lineTo(10, -headR + 6);
        ctx.closePath();
        fillAndStroke(ctx, '#cfd9e3', 6);
        ctx.restore();
      }

      // Main dark iron sphere
      ctx.beginPath();
      ctx.arc(0, headY, headR, 0, Math.PI * 2);
      ctx.fillStyle = '#5c6675';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#363d48';
      ctx.beginPath();
      ctx.arc(-14, headY + 14, headR * 0.95, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(12, headY - 14, 13, 8, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.lineWidth = 7.5;
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Center front spike rivet
      ctx.beginPath();
      ctx.arc(6, headY - 4, 10, 0, Math.PI * 2);
      fillAndStroke(ctx, '#dce6f0', 5.5);
    } else if (weaponId === 'hammer') {
      // Thick mega hardwood handle
      ctx.beginPath();
      ctx.roundRect(-12, -110, 24, 162, 8);
      ctx.fillStyle = '#8b5128';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#5e3418';
      ctx.fillRect(-14, -112, 11, 168);
      // Gold grip bands
      ctx.fillStyle = '#ffbe0b';
      ctx.fillRect(-14, -10, 28, 12);
      ctx.fillRect(-14, 18, 28, 12);
      ctx.restore();
      ctx.lineWidth = 7.5;
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Chunky gold pommel cap
      ctx.beginPath();
      ctx.roundRect(-18, 44, 36, 16, 7);
      fillAndStroke(ctx, '#ffbe0b', 7);

      // COLOSSAL golden-steel war mallet head!
      ctx.beginPath();
      ctx.roundRect(-58, -166, 116, 72, 15);
      ctx.fillStyle = '#9aa8b8';
      ctx.fill();

      ctx.save();
      ctx.clip();
      // Cel-shadow along bottom of hammer head
      ctx.fillStyle = '#687687';
      ctx.fillRect(-60, -120, 120, 32);
      // Golden steel striking endcaps
      ctx.fillStyle = '#ffbe0b';
      ctx.fillRect(-60, -168, 22, 76);
      ctx.fillRect(38, -168, 22, 76);
      ctx.fillStyle = '#d98c00';
      ctx.fillRect(-60, -120, 22, 32);
      ctx.fillRect(38, -120, 22, 32);
      // Bright glossy metallic top sheen
      ctx.fillStyle = 'rgba(255, 255, 245, 0.58)';
      ctx.fillRect(-54, -160, 108, 13);
      ctx.restore();

      // Outer ink outline + vertical divider lines for gold endcaps
      ctx.lineWidth = 8;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-38, -166);
      ctx.lineTo(-38, -94);
      ctx.moveTo(38, -166);
      ctx.lineTo(38, -94);
      ctx.stroke();

      // Top crown finial bolt
      ctx.beginPath();
      ctx.roundRect(-16, -178, 32, 13, 6);
      fillAndStroke(ctx, '#ffbe0b', 6.5);

      // Iconic bold golden star emblem on the hammer face!
      drawStar(ctx, 0, -130, 23, 10.5, 5, '#ffd13b', INK, 5.5);
    }

    ctx.restore();
  });

  weaponCanvasCache.set(weaponId, canvas);
  return canvas;
}

export function createWeaponTexture(weaponId: WeaponId): THREE.CanvasTexture {
  const cached = weaponTexCache.get(weaponId);
  if (cached) return cached;
  const tex = makeTexture(renderWeaponCanvas(weaponId));
  weaponTexCache.set(weaponId, tex);
  return tex;
}

let weaponHand: THREE.CanvasTexture | undefined;
export function createWeaponHand(): THREE.CanvasTexture {
  if (!weaponHand) {
    const canvas = renderStickerSprite(96, 3, c => {
      drawFist(c, 48, 48, 31, '#dba069', '#995f3d', { lineWidth: 5, mirrorThumb: true });
      c.strokeStyle = '#76452e';
      c.lineWidth = 3;
      for (const x of [52, 61]) {
        c.beginPath();
        c.moveTo(x, 45); c.quadraticCurveTo(x + 3, 51, x + 1, 55); c.stroke();
      }
    });
    weaponHand = makeTexture(canvas);
  }
  return weaponHand;
}

let weaponArm: THREE.CanvasTexture | undefined;
export function createWeaponArm(): THREE.CanvasTexture {
  if (!weaponArm) {
    const [canvas, c] = createCanvas(96, 48);
    c.beginPath();
    c.roundRect(2, 4, 92, 40, 20);
    fillAndStroke(c, '#b97f4f', 4);
    c.strokeStyle = '#e8b077';
    c.lineWidth = 4;
    c.beginPath(); c.moveTo(23, 13); c.lineTo(73, 13); c.stroke();
    weaponArm = makeTexture(canvas);
  }
  return weaponArm;
}

export function getWeaponIconDataUrl(weaponId: WeaponId): string {
  const cached = weaponIconCache.get(weaponId);
  if (cached) return cached;
  const url = renderWeaponCanvas(weaponId).toDataURL('image/png');
  weaponIconCache.set(weaponId, url);
  return url;
}

// ============================================================================
// 3. SHIELD: SHINY SILVER KITCHEN POT-LID WITH WOODEN KNOB
// ============================================================================
export function createShieldTexture(): THREE.CanvasTexture {
  if (shieldTexCache) return shieldTexCache;

  const canvas = renderStickerSprite(ITEM_SIZE, 5, (ctx) => {
    const cx = 128;
    const cy = 128;
    const r = 98;

    // Outer rolled silver lid rim
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#c4d2e0';
    ctx.fill();

    ctx.save();
    ctx.clip();
    // Main gleaming domed silver surface
    ctx.beginPath();
    ctx.arc(cx, cy, r - 12, 0, Math.PI * 2);
    ctx.fillStyle = '#e4edf5';
    ctx.fill();

    // Cel shadow crescent lower-left
    ctx.fillStyle = '#9bb0c4';
    ctx.beginPath();
    ctx.arc(cx - 24, cy + 28, r * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e4edf5';
    ctx.beginPath();
    ctx.arc(cx + 10, cy - 10, r * 0.82, 0, Math.PI * 2);
    ctx.fill();

    // Diagonal shiny metallic reflection bands
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.moveTo(cx - 56, cy - 110);
    ctx.lineTo(cx - 8, cy - 110);
    ctx.lineTo(cx - 110, cy + 20);
    ctx.lineTo(cx - 110, cy - 34);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx + 20, cy - 110);
    ctx.lineTo(cx + 42, cy - 110);
    ctx.lineTo(cx - 88, cy + 72);
    ctx.lineTo(cx - 110, cy + 72);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Lid rim inner groove
    ctx.beginPath();
    ctx.arc(cx, cy, r - 14, 0, Math.PI * 2);
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#6f8499';
    ctx.stroke();

    // Outer thick dark ink outline
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = 8.5;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Metallic washer plate under center knob
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    fillAndStroke(ctx, '#9fb2c4', 6);

    // Cute chunky round wooden handle knob in the center!
    ctx.beginPath();
    ctx.arc(cx + 3, cy + 3, 25, 0, Math.PI * 2);
    ctx.fillStyle = '#c8803c';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#8c501e';
    ctx.beginPath();
    ctx.arc(cx - 7, cy + 12, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 246, 224, 0.55)';
    ctx.beginPath();
    ctx.ellipse(cx + 10, cy - 6, 8, 5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = 7;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Little screw center dot
    ctx.beginPath();
    ctx.arc(cx + 3, cy + 3, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#522c0d';
    ctx.fill();

    // Crisp shine sparkle on top-right rim
    drawSparkle(ctx, cx + 58, cy - 58, 14, '#ffffff');
  });

  shieldTexCache = makeTexture(canvas);
  return shieldTexCache;
}

// ============================================================================
// 4. TEN DISTINCT VEGGIE ENEMIES + GIANT ANGRIER BOSS VARIANTS
// ============================================================================
interface VeggieFaceConfig {
  cx: number;
  eyeY: number;
  eyeSpread: number;
  mouthY: number;
  variant: VeggieVariant;
  isBoss: boolean;
  eyeColor?: string;
  pupilColor?: string;
  browStyle?: 'angry' | 'steep' | 'sumo' | 'noble' | 'villain' | 'squint';
  mouthStyle?: 'clench' | 'frown' | 'snarl' | 'smirk' | 'grit';
  tears?: 'normal' | 'boss';
  pointyNose?: boolean;
  flameBreath?: boolean;
  goggles?: boolean;
  monocle?: boolean;
  eyeScale?: number;
}

function drawVeggieFace(ctx: CanvasRenderingContext2D, cfg: VeggieFaceConfig): void {
  const { cx, eyeY, eyeSpread, mouthY, variant, isBoss } = cfg;
  const s = cfg.eyeScale ?? 1;
  const lx = cx - eyeSpread;
  const rx = cx + eyeSpread * 0.92;
  const eyeFill = cfg.eyeColor ?? '#ffffff';
  const pupilFill = cfg.pupilColor ?? INK;

  // HURT FACE OVERRIDE (`> <` or `X X` eyes + dizzy ouch mouth)
  if (variant === 'hurt') {
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 11 * s;
    if (isBoss) {
      // Big cartoon X X dazed eyes for bosses
      for (const ex of [lx, rx]) {
        const d = 17 * s;
        ctx.beginPath();
        ctx.moveTo(ex - d, eyeY - d);
        ctx.lineTo(ex + d, eyeY + d);
        ctx.moveTo(ex + d, eyeY - d);
        ctx.lineTo(ex - d, eyeY + d);
        ctx.stroke();
      }
    } else {
      // Wincing `> <` eyes
      ctx.beginPath();
      ctx.moveTo(lx - 18 * s, eyeY - 16 * s);
      ctx.lineTo(lx + 12 * s, eyeY);
      ctx.lineTo(lx - 18 * s, eyeY + 16 * s);
      ctx.moveTo(rx + 18 * s, eyeY - 16 * s);
      ctx.lineTo(rx - 12 * s, eyeY);
      ctx.lineTo(rx + 18 * s, eyeY + 16 * s);
      ctx.stroke();
    }

    // Wavy ouch open mouth
    ctx.beginPath();
    ctx.ellipse(cx + 2, mouthY + 4, 24 * s, 20 * s, 0, 0, Math.PI * 2);
    fillAndStroke(ctx, '#5c1424', 9);
    ctx.fillStyle = '#ff7096';
    ctx.beginPath();
    ctx.ellipse(cx + 2, mouthY + 14 * s, 14 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Optional Onion tears underneath/beside eyes
  if (cfg.tears) {
    ctx.save();
    if (cfg.tears === 'boss') {
      // Giant gushing comic tear waterfalls!
      for (const [tx, dir] of [
        [lx - 16, -1],
        [rx + 16, 1],
      ] as const) {
        ctx.beginPath();
        ctx.moveTo(tx, eyeY + 10);
        ctx.quadraticCurveTo(tx + dir * 24, eyeY + 34, tx + dir * 20, eyeY + 84);
        ctx.quadraticCurveTo(tx + dir * 4, eyeY + 94, tx - dir * 8, eyeY + 76);
        ctx.quadraticCurveTo(tx - dir * 2, eyeY + 40, tx - dir * 8, eyeY + 16);
        ctx.closePath();
        fillAndStroke(ctx, '#72efdd', 6.5);
      }
    } else {
      // Single cute cartoon teardrop
      ctx.beginPath();
      ctx.moveTo(rx + 26, eyeY + 16);
      ctx.quadraticCurveTo(rx + 46, eyeY + 44, rx + 26, eyeY + 52);
      ctx.quadraticCurveTo(rx + 6, eyeY + 44, rx + 26, eyeY + 16);
      ctx.closePath();
      fillAndStroke(ctx, '#72efdd', 6);
    }
    ctx.restore();
  }

  // Eyes (either sneaky henchman goggles or expressive cartoon eyes)
  if (cfg.goggles) {
    // Celery Henchman goggles!
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(lx - 38, eyeY - 10, rx - lx + 74, 22, 8);
    fillAndStroke(ctx, '#5a189a', 8);

    for (const [ex, er] of [
      [lx, 24 * s],
      [rx, 22 * s],
    ]) {
      ctx.beginPath();
      ctx.arc(ex, eyeY, er + 7, 0, Math.PI * 2);
      fillAndStroke(ctx, '#3a4052', 7);
      ctx.beginPath();
      ctx.arc(ex, eyeY, er, 0, Math.PI * 2);
      fillAndStroke(ctx, '#ffe66d', 6);
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(ex + 5, eyeY + 2, 7.5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + 8, eyeY - 4, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    const ry = (cfg.browStyle === 'squint' ? 17 : 23) * s * (variant === 'attack' ? 1.12 : 1);
    const rxL = 22 * s;
    const rxR = 20 * s;

    for (const [ex, erw] of [
      [lx, rxL],
      [rx, rxR],
    ]) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, erw, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = eyeFill;
      ctx.fill();

      ctx.save();
      ctx.clip();
      // Pupil glancing right
      ctx.fillStyle = pupilFill;
      ctx.beginPath();
      ctx.arc(ex + erw * 0.28, eyeY + 2, (isBoss ? 9.5 : 10.5) * s, 0, Math.PI * 2);
      ctx.fill();
      // Catchlight dot
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + erw * 0.42, eyeY - 3, 4 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.ellipse(ex, eyeY, erw, ry, 0, 0, Math.PI * 2);
      ctx.lineWidth = 8.5;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Evil Celery Boss Golden Monocle over the right eye!
  if (cfg.monocle) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(rx + 2, eyeY, 30 * s, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(220, 250, 255, 0.25)';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#ffd13b';
    ctx.stroke();

    // Hanging golden monocle chain
    ctx.beginPath();
    ctx.moveTo(rx + 28 * s, eyeY + 10);
    ctx.quadraticCurveTo(rx + 48 * s, eyeY + 58, rx + 26 * s, eyeY + 108);
    ctx.lineWidth = 8;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#ffd13b';
    ctx.stroke();
    ctx.restore();
  }

  // Expressive Angry Eyebrows
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  const browW = (cfg.browStyle === 'sumo' || isBoss ? 17 : 13) * s;
  ctx.lineWidth = browW;
  const drop = cfg.browStyle === 'villain' || cfg.browStyle === 'steep' || isBoss ? 24 * s : 16 * s;

  if (cfg.browStyle === 'sumo') {
    // Thick connected unibrow V
    ctx.beginPath();
    ctx.moveTo(lx - 32 * s, eyeY - 28 * s);
    ctx.lineTo(cx, eyeY - 6 * s);
    ctx.lineTo(rx + 30 * s, eyeY - 30 * s);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(lx - 30 * s, eyeY - 30 * s);
    ctx.lineTo(lx + 28 * s, eyeY - 28 * s + drop);
    ctx.moveTo(rx + 28 * s, eyeY - 32 * s);
    ctx.lineTo(rx - 26 * s, eyeY - 28 * s + drop);
    ctx.stroke();
  }
  ctx.restore();

  // Parsnip's iconic long pointy nose
  if (cfg.pointyNose) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx + 8, eyeY + 14);
    ctx.lineTo(cx + 76, eyeY + 26);
    ctx.lineTo(cx + 10, eyeY + 42);
    ctx.closePath();
    fillAndStroke(ctx, '#f3e5c3', 9);
    ctx.restore();
  }

  // Mouth (attack variant overrides with wide roaring battle mouth!)
  ctx.save();
  if (variant === 'attack') {
    ctx.beginPath();
    ctx.moveTo(cx - 46 * s, mouthY - 6);
    ctx.quadraticCurveTo(cx, mouthY - 24 * s, cx + 44 * s, mouthY - 8);
    ctx.quadraticCurveTo(cx + 42 * s, mouthY + 44 * s, cx, mouthY + 42 * s);
    ctx.quadraticCurveTo(cx - 44 * s, mouthY + 44 * s, cx - 46 * s, mouthY - 6);
    ctx.closePath();
    ctx.fillStyle = '#5c1020';
    ctx.fill();

    ctx.save();
    ctx.clip();
    // Sharp white battle teeth
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.moveTo(cx - 44 * s, mouthY - 16 * s);
    ctx.lineTo(cx - 24 * s, mouthY + 6 * s);
    ctx.lineTo(cx - 10 * s, mouthY - 10 * s);
    ctx.lineTo(cx + 10 * s, mouthY + 6 * s);
    ctx.lineTo(cx + 26 * s, mouthY - 10 * s);
    ctx.lineTo(cx + 44 * s, mouthY + 2 * s);
    ctx.lineTo(cx + 46 * s, mouthY - 26 * s);
    ctx.lineTo(cx - 46 * s, mouthY - 26 * s);
    ctx.closePath();
    ctx.fill();
    // Tongue
    ctx.fillStyle = '#ff6b8b';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 32 * s, 24 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = 9;
    ctx.strokeStyle = INK;
    ctx.stroke();
  } else if (cfg.mouthStyle === 'snarl' || (isBoss && cfg.mouthStyle !== 'smirk')) {
    // Jagged menacing snarling grin
    ctx.beginPath();
    ctx.moveTo(cx - 46 * s, mouthY + 4);
    ctx.quadraticCurveTo(cx, mouthY - 18 * s, cx + 46 * s, mouthY + 2);
    ctx.quadraticCurveTo(cx + 40 * s, mouthY + 34 * s, cx, mouthY + 28 * s);
    ctx.quadraticCurveTo(cx - 42 * s, mouthY + 34 * s, cx - 46 * s, mouthY + 4);
    ctx.closePath();
    ctx.fillStyle = '#591020';
    ctx.fill();

    ctx.save();
    ctx.clip();
    // Jagged white fangs
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.moveTo(cx - 48 * s, mouthY - 18 * s);
    ctx.lineTo(cx + 48 * s, mouthY - 18 * s);
    ctx.lineTo(cx + 38 * s, mouthY + 12 * s);
    ctx.lineTo(cx + 22 * s, mouthY - 2 * s);
    ctx.lineTo(cx + 8 * s, mouthY + 14 * s);
    ctx.lineTo(cx - 8 * s, mouthY - 2 * s);
    ctx.lineTo(cx - 24 * s, mouthY + 14 * s);
    ctx.lineTo(cx - 38 * s, mouthY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = 9;
    ctx.strokeStyle = INK;
    ctx.stroke();
  } else if (cfg.mouthStyle === 'smirk') {
    // Devious sharp-toothed cartoon smirk!
    ctx.beginPath();
    ctx.moveTo(cx - 44 * s, mouthY + 12);
    ctx.quadraticCurveTo(cx + 4, mouthY + 24 * s, cx + 48 * s, mouthY - 14 * s);
    ctx.quadraticCurveTo(cx + 44 * s, mouthY + 30 * s, cx - 2, mouthY + 32 * s);
    ctx.quadraticCurveTo(cx - 36 * s, mouthY + 30 * s, cx - 44 * s, mouthY + 12);
    ctx.closePath();
    ctx.fillStyle = '#fffdf7';
    ctx.fill();

    ctx.save();
    ctx.clip();
    // Teeth dividers
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    for (const tx of [-18, 0, 18, 34]) {
      ctx.beginPath();
      ctx.moveTo(cx + tx * s, mouthY - 18 * s);
      ctx.lineTo(cx + (tx - 3) * s, mouthY + 38 * s);
      ctx.stroke();
    }
    ctx.restore();

    ctx.lineWidth = 8.5;
    ctx.strokeStyle = INK;
    ctx.stroke();
  } else if (cfg.mouthStyle === 'clench' || cfg.mouthStyle === 'grit') {
    // Gritted angry teeth bar
    ctx.beginPath();
    ctx.roundRect(cx - 38 * s, mouthY - 6 * s, 76 * s, 26 * s, 10);
    fillAndStroke(ctx, '#fffdf7', 8.5);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(cx - 36 * s, mouthY + 7 * s);
    ctx.lineTo(cx + 36 * s, mouthY + 7 * s);
    for (const tx of [-16, 0, 16]) {
      ctx.moveTo(cx + tx * s, mouthY - 6 * s);
      ctx.lineTo(cx + tx * s, mouthY + 20 * s);
    }
    ctx.stroke();
  } else {
    // Classic fierce cartoon frown
    ctx.beginPath();
    ctx.moveTo(cx - 34 * s, mouthY + 14 * s);
    ctx.quadraticCurveTo(cx, mouthY - 14 * s, cx + 34 * s, mouthY + 12 * s);
    ctx.lineWidth = 10;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  // Spicy chili flame breath curl out mouth corner!
  if (cfg.flameBreath) {
    ctx.beginPath();
    ctx.moveTo(cx + 38, mouthY + 6);
    ctx.bezierCurveTo(cx + 68, mouthY - 14, cx + 96, mouthY + 6, cx + 114, mouthY - 16);
    ctx.bezierCurveTo(cx + 104, mouthY + 26, cx + 70, mouthY + 34, cx + 40, mouthY + 18);
    ctx.closePath();
    fillAndStroke(ctx, '#ff9f1c', 7);
    ctx.beginPath();
    ctx.moveTo(cx + 46, mouthY + 10);
    ctx.quadraticCurveTo(cx + 76, mouthY + 4, cx + 92, mouthY - 4);
    ctx.quadraticCurveTo(cx + 76, mouthY + 20, cx + 48, mouthY + 16);
    ctx.closePath();
    ctx.fillStyle = '#ffe66d';
    ctx.fill();
  }

  ctx.restore();
}

// --- Individual Veggie Renderers ---

function drawCarrot(ctx: CanvasRenderingContext2D, isBoss: boolean, variant: VeggieVariant): void {
  // Leafy green hair tuft (extra spiky Mohawk for Boss!)
  const drawLeaf = (x: number, y: number, angle: number, w: number, h: number, color: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-w, -h * 0.55, 0, -h);
    ctx.quadraticCurveTo(w, -h * 0.55, 0, 0);
    ctx.closePath();
    fillAndStroke(ctx, color, 10);
    ctx.restore();
  };

  if (isBoss) {
    drawLeaf(210, 144, -0.75, 26, 92, '#2b9348');
    drawLeaf(296, 142, 0.72, 26, 94, '#2b9348');
    drawLeaf(232, 138, -0.32, 30, 98, '#38b000');
    drawLeaf(276, 138, 0.3, 30, 98, '#38b000');
    drawLeaf(254, 136, 0, 32, 102, '#52d11b');
  } else {
    drawLeaf(228, 146, -0.58, 24, 82, '#2b9348');
    drawLeaf(282, 146, 0.52, 24, 84, '#2b9348');
    drawLeaf(256, 140, 0.04, 28, 92, '#38b000');
  }

  // Boots at y = 485
  drawBoot(ctx, 212, 485, { color: '#3b6e22', soleColor: '#1f3d12', width: 64, height: 40 });
  drawBoot(ctx, 294, 485, { color: '#4c8c2b', soleColor: '#1f3d12', width: 66, height: 40 });

  // Left trailing fist
  const armLift = variant === 'attack' ? -30 : 0;
  drawFist(ctx, 136, 306 + armLift, 28, '#ff7b1c', '#d44d00', { angle: -0.2 });

  // Tapered vibrant orange carrot body
  const trace = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.moveTo(256, 134);
    c.bezierCurveTo(334, 134, 372, 184, 360, 266);
    c.bezierCurveTo(346, 348, 312, 434, 256, 456);
    c.bezierCurveTo(198, 434, 166, 348, 152, 266);
    c.bezierCurveTo(140, 184, 178, 134, 256, 134);
    c.closePath();
  };

  drawCelBody(ctx, trace, {
    baseColor: '#ff7b1c',
    shadowColor: '#d94d04',
    shadowOffsetX: 30,
    shadowOffsetY: -22,
    highlight: { x: 312, y: 204, rx: 22, ry: 48, rot: 0.14, color: 'rgba(255, 224, 170, 0.55)' },
    lineWidth: 12,
    drawDetails: (c) => {
      // Crisp horizontal carrot root lines
      c.strokeStyle = '#b83c00';
      c.lineWidth = 7;
      const lines: Array<[number, number, number]> = [
        [168, 256, 56],
        [302, 296, 48],
        [182, 336, 62],
        [282, 378, 44],
        [210, 412, 54],
      ];
      for (const [lx, ly, len] of lines) {
        c.beginPath();
        c.moveTo(lx, ly);
        c.quadraticCurveTo(lx + len * 0.5, ly + 8, lx + len, ly);
        c.stroke();
      }
    },
  });

  // Front fist
  drawFist(ctx, 362, 326 + armLift, 28, '#ff7b1c', '#d44d00', { angle: 0.25, mirrorThumb: true });

  // Boss red martial-arts headband & anger vein/scar!
  if (isBoss) {
    drawHeadband(ctx, 164, 352, 184, 30, '#e63946', { stripeColor: '#ffd166' });
    drawAngerVein(ctx, 198, 232, 0.9);
  }

  drawVeggieFace(ctx, {
    cx: 274,
    eyeY: 256,
    eyeSpread: 38,
    mouthY: 326,
    variant,
    isBoss,
    eyeColor: isBoss ? '#fff4b8' : '#ffffff',
    browStyle: isBoss ? 'steep' : 'angry',
    mouthStyle: isBoss ? 'snarl' : 'clench',
  });

  if (isBoss && variant !== 'hurt') {
    // Battle scar across left eye brow
    ctx.beginPath();
    ctx.moveTo(222, 220);
    ctx.lineTo(246, 286);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#991b1b';
    ctx.stroke();
  }

  if (variant === 'attack') {
    drawRoarActionLines(ctx, 266, 240, 152);
  }
}

function drawParsnip(ctx: CanvasRenderingContext2D, isBoss: boolean, variant: VeggieVariant): void {
  // Thin green leafy crown tuft
  const leafCount = isBoss ? 5 : 3;
  for (let i = 0; i < leafCount; i++) {
    const t = (i / (leafCount - 1 || 1)) * 2 - 1;
    ctx.save();
    ctx.translate(256 + t * 24, 134);
    ctx.rotate(t * 0.65);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-18, -56, 0, isBoss ? -102 : -84);
    ctx.quadraticCurveTo(18, -56, 0, 0);
    ctx.closePath();
    fillAndStroke(ctx, i % 2 === 0 ? '#6a994e' : '#4a7c38', 9);
    ctx.restore();
  }

  // Slender boots
  drawBoot(ctx, 214, 485, { color: '#5c4b37', soleColor: '#362a1d', width: 62, height: 38 });
  drawBoot(ctx, 294, 485, { color: '#6e5a42', soleColor: '#362a1d', width: 64, height: 38 });

  const armLift = variant === 'attack' ? -28 : 0;
  drawFist(ctx, 136, 304 + armLift, 26, '#f3e5c3', '#cbb381');

  // Ivory/cream spiky tapered root body
  const trace = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.moveTo(256, 126);
    c.bezierCurveTo(334, 128, 368, 174, 354, 248);
    c.bezierCurveTo(338, 326, 312, 412, 258, 464);
    c.bezierCurveTo(202, 412, 174, 328, 158, 248);
    c.bezierCurveTo(144, 174, 178, 128, 256, 126);
    c.closePath();
  };

  drawCelBody(ctx, trace, {
    baseColor: '#f5e8c8',
    shadowColor: '#d1b988',
    shadowOffsetX: 28,
    shadowOffsetY: -18,
    highlight: { x: 306, y: 194, rx: 20, ry: 44, rot: 0.12, color: 'rgba(255, 255, 248, 0.7)' },
    lineWidth: 12,
    drawDetails: (c) => {
      c.strokeStyle = '#b99f6c';
      c.lineWidth = 6;
      for (const [lx, ly, len] of [
        [176, 212, 60],
        [292, 286, 48],
        [188, 338, 66],
        [224, 396, 56],
      ]) {
        c.beginPath();
        c.moveTo(lx, ly);
        c.quadraticCurveTo(lx + len * 0.5, ly + 8, lx + len, ly);
        c.stroke();
      }
    },
  });

  drawFist(ctx, 358, 322 + armLift, 26, '#f3e5c3', '#cbb381', { mirrorThumb: true });

  if (isBoss) {
    drawCrown(ctx, 256, 146, 134, 68, { gemColor: '#38b000' });
  }

  drawVeggieFace(ctx, {
    cx: 274,
    eyeY: 238,
    eyeSpread: 36,
    mouthY: 318,
    variant,
    isBoss,
    eyeColor: isBoss ? '#ffee32' : '#ffffff',
    pupilColor: isBoss ? '#9b111e' : INK,
    browStyle: isBoss ? 'villain' : 'angry',
    mouthStyle: isBoss ? 'snarl' : 'frown',
    pointyNose: true,
  });

  if (variant === 'attack') {
    drawRoarActionLines(ctx, 266, 232, 150);
  }
}

function drawOnion(ctx: CanvasRenderingContext2D, isBoss: boolean, variant: VeggieVariant): void {
  // Curled green onion sprouts on top
  const drawSprout = (sx: number, sy: number, flip: number, tall: number) => {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(flip, 1);
    ctx.beginPath();
    ctx.moveTo(-12, 14);
    ctx.quadraticCurveTo(-22, -tall * 0.6, 14, -tall);
    ctx.quadraticCurveTo(44, -tall * 1.05, 38, -tall * 0.72);
    ctx.quadraticCurveTo(18, -tall * 0.82, 12, -tall * 0.45);
    ctx.quadraticCurveTo(10, -10, 12, 14);
    ctx.closePath();
    fillAndStroke(ctx, '#70e000', 10);
    ctx.restore();
  };

  drawSprout(246, 126, 1, isBoss ? 96 : 80);
  drawSprout(266, 128, -1, isBoss ? 86 : 66);

  // Boss layered onion-petal crown flaring at top!
  if (isBoss) {
    drawCrown(ctx, 256, 146, 146, 74, { gemColor: '#b5179e', goldColor: '#ffbe0b' });
  }

  drawBoot(ctx, 206, 485, { color: '#5c1f49', soleColor: '#330f28', width: 68, height: 42 });
  drawBoot(ctx, 304, 485, { color: '#75295e', soleColor: '#330f28', width: 70, height: 42 });

  const armLift = variant === 'attack' ? -28 : 0;
  drawFist(ctx, 114, 320 + armLift, 30, '#b23d81', '#7a2055');

  // Round teardrop onion bulb silhouette
  const trace = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.moveTo(256, 120);
    c.bezierCurveTo(286, 166, 396, 204, 394, 314);
    c.bezierCurveTo(392, 412, 336, 456, 256, 456);
    c.bezierCurveTo(176, 456, 118, 412, 118, 314);
    c.bezierCurveTo(116, 204, 226, 166, 256, 120);
    c.closePath();
  };

  drawCelBody(ctx, trace, {
    baseColor: '#b03c80',
    shadowColor: '#7e2258',
    shadowOffsetX: 34,
    shadowOffsetY: -22,
    highlight: { x: 326, y: 244, rx: 24, ry: 46, rot: -0.35, color: 'rgba(255, 226, 245, 0.55)' },
    lineWidth: 12,
    drawDetails: (c) => {
      // Classic layered pale-pink vertical onion stripes!
      c.strokeStyle = 'rgba(248, 212, 236, 0.72)';
      c.lineWidth = 10;
      for (const offset of [-84, -44, 0, 44, 84]) {
        c.beginPath();
        c.moveTo(256, 124);
        c.quadraticCurveTo(256 + offset * 1.48, 300, 256 + offset * 0.52, 458);
        c.stroke();
      }
      // Pale pink bulb highlight sheen at lower center
      c.fillStyle = 'rgba(245, 208, 230, 0.28)';
      c.beginPath();
      c.ellipse(268, 314, 92, 108, 0, 0, Math.PI * 2);
      c.fill();
    },
  });

  drawFist(ctx, 384, 332 + armLift, 30, '#b23d81', '#7a2055', { mirrorThumb: true });

  drawVeggieFace(ctx, {
    cx: 274,
    eyeY: 294,
    eyeSpread: 42,
    mouthY: 368,
    variant,
    isBoss,
    eyeColor: isBoss ? '#f5b8ff' : '#e6f9ff',
    browStyle: isBoss ? 'steep' : 'angry',
    mouthStyle: isBoss ? 'snarl' : 'frown',
    tears: isBoss ? 'boss' : 'normal',
  });

  if (variant === 'attack') {
    drawRoarActionLines(ctx, 266, 260, 156);
  }
}

function drawSprout(ctx: CanvasRenderingContext2D, isBoss: boolean, variant: VeggieVariant): void {
  // Cute tiny stubby boots
  drawBoot(ctx, 208, 485, { color: '#2b5917', soleColor: '#17330a', width: 64, height: 40 });
  drawBoot(ctx, 302, 485, { color: '#3b7520', soleColor: '#17330a', width: 66, height: 40 });

  // Boss armored spiky outer leaves sticking out like fierce pauldrons!
  if (isBoss) {
    const spikes: Array<[number, number, number]> = [
      [130, 218, -0.95],
      [114, 304, -1.45],
      [386, 218, 0.95],
      [398, 304, 1.45],
      [194, 148, -0.45],
      [320, 148, 0.45],
      [256, 132, 0],
    ];
    for (const [sx, sy, rot] of spikes) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(-28, 36);
      ctx.quadraticCurveTo(-24, -22, 0, -68);
      ctx.quadraticCurveTo(24, -22, 28, 36);
      ctx.closePath();
      fillAndStroke(ctx, '#2f6818', 10);
      ctx.restore();
    }
  }

  const armLift = variant === 'attack' ? -24 : 0;
  drawFist(ctx, 114, 336 + armLift, 28, '#70c143', '#3f7d20');

  // Chubby round green cabbage ball body
  const trace = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.ellipse(256, 302, 138, 136, 0, 0, Math.PI * 2);
  };

  drawCelBody(ctx, trace, {
    baseColor: '#76c846',
    shadowColor: '#448422',
    shadowOffsetX: 30,
    shadowOffsetY: -26,
    highlight: { x: 320, y: 222, rx: 32, ry: 18, rot: 0.5, color: 'rgba(225, 255, 190, 0.65)' },
    lineWidth: 13,
    drawDetails: (c) => {
      // Overlapping crispy cabbage leaf folds!
      c.strokeStyle = '#2d5c16';
      c.lineWidth = 8;
      // Left embracing leaf
      c.beginPath();
      c.moveTo(132, 232);
      c.quadraticCurveTo(206, 274, 184, 434);
      c.stroke();
      // Right embracing leaf
      c.beginPath();
      c.moveTo(378, 224);
      c.quadraticCurveTo(324, 282, 344, 434);
      c.stroke();
      // Top crispy folded cabbage crown swirl
      c.fillStyle = '#b5e48c';
      c.beginPath();
      c.moveTo(164, 204);
      c.quadraticCurveTo(256, 152, 348, 206);
      c.quadraticCurveTo(298, 238, 256, 212);
      c.quadraticCurveTo(212, 238, 164, 204);
      c.closePath();
      c.fill();
      c.stroke();
    },
  });

  drawFist(ctx, 386, 344 + armLift, 28, '#70c143', '#3f7d20', { mirrorThumb: true });

  drawVeggieFace(ctx, {
    cx: 274,
    eyeY: 292,
    eyeSpread: 44,
    mouthY: 364,
    variant,
    isBoss,
    eyeColor: isBoss ? '#ff3352' : '#ffffff',
    pupilColor: isBoss ? '#fff2b2' : INK,
    browStyle: isBoss ? 'steep' : 'sumo',
    mouthStyle: isBoss ? 'snarl' : 'grit',
    eyeScale: 1.08,
  });

  if (variant === 'attack') {
    drawRoarActionLines(ctx, 266, 274, 154);
  }
}

function drawBroccoli(ctx: CanvasRenderingContext2D, isBoss: boolean, variant: VeggieVariant): void {
  // Chunky sumo boots
  drawBoot(ctx, 198, 485, { color: '#1b4332', soleColor: '#0e241b', width: 74, height: 44 });
  drawBoot(ctx, 312, 485, { color: '#265943', soleColor: '#0e241b', width: 76, height: 44 });

  // Beefy stalk arms!
  const armLift = variant === 'attack' ? -34 : 0;
  drawFist(ctx, 120, 336 + armLift, isBoss ? 40 : 34, '#74c69d', '#47946e');

  // Thick stout pale-green broccoli stalk torso
  const traceStalk = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.moveTo(176, 240);
    c.lineTo(336, 240);
    c.quadraticCurveTo(352, 348, 338, 444);
    c.quadraticCurveTo(256, 464, 174, 444);
    c.quadraticCurveTo(160, 348, 176, 240);
    c.closePath();
  };

  drawCelBody(ctx, traceStalk, {
    baseColor: '#7fd1a6',
    shadowColor: '#529c76',
    shadowOffsetX: 28,
    shadowOffsetY: -12,
    lineWidth: 12,
    drawDetails: (c) => {
      // Fibrous stalk lines
      c.strokeStyle = '#408260';
      c.lineWidth = 6;
      for (const sx of [204, 246, 304]) {
        c.beginPath();
        c.moveTo(sx, 268);
        c.quadraticCurveTo(sx - 6, 360, sx + 4, 442);
        c.stroke();
      }
      // Boss golden championship sumo belt around waist!
      if (isBoss) {
        c.fillStyle = '#ffbe0b';
        c.fillRect(156, 386, 200, 36);
        c.lineWidth = 8;
        c.strokeStyle = INK;
        c.strokeRect(156, 386, 200, 36);
        // Championship ruby buckle
        c.beginPath();
        c.arc(272, 404, 18, 0, Math.PI * 2);
        fillAndStroke(ctx, '#e63946', 6);
      }
    },
  });

  // Big puffy dark-green bushy broccoli afro crown!
  const puffs: Array<[number, number, number]> = isBoss
    ? [
        [134, 212, 62],
        [378, 210, 62],
        [168, 146, 68],
        [344, 146, 68],
        [256, 114, 78],
        [214, 178, 64],
        [298, 178, 64],
        [256, 202, 68],
      ]
    : [
        [152, 214, 54],
        [360, 212, 54],
        [192, 154, 60],
        [320, 154, 60],
        [256, 134, 68],
        [256, 206, 60],
      ];

  // Outer black silhouette for the puffy cloud afro
  ctx.save();
  ctx.fillStyle = INK;
  for (const [px, py, pr] of puffs) {
    ctx.beginPath();
    ctx.arc(px, py, pr + 11, 0, Math.PI * 2);
    ctx.fill();
  }
  // Base dark broccoli green fill
  ctx.fillStyle = '#2d6a4f';
  for (const [px, py, pr] of puffs) {
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }
  // Deep shadow underside florets
  ctx.fillStyle = '#1b4332';
  for (const [px, py, pr] of puffs) {
    ctx.beginPath();
    ctx.arc(px - 10, py + 12, pr * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }
  // Bright broccoli highlight florets
  ctx.fillStyle = '#52b788';
  for (const [px, py, pr] of puffs) {
    ctx.beginPath();
    ctx.arc(px + 12, py - 14, pr * 0.48, 0, Math.PI * 2);
    ctx.fill();
  }
  // Crisp cartoon broccoli bump arcs inside canopy
  ctx.strokeStyle = '#122e22';
  ctx.lineWidth = 6;
  for (const [px, py, pr] of puffs.slice(0, 5)) {
    ctx.beginPath();
    ctx.arc(px, py + 4, pr * 0.62, 0.4, 2.3);
    ctx.stroke();
  }
  ctx.restore();

  // Boss golden forehead bandana across canopy brow!
  if (isBoss) {
    drawHeadband(ctx, 160, 356, 232, 26, '#ffbe0b', { stripeColor: '#e63946' });
  }

  // Front beefy fist
  drawFist(ctx, 378, 344 + armLift, isBoss ? 40 : 34, '#74c69d', '#47946e', { mirrorThumb: true });

  drawVeggieFace(ctx, {
    cx: 274,
    eyeY: 296,
    eyeSpread: 38,
    mouthY: 356,
    variant,
    isBoss,
    eyeColor: isBoss ? '#fff3a8' : '#ffffff',
    browStyle: 'sumo',
    mouthStyle: isBoss ? 'snarl' : 'grit',
  });

  if (variant === 'attack') {
    drawRoarActionLines(ctx, 266, 224, 164);
  }
}

function drawRadish(ctx: CanvasRenderingContext2D, isBoss: boolean, variant: VeggieVariant): void {
  // Twin bouncy leafy rabbit-ear leaves streaming upward-back!
  const drawEarLeaf = (x: number, y: number, rot: number, w: number, h: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-w, -h * 0.4, -w * 0.85, -h * 0.9, 0, -h);
    ctx.bezierCurveTo(w * 0.85, -h * 0.9, w, -h * 0.4, 0, 0);
    ctx.closePath();
    fillAndStroke(ctx, '#40b872', 11);
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, -h * 0.82);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#1f6e40';
    ctx.stroke();
    ctx.restore();
  };

  drawEarLeaf(234, 174, -0.68, 36, isBoss ? 128 : 118);
  drawEarLeaf(276, 174, -0.15, 34, isBoss ? 132 : 122);
  if (isBoss) {
    drawEarLeaf(308, 180, 0.36, 28, 112);
  }

  // Cute curly white root tail sticking out back-left!
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(154, 384);
  ctx.bezierCurveTo(100, 396, 86, 344, 118, 336);
  ctx.bezierCurveTo(138, 332, 134, 364, 112, 362);
  ctx.lineWidth = 18;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#fff5f5';
  ctx.stroke();
  ctx.restore();

  // Speedy forward-leaning boots
  drawBoot(ctx, 206, 485, { color: '#9c1927', soleColor: '#590b13', width: 66, height: 40 });
  drawBoot(ctx, 308, 485, { color: '#c42132', soleColor: '#590b13', width: 68, height: 40 });

  const armLift = variant === 'attack' ? -26 : 0;
  drawFist(ctx, 122, 320 + armLift, 28, '#e63946', '#a81c28');

  // Plump crimson-to-white radish bulb body
  const trace = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.moveTo(256, 162);
    c.bezierCurveTo(352, 162, 392, 232, 382, 318);
    c.bezierCurveTo(372, 398, 314, 444, 256, 456);
    c.bezierCurveTo(194, 444, 138, 398, 130, 318);
    c.bezierCurveTo(120, 232, 160, 162, 256, 162);
    c.closePath();
  };

  drawCelBody(ctx, trace, {
    baseColor: '#e63946',
    shadowColor: '#ad1b27',
    shadowOffsetX: 30,
    shadowOffsetY: -20,
    highlight: { x: 326, y: 226, rx: 28, ry: 18, rot: 0.55, color: 'rgba(255, 225, 228, 0.58)' },
    lineWidth: 12,
    drawDetails: (c) => {
      // Crisp white bottom gradient belly!
      const grad = c.createLinearGradient(0, 326, 0, 446);
      grad.addColorStop(0, 'rgba(255, 245, 245, 0)');
      grad.addColorStop(0.32, '#fff5f5');
      grad.addColorStop(1, '#f0dede');
      c.fillStyle = grad;
      c.fillRect(110, 320, 300, 150);
    },
  });

  drawFist(ctx, 378, 336 + armLift, 28, '#e63946', '#a81c28', { mirrorThumb: true });

  // Boss blazing flame bandana!
  if (isBoss) {
    drawHeadband(ctx, 146, 368, 226, 32, '#ff6b00', { stripeColor: '#ffe66d' });
  }

  drawVeggieFace(ctx, {
    cx: 278,
    eyeY: 286,
    eyeSpread: 40,
    mouthY: 356,
    variant,
    isBoss,
    eyeColor: isBoss ? '#ff3b3b' : '#ffffff',
    pupilColor: isBoss ? '#fff3a8' : INK,
    browStyle: 'steep',
    mouthStyle: 'smirk',
  });

  if (variant === 'attack') {
    drawRoarActionLines(ctx, 266, 264, 156);
  }
}

function drawTurnip(ctx: CanvasRenderingContext2D, isBoss: boolean, variant: VeggieVariant): void {
  // Short crisp green top tuft
  for (const [tx, rot, h] of [
    [232, -0.45, 76],
    [256, 0, 88],
    [282, 0.45, 76],
  ]) {
    ctx.save();
    ctx.translate(tx, 160);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-24, -h * 0.55, 0, -h);
    ctx.quadraticCurveTo(24, -h * 0.55, 0, 0);
    ctx.closePath();
    fillAndStroke(ctx, '#52b788', 10);
    ctx.restore();
  }

  // Sturdy heavy tank boots
  drawBoot(ctx, 194, 485, { color: '#4b2a6e', soleColor: '#2a1540', width: 78, height: 44 });
  drawBoot(ctx, 316, 485, { color: '#5e368a', soleColor: '#2a1540', width: 80, height: 44 });

  const armLift = variant === 'attack' ? -24 : 0;
  drawFist(ctx, 102, 336 + armLift, 36, '#f8f0dc', '#cec1a4');

  // Chunky broad-shouldered stocky turnip bulb
  const trace = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.moveTo(256, 152);
    c.bezierCurveTo(372, 152, 412, 224, 404, 318);
    c.bezierCurveTo(396, 416, 334, 456, 256, 456);
    c.bezierCurveTo(176, 456, 114, 416, 108, 318);
    c.bezierCurveTo(100, 224, 140, 152, 256, 152);
    c.closePath();
  };

  drawCelBody(ctx, trace, {
    baseColor: '#f8f0dc',
    shadowColor: '#d4c6a9',
    shadowOffsetX: 34,
    shadowOffsetY: -22,
    highlight: { x: 336, y: 220, rx: 32, ry: 18, rot: 0.45, color: 'rgba(255, 255, 255, 0.6)' },
    lineWidth: 13,
    drawDetails: (c) => {
      // Vivid royal-purple shoulder gradient cap!
      const grad = c.createLinearGradient(0, 150, 0, 316);
      grad.addColorStop(0, '#8d3ad4');
      grad.addColorStop(0.62, '#a75de8');
      grad.addColorStop(1, 'rgba(167, 93, 232, 0)');
      c.fillStyle = grad;
      c.fillRect(90, 140, 340, 185);
    },
  });

  // Boss iron knight helmet plates & golden crest!
  if (isBoss) {
    // Golden center crest fin
    ctx.beginPath();
    ctx.moveTo(234, 166);
    ctx.quadraticCurveTo(256, 74, 294, 102);
    ctx.quadraticCurveTo(286, 148, 280, 174);
    ctx.closePath();
    fillAndStroke(ctx, '#ffd13b', 10);

    // Riveted iron brow helmet band + cheek guards
    ctx.beginPath();
    ctx.moveTo(118, 256);
    ctx.quadraticCurveTo(256, 212, 396, 256);
    ctx.lineTo(394, 344);
    ctx.lineTo(364, 334);
    ctx.lineTo(362, 274);
    ctx.quadraticCurveTo(256, 248, 154, 276);
    ctx.lineTo(152, 338);
    ctx.lineTo(120, 348);
    ctx.closePath();
    fillAndStroke(ctx, '#95a5b8', 11);

    // Helmet rivets
    for (const [rx, ry] of [
      [148, 256],
      [256, 236],
      [364, 254],
    ]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 7, 0, Math.PI * 2);
      fillAndStroke(ctx, '#e2eaf2', 4.5);
    }
  }

  drawFist(ctx, 394, 346 + armLift, 36, '#f8f0dc', '#cec1a4', { mirrorThumb: true });

  drawVeggieFace(ctx, {
    cx: 276,
    eyeY: 304,
    eyeSpread: 44,
    mouthY: 374,
    variant,
    isBoss,
    eyeColor: isBoss ? '#ffe66d' : '#ffffff',
    browStyle: 'sumo',
    mouthStyle: isBoss ? 'frown' : 'clench',
  });

  if (variant === 'attack') {
    drawRoarActionLines(ctx, 266, 266, 164);
  }
}

function drawPepper(ctx: CanvasRenderingContext2D, isBoss: boolean, variant: VeggieVariant): void {
  // Boss blazing comic flame halo behind the giant chili!
  if (isBoss) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(148, 434);
    ctx.quadraticCurveTo(78, 356, 108, 264);
    ctx.quadraticCurveTo(84, 184, 152, 130);
    ctx.quadraticCurveTo(188, 56, 268, 46);
    ctx.quadraticCurveTo(324, 96, 368, 86);
    ctx.quadraticCurveTo(426, 148, 404, 236);
    ctx.quadraticCurveTo(438, 314, 386, 398);
    ctx.quadraticCurveTo(268, 468, 148, 434);
    ctx.closePath();
    fillAndStroke(ctx, '#ff6b00', 10);

    ctx.beginPath();
    ctx.moveTo(166, 412);
    ctx.quadraticCurveTo(116, 342, 138, 264);
    ctx.quadraticCurveTo(156, 140, 266, 94);
    ctx.quadraticCurveTo(374, 146, 382, 268);
    ctx.quadraticCurveTo(398, 348, 358, 404);
    ctx.closePath();
    ctx.fillStyle = '#ffda3b';
    ctx.fill();
    ctx.restore();
  }

  // Agile fiery boots
  drawBoot(ctx, 212, 485, { color: '#780000', soleColor: '#3d0000', width: 64, height: 40 });
  drawBoot(ctx, 304, 485, { color: '#9c0815', soleColor: '#3d0000', width: 66, height: 40 });

  const armLift = variant === 'attack' ? -28 : 0;
  drawFist(ctx, 128, 314 + armLift, 28, '#e0112b', '#960618');

  // Curved glossy blazing red chili pepper silhouette!
  const trace = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.moveTo(266, 142);
    c.bezierCurveTo(348, 144, 382, 214, 370, 306);
    c.bezierCurveTo(356, 404, 290, 456, 206, 456);
    c.bezierCurveTo(148, 456, 124, 424, 152, 392);
    c.bezierCurveTo(188, 354, 174, 294, 170, 232);
    c.bezierCurveTo(168, 166, 212, 142, 266, 142);
    c.closePath();
  };

  drawCelBody(ctx, trace, {
    baseColor: '#e0112b',
    shadowColor: '#960518',
    shadowOffsetX: 30,
    shadowOffsetY: -22,
    highlight: { x: 326, y: 234, rx: 16, ry: 64, rot: 0.16, color: 'rgba(255, 236, 224, 0.72)' },
    lineWidth: 12,
  });

  // Jaunty green pepper calyx cap & curly stem worn like a beret!
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(192, 168);
  ctx.quadraticCurveTo(266, 120, 336, 166);
  ctx.lineTo(318, 192);
  ctx.quadraticCurveTo(292, 170, 268, 196);
  ctx.quadraticCurveTo(242, 170, 212, 194);
  ctx.closePath();
  fillAndStroke(ctx, '#2b9348', 10);

  // Curly pepper stem
  ctx.beginPath();
  ctx.moveTo(258, 142);
  ctx.bezierCurveTo(252, 92, 206, 74, 186, 102);
  ctx.lineWidth = 22;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#38b000';
  ctx.stroke();
  ctx.restore();

  drawFist(ctx, 370, 326 + armLift, 28, '#e0112b', '#960618', { mirrorThumb: true });

  drawVeggieFace(ctx, {
    cx: 278,
    eyeY: 256,
    eyeSpread: 36,
    mouthY: 326,
    variant,
    isBoss,
    eyeColor: isBoss ? '#ffe600' : '#ffcf33',
    pupilColor: isBoss ? '#a80000' : INK,
    browStyle: 'squint',
    mouthStyle: isBoss ? 'snarl' : 'smirk',
    flameBreath: isBoss && variant !== 'hurt',
  });

  if (variant === 'attack') {
    drawRoarActionLines(ctx, 270, 240, 152);
  }
}

function drawEggplant(ctx: CanvasRenderingContext2D, isBoss: boolean, variant: VeggieVariant): void {
  // Boss royal purple cape billowing behind him!
  if (isBoss) {
    drawFlowingCape(ctx, 204, 196, '#7b2cbf', '#c77dff', '#ffd166');
  }

  // Knightly armored boots
  drawBoot(ctx, 202, 485, { color: '#3b3d54', soleColor: '#1f202e', width: 72, height: 44 });
  drawBoot(ctx, 310, 485, { color: '#535675', soleColor: '#1f202e', width: 74, height: 44 });

  const armLift = variant === 'attack' ? -28 : 0;
  drawFist(ctx, 118, 328 + armLift, 32, '#7d8597', '#4e5463');

  // Tall glossy deep-purple pear-shaped eggplant body
  const trace = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.moveTo(256, 134);
    c.bezierCurveTo(324, 134, 344, 192, 366, 266);
    c.bezierCurveTo(394, 358, 364, 452, 256, 456);
    c.bezierCurveTo(148, 452, 118, 358, 146, 266);
    c.bezierCurveTo(168, 192, 188, 134, 256, 134);
    c.closePath();
  };

  drawCelBody(ctx, trace, {
    baseColor: '#5a189a',
    shadowColor: '#34085e',
    shadowOffsetX: 34,
    shadowOffsetY: -22,
    highlight: { x: 334, y: 312, rx: 18, ry: 68, rot: -0.18, color: 'rgba(216, 180, 255, 0.58)' },
    lineWidth: 13,
  });

  // Thick green calyx leaf helm visor pulled low over brow!
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(156, 232);
  ctx.quadraticCurveTo(168, 126, 256, 122);
  ctx.quadraticCurveTo(344, 126, 356, 232);
  ctx.lineTo(334, 258);
  ctx.lineTo(304, 224);
  ctx.lineTo(256, 264);
  ctx.lineTo(208, 224);
  ctx.lineTo(176, 258);
  ctx.closePath();
  ctx.fillStyle = '#38a169';
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#226942';
  ctx.fillRect(140, 110, 88, 160);
  ctx.fillStyle = 'rgba(200, 255, 220, 0.45)';
  ctx.beginPath();
  ctx.ellipse(294, 166, 24, 12, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.lineWidth = 11;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Stem plume on helm
  if (!isBoss) {
    ctx.beginPath();
    ctx.moveTo(244, 128);
    ctx.quadraticCurveTo(240, 84, 272, 74);
    ctx.lineTo(286, 94);
    ctx.quadraticCurveTo(268, 102, 268, 128);
    ctx.closePath();
    fillAndStroke(ctx, '#226942', 10);
  }
  ctx.restore();

  // Regal golden crown atop the leaf helm for Boss!
  if (isBoss) {
    drawCrown(ctx, 256, 136, 146, 76, { gemColor: '#e63946' });
  }

  drawFist(ctx, 384, 340 + armLift, 32, '#7d8597', '#4e5463', { mirrorThumb: true });

  drawVeggieFace(ctx, {
    cx: 274,
    eyeY: 288,
    eyeSpread: 40,
    mouthY: 362,
    variant,
    isBoss,
    eyeColor: isBoss ? '#ffe66d' : '#ffffff',
    browStyle: 'noble',
    mouthStyle: isBoss ? 'snarl' : 'frown',
  });

  if (variant === 'attack') {
    drawRoarActionLines(ctx, 266, 252, 160);
  }
}

function drawCelery(ctx: CanvasRenderingContext2D, isBoss: boolean, variant: VeggieVariant): void {
  // THE EVIL CELERY's dramatic billowing royal-purple villain cape!
  if (isBoss) {
    drawFlowingCape(ctx, 198, 186, '#6209a8', '#b5179e', '#ffd13b');
  }

  // Wild dark-green leafy celery crown (safely inside canvas bounds)!
  const leaves: Array<[number, number, number, number]> = isBoss
    ? [
        [184, 152, -0.78, 94],
        [328, 152, 0.78, 94],
        [214, 144, -0.36, 100],
        [298, 144, 0.36, 100],
        [256, 140, 0, 102],
      ]
    : [
        [206, 152, -0.62, 84],
        [306, 152, 0.62, 84],
        [236, 144, -0.22, 92],
        [278, 144, 0.22, 92],
      ];

  for (const [lx, ly, rot, h] of leaves) {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.quadraticCurveTo(-30, -h * 0.3, -24, -h * 0.7);
    ctx.quadraticCurveTo(-12, -h * 0.65, 0, -h);
    ctx.quadraticCurveTo(12, -h * 0.65, 24, -h * 0.7);
    ctx.quadraticCurveTo(30, -h * 0.3, 0, 10);
    ctx.closePath();
    fillAndStroke(ctx, '#2d8a22', 10);
    ctx.restore();
  }

  // Villain boots
  drawBoot(ctx, 206, 485, {
    color: isBoss ? '#3c096c' : '#2a4d19',
    soleColor: '#1a062e',
    width: 72,
    height: 44,
  });
  drawBoot(ctx, 304, 485, {
    color: isBoss ? '#5a189a' : '#3a6b22',
    soleColor: '#1a062e',
    width: 74,
    height: 44,
  });

  const armLift = variant === 'attack' ? -30 : 0;
  drawFist(ctx, 132, 316 + armLift, 30, isBoss ? '#7209b7' : '#8ac926', isBoss ? '#42056b' : '#558b16');

  // Tall pale-green ribbed vertical celery stalk body!
  const trace = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.moveTo(180, 148);
    c.quadraticCurveTo(256, 130, 332, 148);
    c.quadraticCurveTo(354, 294, 338, 444);
    c.quadraticCurveTo(256, 464, 174, 444);
    c.quadraticCurveTo(158, 294, 180, 148);
    c.closePath();
  };

  drawCelBody(ctx, trace, {
    baseColor: '#95d530',
    shadowColor: '#629c18',
    shadowOffsetX: 28,
    shadowOffsetY: -12,
    highlight: { x: 318, y: 214, rx: 14, ry: 64, rot: 0.04, color: 'rgba(235, 255, 186, 0.65)' },
    lineWidth: 12,
    drawDetails: (c) => {
      // Crisp vertical celery stalk rib grooves!
      c.strokeStyle = '#4e8211';
      c.lineWidth = 7;
      for (const rx of [204, 236, 274, 308]) {
        c.beginPath();
        c.moveTo(rx, 144);
        c.quadraticCurveTo(rx - 4, 296, rx + 2, 448);
        c.stroke();
      }
      // Subtle lighter ridge stripes beside grooves
      c.strokeStyle = 'rgba(220, 252, 150, 0.55)';
      c.lineWidth = 5;
      for (const rx of [214, 246, 284]) {
        c.beginPath();
        c.moveTo(rx, 150);
        c.lineTo(rx, 444);
        c.stroke();
      }
    },
  });

  // Boss villain crown, gold cape clasp, and hilarious "VIP" waterpark badge + whistle!
  if (isBoss) {
    drawCrown(ctx, 256, 152, 138, 64, { gemColor: '#7209b7', goldColor: '#ffbe0b' });

    // Cyan waterpark VIP lanyard draped around neck/chest
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(192, 344);
    ctx.quadraticCurveTo(258, 412, 332, 340);
    ctx.lineWidth = 12;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#00b4d8';
    ctx.stroke();

    // Gold villain cape clasps at shoulders
    for (const cx of [190, 326]) {
      ctx.beginPath();
      ctx.arc(cx, 344, 13, 0, Math.PI * 2);
      fillAndStroke(ctx, '#ffd13b', 6);
    }

    // Tiny shiny waterpark VIP badge!
    ctx.beginPath();
    ctx.roundRect(228, 378, 56, 42, 8);
    fillAndStroke(ctx, '#ffd13b', 6.5);
    ctx.fillStyle = '#0077b6';
    ctx.fillRect(232, 382, 48, 12);
    ctx.font = '900 18px "Arial Black", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = INK;
    ctx.fillText('VIP', 256, 407);

    // Tiny silver waterpark lifeguard whistle right beside the VIP badge!
    ctx.beginPath();
    ctx.arc(296, 404, 12, 0, Math.PI * 2);
    fillAndStroke(ctx, '#dce6f0', 5.5);
    ctx.beginPath();
    ctx.roundRect(298, 392, 18, 11, 4);
    fillAndStroke(ctx, '#dce6f0', 5);
    ctx.restore();
  }

  drawFist(ctx, 370, 324 + armLift, 30, isBoss ? '#7209b7' : '#8ac926', isBoss ? '#42056b' : '#558b16', {
    mirrorThumb: true,
  });

  drawVeggieFace(ctx, {
    cx: 274,
    eyeY: 224,
    eyeSpread: 38,
    mouthY: 296,
    variant,
    isBoss,
    eyeColor: isBoss ? '#ffee32' : '#ffffff',
    pupilColor: isBoss ? '#59007a' : INK,
    browStyle: isBoss ? 'villain' : 'angry',
    mouthStyle: isBoss ? 'smirk' : 'clench',
    goggles: !isBoss,
    monocle: isBoss,
  });

  if (variant === 'attack') {
    drawRoarActionLines(ctx, 266, 214, 158);
  }
}

function renderVeggieCanvas(kind: VeggieKind, isBoss: boolean, variant: VeggieVariant): HTMLCanvasElement {
  const key = `${kind}_${isBoss ? 'boss' : 'mob'}_${variant}`;
  const cached = veggieCanvasCache.get(key);
  if (cached) return cached;

  const drawUnderGlow =
    isBoss && kind === 'pepper'
      ? (ctx: CanvasRenderingContext2D) => {
          const grad = ctx.createRadialGradient(256, 260, 68, 256, 260, 230);
          grad.addColorStop(0, 'rgba(255, 140, 0, 0.7)');
          grad.addColorStop(0.55, 'rgba(255, 38, 0, 0.35)');
          grad.addColorStop(1, 'rgba(255, 20, 0, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, CHAR_SIZE, CHAR_SIZE);
        }
      : isBoss && kind === 'celery'
        ? (ctx: CanvasRenderingContext2D) => {
            const grad = ctx.createRadialGradient(256, 260, 68, 256, 260, 228);
            grad.addColorStop(0, 'rgba(138, 43, 226, 0.52)');
            grad.addColorStop(0.6, 'rgba(114, 9, 183, 0.22)');
            grad.addColorStop(1, 'rgba(114, 9, 183, 0)');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, CHAR_SIZE, CHAR_SIZE);
          }
        : undefined;

  const canvas = renderStickerSprite(
    CHAR_SIZE,
    9,
    (ctx) => {
      switch (kind) {
        case 'carrot':
          drawCarrot(ctx, isBoss, variant);
          break;
        case 'parsnip':
          drawParsnip(ctx, isBoss, variant);
          break;
        case 'onion':
          drawOnion(ctx, isBoss, variant);
          break;
        case 'sprout':
          drawSprout(ctx, isBoss, variant);
          break;
        case 'broccoli':
          drawBroccoli(ctx, isBoss, variant);
          break;
        case 'radish':
          drawRadish(ctx, isBoss, variant);
          break;
        case 'turnip':
          drawTurnip(ctx, isBoss, variant);
          break;
        case 'pepper':
          drawPepper(ctx, isBoss, variant);
          break;
        case 'eggplant':
          drawEggplant(ctx, isBoss, variant);
          break;
        case 'celery':
          drawCelery(ctx, isBoss, variant);
          break;
      }
      if (!isBoss) drawMobCostume(ctx, kind, variant);

      if (variant === 'hurt') {
        drawDizzyStars(ctx, 256, 86);
      }
    },
    {
      hurtFlash: variant === 'hurt',
      drawUnderGlow,
    }
  );

  veggieCanvasCache.set(key, canvas);
  return canvas;
}

export function createVeggieTexture(
  kind: VeggieKind,
  isBoss: boolean,
  variant: VeggieVariant = 'normal'
): THREE.CanvasTexture {
  const key = `${kind}_${isBoss ? 'boss' : 'mob'}_${variant}`;
  const cached = veggieTexCache.get(key);
  if (cached) return cached;
  const tex = makeTexture(renderVeggieCanvas(kind, isBoss, variant));
  veggieTexCache.set(key, tex);
  return tex;
}

export function getVeggiePortraitDataUrl(kind: VeggieKind, isBoss: boolean): string {
  const key = `${kind}_${isBoss ? 'boss' : 'mob'}`;
  const cached = veggiePortraitCache.get(key);
  if (cached) return cached;
  const url = canvasToPortraitUrl(renderVeggieCanvas(kind, isBoss, 'normal'), 256);
  veggiePortraitCache.set(key, url);
  return url;
}

// ============================================================================
// 5. PICKUPS (256x256): GOLDEN MELTING BUTTER & WATERPARK ROCKET POPSICLE
// ============================================================================
export function createPickupTexture(kind: PickupKind): THREE.CanvasTexture {
  const cached = pickupTexCache.get(kind);
  if (cached) return cached;

  const canvas = renderStickerSprite(
    ITEM_SIZE,
    5,
    (ctx) => {
      if (kind === 'butter') {
        // Cheerful melting golden butter puddle beneath
        ctx.beginPath();
        ctx.ellipse(128, 178, 86, 26, 0, 0, Math.PI * 2);
        fillAndStroke(ctx, '#ffcb38', 7);

        // 3D chunky cartoon butter pat block
        // Top diamond face
        ctx.beginPath();
        ctx.moveTo(56, 108);
        ctx.lineTo(136, 74);
        ctx.lineTo(202, 106);
        ctx.lineTo(122, 142);
        ctx.closePath();
        fillAndStroke(ctx, '#fff08a', 7.5);

        // Left front face
        ctx.beginPath();
        ctx.moveTo(56, 108);
        ctx.lineTo(122, 142);
        ctx.lineTo(122, 182);
        ctx.lineTo(56, 148);
        ctx.closePath();
        fillAndStroke(ctx, '#ffd13b', 7.5);

        // Right shaded side face
        ctx.beginPath();
        ctx.moveTo(122, 142);
        ctx.lineTo(202, 106);
        ctx.lineTo(202, 148);
        ctx.lineTo(122, 182);
        ctx.closePath();
        fillAndStroke(ctx, '#e8a814', 7.5);

        // Cute melting butter drips oozing down front!
        ctx.beginPath();
        ctx.moveTo(82, 122);
        ctx.quadraticCurveTo(86, 168, 98, 166);
        ctx.quadraticCurveTo(108, 164, 106, 134);
        ctx.closePath();
        fillAndStroke(ctx, '#ffe66d', 6);

        ctx.beginPath();
        ctx.moveTo(154, 128);
        ctx.quadraticCurveTo(158, 172, 170, 168);
        ctx.quadraticCurveTo(180, 164, 176, 118);
        ctx.closePath();
        fillAndStroke(ctx, '#ffd13b', 6);

        // Glossy top shine streak
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.ellipse(128, 102, 32, 10, -0.35, 0, Math.PI * 2);
        ctx.fill();

        // Sparkles!
        drawSparkle(ctx, 52, 74, 16, '#fff8c4');
        drawSparkle(ctx, 204, 68, 18, '#fff8c4');
        drawSparkle(ctx, 188, 184, 13, '#ffffff');
      } else {
        // Bright blue-and-yellow waterpark rocket popsicle!
        ctx.save();
        ctx.translate(128, 132);
        ctx.rotate(0.28);

        // Warm wooden popsicle stick
        ctx.beginPath();
        ctx.roundRect(-13, 32, 26, 66, 10);
        ctx.fillStyle = '#df9e5c';
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = '#b67536';
        ctx.fillRect(-15, 32, 12, 70);
        ctx.restore();
        ctx.lineWidth = 7;
        ctx.strokeStyle = INK;
        ctx.stroke();

        // Rocket-shaped fluted ice pop body
        const tracePop = (c: CanvasRenderingContext2D) => {
          c.beginPath();
          c.moveTo(0, -104);
          c.bezierCurveTo(28, -80, 44, -42, 42, 26);
          c.quadraticCurveTo(42, 46, 22, 46);
          c.lineTo(-22, 46);
          c.quadraticCurveTo(-42, 46, -42, 26);
          c.bezierCurveTo(-44, -42, -28, -80, 0, -104);
          c.closePath();
        };

        tracePop(ctx);
        ctx.fillStyle = '#00b4d8';
        ctx.fill();

        ctx.save();
        ctx.clip();
        // Sunny yellow middle stripe
        ctx.fillStyle = '#ffd13b';
        ctx.fillRect(-52, -46, 104, 46);
        // Vibrant deep-aqua lower stripe
        ctx.fillStyle = '#0096c7';
        ctx.fillRect(-52, 0, 104, 52);
        // Left cool cel-shadow
        ctx.fillStyle = 'rgba(0, 45, 90, 0.2)';
        ctx.fillRect(-52, -110, 32, 165);
        // Crisp popsicle flute grooves
        ctx.strokeStyle = 'rgba(0, 62, 110, 0.35)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-16, -40);
        ctx.lineTo(-16, 36);
        ctx.moveTo(16, -40);
        ctx.lineTo(16, 36);
        ctx.stroke();
        // Glossy frosty highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.ellipse(16, -46, 8, 28, -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        tracePop(ctx);
        ctx.lineWidth = 7.5;
        ctx.strokeStyle = INK;
        ctx.stroke();

        // Cute melting aqua droplet
        ctx.beginPath();
        ctx.moveTo(30, 50);
        ctx.quadraticCurveTo(42, 70, 30, 74);
        ctx.quadraticCurveTo(18, 70, 30, 50);
        ctx.closePath();
        fillAndStroke(ctx, '#48cae4', 5.5);

        ctx.restore();

        // Waterpark sparkles!
        drawSparkle(ctx, 64, 62, 18, '#90e0ef');
        drawSparkle(ctx, 202, 86, 16, '#ffe66d');
        drawSparkle(ctx, 56, 166, 13, '#ffffff');
      }
    },
    {
      drawUnderGlow: (ctx) => {
        const glowColor = kind === 'butter' ? '#ffd13b' : '#48cae4';
        const grad = ctx.createRadialGradient(128, 128, 22, 128, 128, 116);
        grad.addColorStop(0, colorToRgba(glowColor, 0.62));
        grad.addColorStop(0.6, colorToRgba(glowColor, 0.24));
        grad.addColorStop(1, colorToRgba(glowColor, 0));
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, ITEM_SIZE, ITEM_SIZE);
      },
    }
  );

  const tex = makeTexture(canvas);
  pickupTexCache.set(kind, tex);
  return tex;
}

// ============================================================================
// 6. VFX TEXTURES (256x256): SLASH ARCS, COMIC POPS, SHADOW, GROUND RINGS
// ============================================================================
export function createSlashArcTexture(color: string, fullCircle = false): THREE.CanvasTexture {
  const key = `${color}_${fullCircle ? 'full' : 'arc'}`;
  const cached = slashTexCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = createCanvas(ITEM_SIZE, ITEM_SIZE);
  const cx = 128;
  const cy = 128;

  if (fullCircle) {
    // 360-degree Potato Whirlwind spinning comic slash ring!
    const outerGlow = ctx.createRadialGradient(cx, cy, 48, cx, cy, 124);
    outerGlow.addColorStop(0, colorToRgba(color, 0));
    outerGlow.addColorStop(0.55, colorToRgba(color, 0.22));
    outerGlow.addColorStop(0.82, colorToRgba(color, 0.45));
    outerGlow.addColorStop(1, colorToRgba(color, 0));
    ctx.fillStyle = outerGlow;
    ctx.fillRect(0, 0, ITEM_SIZE, ITEM_SIZE);

    // 3 overlapping tapered whirlwind swooshes wrapping full 360 deg
    for (let i = 0; i < 3; i++) {
      const startA = (i * Math.PI * 2) / 3;
      const sweep = Math.PI * 0.92;
      drawTaperedSwoosh(ctx, cx, cy, 108, 66, startA, startA + sweep, color, 0.95);
      drawTaperedSwoosh(ctx, cx, cy, 102, 82, startA + 0.14, startA + sweep * 0.88, '#ffffff', 0.92);
    }

    // Crisp outer cartoon speed streaks
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + 0.25;
      ctx.beginPath();
      ctx.arc(cx, cy, 114, a, a + 0.55);
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
  } else {
    // Sweeping comic-book weapon swoosh crescent (~155 deg)
    const startA = -Math.PI * 0.44;
    const endA = Math.PI * 0.44;

    // Soft colored motion trail glow
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 114, startA, endA);
    ctx.arc(cx, cy, 62, endA, startA, true);
    ctx.closePath();
    const grad = ctx.createRadialGradient(cx, cy, 55, cx, cy, 118);
    grad.addColorStop(0, colorToRgba(color, 0));
    grad.addColorStop(0.55, colorToRgba(color, 0.35));
    grad.addColorStop(1, colorToRgba(color, 0));
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // Primary bold colored swoosh crescent
    drawTaperedSwoosh(ctx, cx, cy, 112, 60, startA, endA, color, 0.96);

    // White-hot leading razor core inside the swoosh
    drawTaperedSwoosh(ctx, cx, cy, 108, 84, startA + 0.08, endA - 0.04, '#ffffff', 0.98);

    // Trailing comic speed streak lines
    ctx.strokeStyle = colorToRgba(color, 0.8);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 74, startA + 0.12, endA - 0.35);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 116, startA + 0.32, endA - 0.1);
    ctx.stroke();
  }

  const tex = makeTexture(canvas);
  slashTexCache.set(key, tex);
  return tex;
}

function drawTaperedSwoosh(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerMinR: number,
  startA: number,
  endA: number,
  fill: string,
  alpha: number
): void {
  const steps = 28;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  // Outer arc forward
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = startA + (endA - startA) * t;
    // Slight expansion toward the leading tip
    const r = outerR - Math.pow(1 - t, 2.2) * 8;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  // Inner arc backward, tapering cleanly to sharp tips
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const a = startA + (endA - startA) * t;
    // Broadest near t ~ 0.68, pinching to 0 thickness at t=0 and t=1
    const thickness = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const r = outerR - (outerR - innerMinR) * thickness;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

export function createComicPopTexture(label: string, color: string): THREE.CanvasTexture {
  const key = `${label}__${color}`;
  const cached = popTexCache.get(key);
  if (cached) return cached;

  const canvas = renderStickerSprite(ITEM_SIZE, 5, (ctx) => {
    const cx = 128;
    const cy = 128;
    const spikes = 14;

    // Deterministic jagged comic starburst explosion badge
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const isOuter = i % 2 === 0;
      const jitter = ((i * 37) % 11) - 5;
      const r = isOuter ? 106 + jitter * 1.6 : 68 + jitter * 1.1;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r * 0.84;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 110);
    grad.addColorStop(0, '#fff7a8');
    grad.addColorStop(0.55, color);
    grad.addColorStop(1, color);
    fillAndStroke(ctx, grad, 8.5);

    // Inner accent comic starburst highlight
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? 74 : 48;
      const a = (i * Math.PI) / spikes - Math.PI / 2 + 0.1;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r * 0.8;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 230, 0.36)';
    ctx.fill();

    // Bold comic typography auto-fitted so any label fits cleanly inside!
    const text = label.toUpperCase();
    ctx.save();
    ctx.translate(cx, cy + 2);
    ctx.rotate(-0.08);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let fontSize = 54;
    const maxW = 166;
    while (fontSize > 22) {
      ctx.font = `900 ${fontSize}px "Fredoka", "Impact", "Arial Black", system-ui, sans-serif`;
      if (ctx.measureText(text).width <= maxW) break;
      fontSize -= 2;
    }

    // Thick comic drop shadow
    ctx.fillStyle = INK;
    ctx.fillText(text, 4, 6);

    // Bold ink outline + crisp bright cream-white fill
    ctx.lineWidth = Math.max(9, fontSize * 0.22);
    ctx.strokeStyle = INK;
    ctx.strokeText(text, 0, 0);

    ctx.fillStyle = '#fffef7';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  });

  const tex = makeTexture(canvas);
  popTexCache.set(key, tex);
  return tex;
}

export function createShadowTexture(): THREE.CanvasTexture {
  if (shadowTexCache) return shadowTexCache;

  const [canvas, ctx] = createCanvas(ITEM_SIZE, ITEM_SIZE);
  ctx.save();
  ctx.translate(128, 128);
  ctx.scale(1, 0.72);
  const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, 118);
  grad.addColorStop(0, 'rgba(18, 10, 6, 0.56)');
  grad.addColorStop(0.55, 'rgba(18, 10, 6, 0.34)');
  grad.addColorStop(0.84, 'rgba(18, 10, 6, 0.1)');
  grad.addColorStop(1, 'rgba(18, 10, 6, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  shadowTexCache = makeTexture(canvas);
  return shadowTexCache;
}

export function createScrapTexture(shape: 'leaf' | 'star'): THREE.CanvasTexture {
  const cached = scrapTexCache.get(shape);
  if (cached) return cached;
  const [canvas, ctx] = createCanvas(64, 64);
  if (shape === 'star') {
    drawStar(ctx, 32, 32, 27, 13, 5, '#fff5d4', INK, 4);
  } else {
    ctx.beginPath();
    ctx.moveTo(6, 51);
    ctx.quadraticCurveTo(7, 14, 57, 9);
    ctx.quadraticCurveTo(50, 54, 6, 51);
    fillAndStroke(ctx, '#fff9df', 4);
    ctx.beginPath();
    ctx.moveTo(9, 49);
    ctx.quadraticCurveTo(28, 32, 48, 18);
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  const texture = makeTexture(canvas);
  scrapTexCache.set(shape, texture);
  return texture;
}

export function createGroundRingTexture(color: string): THREE.CanvasTexture {
  const cached = ringTexCache.get(color);
  if (cached) return cached;

  const [canvas, ctx] = createCanvas(ITEM_SIZE, ITEM_SIZE);
  const cx = 128;
  const cy = 128;

  // Translucent warning / shockwave center fill
  const fillGrad = ctx.createRadialGradient(cx, cy, 24, cx, cy, 114);
  fillGrad.addColorStop(0, colorToRgba(color, 0.06));
  fillGrad.addColorStop(0.76, colorToRgba(color, 0.24));
  fillGrad.addColorStop(0.92, colorToRgba(color, 0.58));
  fillGrad.addColorStop(1, colorToRgba(color, 0));
  ctx.fillStyle = fillGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.fill();

  // Outer crisp comic ring outline + vivid color band
  ctx.beginPath();
  ctx.arc(cx, cy, 104, 0, Math.PI * 2);
  ctx.lineWidth = 18;
  ctx.strokeStyle = colorToRgba(color, 0.92);
  ctx.stroke();

  // Bright inner rim gleam for strong readability on any arena floor
  ctx.beginPath();
  ctx.arc(cx, cy, 104, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.stroke();

  // Inner dashed comic telegraph ring
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.setLineDash([18, 14]);
  ctx.lineWidth = 6;
  ctx.strokeStyle = colorToRgba(color, 0.72);
  ctx.stroke();
  ctx.restore();

  const tex = makeTexture(canvas);
  ringTexCache.set(color, tex);
  return tex;
}
