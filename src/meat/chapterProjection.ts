import { STAGE_PITCH } from '../world/stageFloor.ts';
import { VIEW_HEIGHT } from './contracts.ts';

// Pixels per world unit along each axis of Waterpark's pitched 12-unit shot.
export const PIXELS = VIEW_HEIGHT / 12;
export const LANE_PIXELS = PIXELS * Math.sin(STAGE_PITCH);
export const HEIGHT_PIXELS = PIXELS * Math.cos(STAGE_PITCH);
