import { isMeatBoss, isMeatRegular, STAMPEDE_LIMIT, VIEW_WIDTH, type BrawlLevel, type Encounter } from './contracts.ts';

export interface AuthoredLevel extends BrawlLevel {
  status: 'draft' | 'published';
}

// This module is shared by the static browser import and the Node authoring tools.
// Only the Node caller supplies a public-file lookup when diagnosing an asset field.
type AssetExists = (publicPath: string) => boolean;
type Fields = Record<string, unknown>;

function fail(path: string, message: string): never {
  throw new Error(`${path}: ${message}`);
}

function isObject(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function rejectUnsupported(path: string, key: string, value: unknown, assetExists?: AssetExists): never {
  const field = `${path}.${key}`;
  if (key === 'puzzle' || key === 'puzzles') {
    for (const puzzle of Array.isArray(value) ? value : [value]) {
      if (isObject(puzzle) && puzzle.mandatory === true && !puzzle.soloFallback) {
        fail(field, 'mandatory puzzle has no soloFallback; custom puzzles are unsupported');
      }
    }
    fail(field, 'custom puzzles are unsupported');
  }
  if (key === 'assets') {
    if (assetExists && Array.isArray(value)) {
      for (const ref of value) {
        if (typeof ref !== 'string' || !/^\/(?:[\w-]+\/)*[\w.-]+$/.test(ref) || !assetExists(ref)) {
          fail(field, `missing or invalid public asset ${JSON.stringify(ref)}; custom assets are unsupported`);
        }
      }
    }
    fail(field, 'custom assets are unsupported by the brawl renderer');
  }
  fail(field, 'unsupported field; there is no level-format handler for it');
}

function fields(value: unknown, path: string, allowed: string[], assetExists?: AssetExists): Fields {
  if (!isObject(value)) fail(path, 'expected an object');
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) rejectUnsupported(path, key, value[key], assetExists);
  }
  return value;
}

export function isLevelId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function id(value: unknown, path: string): string {
  if (!isLevelId(value)) fail(path, 'expected a lowercase slug, e.g. sausage-alley');
  return value;
}

function unique(value: string, seen: Set<string>, path: string): void {
  if (seen.has(value)) fail(path, `duplicate id "${value}"`);
  seen.add(value);
}

function text(value: unknown, path: string, published: boolean): string {
  if (typeof value !== 'string' || !value.trim()) fail(path, 'expected non-empty text');
  if (published && /\b(?:TODO|TBD|PLACEHOLDER)\b/i.test(value)) fail(path, 'replace placeholder before publishing');
  return value;
}

function checkWave(e: Fields, path: string): Pick<Encounter, 'enemies' | 'roster'> {
  const counts = e.enemies;
  if (!Array.isArray(counts) || counts.length !== 4) fail(`${path}.enemies`, 'expected counts for 1, 2, 3 and 4 players');
  for (const [index, count] of counts.entries()) {
    if (!Number.isInteger(count) || count < 1 || count > 45) fail(`${path}.enemies[${index}]`, 'expected 1–45 regulars');
    if (index && count < counts[index - 1]) fail(`${path}.enemies`, 'counts must not decrease with party size');
  }

  const roster = e.roster;
  if (!Array.isArray(roster) || !roster.length || !roster.every(isMeatRegular)) {
    fail(`${path}.roster`, 'expected a non-empty spawn rotation of regular Meat Hunt fighters');
  }
  return { enemies: [counts[0], counts[1], counts[2], counts[3]], roster };
}

