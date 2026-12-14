export const RESCUE_SETTINGS = {
  'greasy-griddle-diner': 'diner',
  'drive-thru-burger-pit': 'driveThru',
  'bubbling-stew-cellar': 'cellar',
  'smokehouse-express': 'express',
  'freezer-loading-dock': 'freezer',
  'charcoal-volcano-steakhouse': 'volcano',
} as const;
export type RescueStage = keyof typeof RESCUE_SETTINGS;
export type RescueSetting = typeof RESCUE_SETTINGS[RescueStage];
export const FINALE: RescueStage = 'charcoal-volcano-steakhouse';
export function isRescueStage(id: string): id is RescueStage { return Object.hasOwn(RESCUE_SETTINGS, id); }
