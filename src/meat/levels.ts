import catalog from './level-catalog.json' with { type: 'json' };
import type { BrawlLevel } from './contracts.ts';
import { readLevelCatalog } from './level-format.ts';

// A half-authored fight must not keep the published stages from booting.
// levels:check still validates every entry, including drafts.
const { published, sausageAlley } = readLevelCatalog({
  ...catalog,
  levels: catalog.levels.filter(level => level.status !== 'draft'),
});
export const PUBLISHED_LEVELS: readonly BrawlLevel[] = published;
export const SAUSAGE_ALLEY: BrawlLevel = sausageAlley;

export interface StoryArea {
  id: string;
  name: string;
  levels: readonly BrawlLevel[];
}

export function nextStoryStage(area: StoryArea, cleared: readonly string[]): BrawlLevel {
  return area.levels.find(stage => !cleared.includes(stage.id)) ?? area.levels[0];
}

// Waterpark is chapter one; the published Meat Hunt stages start chapter two.
const areaIds = new Set([SAUSAGE_ALLEY.area, ...published.map(level => level.area)]);
export const STORY_BRAWL_AREAS: readonly StoryArea[] = Array.from(areaIds, id => ({
  id,
  name: id.split('-').map(word => word[0].toUpperCase() + word.slice(1)).join(' '),
  levels: published.filter(level => level.area === id),
}));
