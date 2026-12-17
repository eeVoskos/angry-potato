import { createPotatoTexture, createWeaponArm, createWeaponHand, createWeaponTexture } from '../art/spriteFactory';
import { comicDisplayScale, comicHero, COMIC_GRIP } from '../art/comicArt';
import { COMIC_HERO_SUPPORT } from '../art/heroRig';
import { heroComicCel } from '../art/heroPose';
import { drawnGrip } from '../art/inkGrip';
import { TOOL_CENTER, TOOL_SIZE, weaponPose, type Point } from '../art/weaponPose';
import { t } from '../i18n/index';
import type { HeroId } from '../data/heroes';
import type { WeaponDef } from '../types';

// Both workshops use the same painted padlock and five-point stat scale.
export const weaponPadlock = () => `<span class="weapon-padlock">
  <svg viewBox="0 0 100 110" aria-hidden="true" focusable="false">
    <path d="M25 54V37a25 25 0 0 1 50 0v17" fill="none" stroke="#382935" stroke-width="17"/>
    <path d="M25 54V37a25 25 0 0 1 50 0v17" fill="none" stroke="#eee5cf" stroke-width="8"/>
    <rect x="9" y="46" width="82" height="57" rx="10" fill="#ffcb52" stroke="#382935" stroke-width="6"/>
    <path d="M19 60q0-5 5-5h39" fill="none" stroke="#fff1bb" stroke-width="4" stroke-linecap="round"/>
    <path d="M46 77a8 8 0 1 1 8 0l3 12H43Z" fill="#382935"/>
  </svg><strong>${t('Locked')}</strong>
</span>`;

const statLabels = { damage: 'Power', speed: 'Speed', reach: 'Reach', knockback: 'Knockback' } as const;

export function weaponStats(weapon: WeaponDef): string {
  const stats = (Object.keys(statLabels) as (keyof typeof statLabels)[]).map(stat => {
    const value = weapon.statsDisplay[stat];
    const pips = '<i class="filled"></i>'.repeat(value) + '<i></i>'.repeat(5 - value);
    return `<div class="weapon-stat" data-stat="${stat}">
      <dt>${t(statLabels[stat])}</dt>
      <dd><span class="weapon-stat-pips" aria-hidden="true">${pips}</span><span class="weapon-stat-value">${value} / 5</span></dd>
    </div>`;
  }).join('');
  return `<dl class="weapon-stats" aria-label="${t('Weapon stats')}">${stats}</dl>`;
}

export function animateWeaponPreview(canvas: HTMLCanvasElement, weapon: WeaponDef,
  body: HTMLCanvasElement = createPotatoTexture('grumpy').image, hero: HeroId = 'angry'): void {
  const c = canvas.getContext('2d')!;
  const tool = createWeaponTexture(weapon.id).image;
  const { skin, shade, shoulderU } = COMIC_GRIP[hero];
  const comic = comicHero(hero, 0);
  const arm = comic ? null : createWeaponArm(skin, shade).image;
  const hand = comic ? null : createWeaponHand(skin, shade).image;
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
    sprite(arm!, (a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(b.x - a.x, b.y - a.y) + .10,
      .20, Math.atan2(b.y - a.y, b.x - a.x));
  }
  function draw(now: number) {
    if (!canvas.isConnected) return;
    const time = (now - start) / 1000 % 2.1;
    const progress = Math.min(1, Math.max(0, (time - .62) / (.7 / weapon.speed)));
    const striking = !still && progress > 0 && progress < 1;
    const lean = striking ? Math.sin(progress * Math.PI * 2 - .8) * .17 : 0;
    const pose = weaponPose(striking ? 'heavy' : 'none', weapon.heavyStyle, progress, 0, 0, false, lean, shoulderU);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.setTransform(165, 0, 0, -165, 239, canvas.height - 9);
    c.rotate(-lean * .40);
    const artworkScale = comicDisplayScale(body);
    c.translate(0, COMIC_HERO_SUPPORT * artworkScale);
    c.scale(artworkScale, artworkScale);
    if (comic) {
      const frame = heroComicCel({
        x: 0, y: 0, z: 0, facing: 1, anger: 0,
        attackType: striking ? 'heavy' : 'none', attackProgress: progress,
      });
      const cel = frame === undefined ? body : comicHero(hero, frame) ?? body;
      const { u, v } = drawnGrip(cel);
      c.save();
      c.translate((u - .5) * 2.2, (.5 - v) * 2.2);
      c.rotate(pose.angle);
      sprite(tool, TOOL_CENTER.x, TOOL_CENTER.y, TOOL_SIZE, TOOL_SIZE);
      c.restore();
      sprite(cel, 0, 0, 2.2, 2.2);
    } else {
      sprite(body, 0, 0, 2.2, 2.2);
      segment(pose.shoulder, pose.elbow);
      segment(pose.elbow, pose.hand);
      c.translate(pose.hand.x, pose.hand.y);
      c.rotate(pose.angle);
      sprite(tool, TOOL_CENTER.x, TOOL_CENTER.y, TOOL_SIZE, TOOL_SIZE);
      sprite(hand!, 0, 0, .42, .42);
    }
    if (!still) requestAnimationFrame(draw);
  }
  draw(start);
}