function checkEncounter(value: unknown, path: string, published: boolean, previousStop: number, assetExists?: AssetExists): Encounter {
  const e = fields(value, path, ['id', 'landmark', 'stop', 'enemies', 'roster', 'boss', 'cooler', 'followUp'], assetExists);
  const stop = e.stop;
  if (typeof stop !== 'number' || !Number.isSafeInteger(stop)) fail(`${path}.stop`, 'expected an integer camera right edge');
  if (previousStop === 0 && stop !== VIEW_WIDTH) fail(`${path}.stop`, `first stop must be ${VIEW_WIDTH}`);
  if (previousStop && (stop - previousStop < 650 || stop - previousStop > 950)) {
    fail(`${path}.stop`, `advance 650–950 world units from ${previousStop}`);
  }
  const opening = checkWave(e, path);
  if (e.boss !== undefined && !isMeatBoss(e.boss)) fail(`${path}.boss`, 'expected a Meat Hunt boss');
  const nextPath = `${path}.followUp`;
  const followUp = e.followUp === undefined ? undefined :
    checkWave(fields(e.followUp, nextPath, ['enemies', 'roster'], assetExists), nextPath);
  if (followUp) {
    if (e.boss) fail(nextPath, 'follow-up waves require a regular encounter');
    const first = opening.enemies.map((total, i) => total - followUp.enemies[i]);
    if (first.some((count, i) => count < 1 || (i > 0 && count < first[i - 1]))) {
      fail(nextPath, 'leave a positive, nondecreasing opening count for every party size');
    }
  }
  // Early v1 drafts could opt into a cooler. Read that legacy flag without
  // carrying a checkpoint heal into the game; every area now uses KO drops.
  if (e.cooler !== undefined && typeof e.cooler !== 'boolean') fail(`${path}.cooler`, 'expected an optional boolean');
  return {
    id: id(e.id, `${path}.id`),
    landmark: text(e.landmark, `${path}.landmark`, published),
    stop, ...opening,
    ...(followUp ? { followUp } : {}),
    ...(e.boss === undefined ? {} : { boss: e.boss }),
  };
}

function checkLevel(value: unknown, path: string, assetExists?: AssetExists): AuthoredLevel {
  const level = fields(value, path, ['status', 'id', 'area', 'name', 'intro', 'exit', 'encounters'], assetExists);
  if (level.status !== 'draft' && level.status !== 'published') fail(`${path}.status`, 'expected draft or published');
  const published = level.status === 'published';
  if (!Array.isArray(level.encounters) || !level.encounters.length) fail(`${path}.encounters`, 'expected at least one fight');
  const encounters: Encounter[] = [];
  const seen = new Set<string>();
  let previousStop = 0;
  for (const [index, raw] of level.encounters.entries()) {
    const here = `${path}.encounters[${index}]`;
    const encounter = checkEncounter(raw, here, published, previousStop, assetExists);
    unique(encounter.id, seen, `${here}.id`);
    if (encounter.boss && index !== level.encounters.length - 1) fail(`${here}.boss`, 'boss must appear only in the last fight');
    encounters.push(encounter);
    previousStop = encounter.stop;
  }
  if (!encounters.at(-1)?.boss) fail(`${path}.encounters`, 'expected one final boss with regular minions');
  return {
    status: level.status,
    id: id(level.id, `${path}.id`),
    area: id(level.area, `${path}.area`),
    name: text(level.name, `${path}.name`, published),
    intro: text(level.intro, `${path}.intro`, published),
    exit: text(level.exit, `${path}.exit`, published),
    encounters,
  };
}

export function readLevelCatalog(value: unknown, assetExists?: AssetExists) {
  const catalog = fields(value, 'catalog', ['version', 'levels'], assetExists);
  if (catalog.version !== 1) fail('catalog.version', 'expected 1');
  if (!Array.isArray(catalog.levels)) fail('catalog.levels', 'expected an ordered array');
  const seen = new Set<string>();
  const levels = catalog.levels.map((raw, index) => {
    const here = `levels[${index}]`;
    const level = checkLevel(raw, here, assetExists);
    unique(level.id, seen, `${here}.id`);
    return level;
  });
  const published = levels.filter(level => level.status === 'published');
  const sausageAlley = published.find(level => level.id === 'sausage-alley' && level.area === 'meat-hunt');
  if (!sausageAlley) fail('catalog.levels', 'missing published meat-hunt/sausage-alley entry point');
  if (sausageAlley.encounters.at(-1)?.boss !== 'baron') fail('sausage-alley.encounters', 'expected Baron at the dock');
  const poolside = published.find(level => level.id === 'poolside-bbq-ambush' && level.area === 'meat-hunt');
  if (poolside && poolside.encounters.at(-1)?.boss !== 'colonel') fail('poolside-bbq-ambush.encounters', 'expected Colonel at the side gate');
  const stampede = sausageAlley.encounters.find(e => e.id === 'sausage-stampede');
  if (!stampede || STAMPEDE_LIMIT.some((peak, i) => stampede.enemies[i] - (stampede.followUp?.enemies[i] ?? 0) < peak)) {
    fail('sausage-alley.sausage-stampede', `expected enough regulars for peak crowds of ${STAMPEDE_LIMIT.join('/')}`);
  }
  return { levels, published, sausageAlley };
}
