// Scene seconds, shared by the Waterpark and Meat simulations and their poses.
export const MOB_FALL_SECONDS = 0.42;
export const MOB_FALL_SPIN_RATE = 11;
export const BOSS_KO = { land: 0.90, burst: 1.45, end: 1.95 } as const;

export function fallingMobPose(progress: number, direction: number) {
  return {
    scale: Math.max(.01, 1 - progress),
    rotation: -direction * MOB_FALL_SPIN_RATE * MOB_FALL_SECONDS * progress,
  };
}

export function bossKnockoutPose(seconds: number, rolls: boolean, startHeight = 0) {
  const phase = (start: number, end: number) =>
    Math.max(0, Math.min(1, (seconds - start) / (end - start)));
  const ease = (t: number) => t * t * (3 - 2 * t);
  const arc = (t: number) => 4 * t * (1 - t);
  const stagger = phase(.09, .48);
  const fall = phase(.43, BOSS_KO.land);
  const rebound = phase(BOSS_KO.land, 1.23);
  const fold = ease(phase(1.23, BOSS_KO.burst));
  return {
    height: startHeight * (1 - fall * fall) + .32 * arc(fall) + .36 * arc(rebound),
    travel: .08 * stagger + .23 * ease(fall), // fraction of standing body height
    angle: .22 * Math.sin(stagger * Math.PI * 2) + (1.37 + (rolls ? Math.PI * 2 : 0)) * ease(fall),
    squash: 1 - .14 * ease(fall) - .34 * ease(phase(.87, .94)) + .23 * arc(rebound) - .22 * fold,
    lean: -.12 * Math.sin(stagger * Math.PI),
    stride: Math.sin(stagger * Math.PI * 3),
  };
}
