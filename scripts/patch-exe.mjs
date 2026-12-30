// Writes a copy of the Electron executable with the game's icon and version details.
// Usage: node scripts/patch-exe.mjs <electron.exe> <output.exe> <icon.ico> <package version>
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Data, NtExecutable, NtExecutableResource, Resource } from 'resedit';

const [source, output, icon, version] = process.argv.slice(2);
const exe = NtExecutable.from(readFileSync(source));
const res = NtExecutableResource.from(exe);

// Explorer shows the first icon group, so replace Electron's in place.
const [group] = Resource.IconGroupEntry.fromEntries(res.entries);
Resource.IconGroupEntry.replaceIconsForResource(res.entries, group.id, group.lang,
  Data.IconFile.from(readFileSync(icon)).icons.map(item => item.data));

const [info] = Resource.VersionInfo.fromEntries(res.entries);
const [language] = info.getAllLanguagesForStringValues();
const name = path.basename(output, '.exe');
// Windows versions are numeric; ProductVersion's text carries the full playtest ID.
const numeric = `${version.split('-', 1)[0]}.0`;
info.setFileVersion(numeric, language.lang);
info.setProductVersion(numeric, language.lang);
info.setStringValues(language, {
  CompanyName: 'Angry Potato contributors',
  FileDescription: name,
  InternalName: name,
  LegalCopyright: readFileSync(new URL('../LICENSE', import.meta.url), 'utf8').match(/^Copyright.*$/m)[0],
  OriginalFilename: path.basename(output),
  ProductName: name,
  ProductVersion: version,
});
info.outputToResourceEntries(res.entries);

res.outputResource(exe);
writeFileSync(output, Buffer.from(exe.generate()));
