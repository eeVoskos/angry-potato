import { closeSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { isLevelId, readLevelCatalog } from '../src/meat/level-format.ts';

const file = 'src/meat/level-catalog.json';

function assetExists(publicPath) {
  return statSync(join('public', publicPath), { throwIfNoEntry: false })?.isFile() === true;
}

function load() {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  readLevelCatalog(data, assetExists);
  return data;
}

function draft(area, id) {
  return {
    status: 'draft', id, area,
    name: 'TODO: Stage name',
    intro: 'TODO: What brings the party here?',
    exit: 'TODO: What did the party win or learn?',
    encounters: [
      {
        id: 'entry', landmark: 'TODO: Entry landmark', stop: 960,
        enemies: [2, 2, 3, 3], roster: ['sausage'],
      },
      {
        id: 'finale', landmark: 'TODO: Boss landmark', stop: 1700,
        enemies: [3, 4, 5, 6], roster: ['sausage', 'burger'], boss: 'baron',
      },
    ],
  };
}

function insertDraft({ area, id, after }) {
  if (!isLevelId(area) || !isLevelId(id) || (after !== undefined && !isLevelId(after))) {
    throw new Error('expected --area AREA --id ID [--after ID], all lowercase slugs');
  }
  // Reserve the temporary file before reading: two CLI writers cannot lose one another's edits.
  const temp = `${file}.new`;
  let fd;
  try {
    fd = openSync(temp, 'wx');
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error(`${temp} already exists; another writer may be active`);
    throw error;
  }
  let installed = false;
  try {
    const data = load();
    const { levels } = data;
    if (levels.some(level => level.id === id)) throw new Error(`duplicate id "${id}"`);
    const anchor = levels.findLastIndex(level => level.area === area && (after === undefined || level.id === after));
    if (after !== undefined && anchor < 0) throw new Error(`no --after level "${after}" in area "${area}"`);
    levels.splice(anchor < 0 ? levels.length : anchor + 1, 0, draft(area, id));
    readLevelCatalog(data, assetExists);
    writeFileSync(fd, `${JSON.stringify(data, null, 2)}\n`);
    renameSync(temp, file);
    installed = true;
  } finally {
    closeSync(fd);
    if (!installed) unlinkSync(temp);
  }
  console.log(`Created draft ${area}/${id} in ${file}. Fill the TODOs before publishing.`);
}

const [command, ...args] = process.argv.slice(2);
try {
  if (command === 'new') {
    const { values } = parseArgs({
      args, options: { area: { type: 'string' }, id: { type: 'string' }, after: { type: 'string' } },
    });
    insertDraft(values);
  } else if (command === 'check' && !args.length) {
    const { levels } = load();
    console.log(`${file}: OK (${levels.length} levels, ${levels.filter(level => level.status === 'published').length} published)`);
    for (const { area, id, status } of levels) console.log(`  ${area}/${id} [${status}]`);
  } else {
    throw new Error('usage: meat-levels.mjs check | new --area AREA --id ID [--after ID]');
  }
} catch (error) {
  console.error(`meat-levels: ${error.message}`);
  process.exitCode = 1;
}
