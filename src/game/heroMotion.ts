// Waterpark motion, in world units and seconds. Chapter views project it
// onto their own ground plane only after resolving the fighter's inputs.
export const GRAVITY = 28;
export const PLAYER_SPEED = 6.8;
export const PLAYER_JUMP_VY = 11.4;
export const HERO_MOTION = {
  depthRatio: .78,
  guardRatio: .42,
  swingRatio: .55,
  dodgeSpeedX: 14.5,
  dodgeSpeedZ: 10.5,
  lightStep: 2.4,
  swingStep: 4.5,
  velocityAfterOneSecond: .015,
} as const;
