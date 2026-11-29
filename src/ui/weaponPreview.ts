import { createPotatoTexture, createWeaponArm, createWeaponHand, createWeaponTexture } from '../art/spriteFactory';
import { TOOL_CENTER, TOOL_SIZE, weaponPose, type Point } from '../art/weaponPose';
import type { WeaponDef } from '../types';

export function animateWeaponPreview(canvas: HTMLCanvasElement, weapon: WeaponDef): void {
  const c = canvas.getContext('2d')!;
  const body = createPotatoTexture('grumpy').image;
  const tool = createWeaponTexture(weapon.id).image;
  const arm = createWeaponArm().image;
  const hand = createWeaponHand().image;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start = performance.now();
  function sprite(image: HTMLCanvasElement, x: number, y: number, w: number, h: number, angle = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(1, -1);
    c.drawImage(image, -w / 2, -h / 2, w, h);
    c.restore();
  }
  function segment(a: Point, b: Point) {
    sprite(arm, (a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(b.x - a.x, b.y - a.y) + .10,
      .20, Math.atan2(b.y - a.y, b.x - a.x));
  }
  function draw(now: number) {
    if (!canvas.isConnected) return;
    const time = (now - start) / 1000 % 2.1;
    const progress = Math.min(1, Math.max(0, (time - .62) / (.7 / weapon.speed)));
    const striking = !still && progress > 0 && progress < 1;
    const lean = striking ? Math.sin(progress * Math.PI * 2 - .8) * .17 : 0;
    const pose = weaponPose(striking ? 'heavy' : 'none', weapon.heavyStyle, progress, 0, 0, false, lean);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.setTransform(165, 0, 0, -165, 239, canvas.height - 9);
    c.rotate(-lean * .40);
    c.translate(0, 1.05);
    sprite(body, 0, 0, 2.2, 2.2);
    segment(pose.shoulder, pose.elbow);
    segment(pose.elbow, pose.hand);
    c.translate(pose.hand.x, pose.hand.y);
    c.rotate(pose.angle);
    sprite(tool, TOOL_CENTER.x, TOOL_CENTER.y, TOOL_SIZE, TOOL_SIZE);
    sprite(hand, 0, 0, .42, .42);
    if (!still) requestAnimationFrame(draw);
  }
  draw(start);
}
