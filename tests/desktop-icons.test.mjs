import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Data, NtExecutable, NtExecutableResource, Resource } from 'resedit';

const root = fileURLToPath(new URL('../', import.meta.url));
const icoFile = path.join(root, 'desktop/AngryPotato.ico');
const pngSize = png => [png.readUInt32BE(16), png.readUInt32BE(20)];

test('the Windows icon has every Explorer size', () => {
  const icons = Data.IconFile.from(readFileSync(icoFile)).icons;
  assert.deepEqual(icons.map(icon => pngSize(Buffer.from(icon.data.bin))), [[16, 16], [32, 32], [48, 48], [256, 256]]);
});

test('the macOS icon covers 16 to 1024 pixels', () => {
  const icns = readFileSync(path.join(root, 'desktop/AngryPotato.icns'));
  assert.equal(icns.toString('latin1', 0, 4), 'icns');
  assert.equal(icns.readUInt32BE(4), icns.length);
  const types = [];
  for (let at = 8; at < icns.length; at += icns.readUInt32BE(at + 4)) types.push(icns.toString('latin1', at, at + 4));
  // 16, 32, 128, 256 and 512 points, then their @2x versions.
  for (const [type, old] of [['ic04', 'icp4'], ['ic05', 'icp5'], ['ic07'], ['ic08'], ['ic09'], ['ic11'], ['ic12'], ['ic13'], ['ic14'], ['ic10']]) {
    assert.ok(types.includes(type) || types.includes(old), `missing ${type}`);
  }
});

test('the Windows executable gets the game icon and version, keeping its other resources', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'angry-potato-exe-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const source = path.join(dir, 'electron.exe');
  const output = path.join(dir, 'Angry Potato.exe');
  const lang = { lang: 1033, codepage: 1200 };
  const manifest = { type: 24, id: 1, lang: 1033, codepage: 1200, bin: new Uint8Array(Buffer.from('<assembly/>')).buffer };

  // A minimal PE laid out like electron.exe: icon group 1, one version block, a manifest.
  const exe = NtExecutable.createEmpty(false, false);
  const res = NtExecutableResource.from(exe);
  res.entries.push(manifest);
  const placeholder = Data.IconFile.from(readFileSync(icoFile)).icons[0].data;
  Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, [placeholder]);
  Resource.VersionInfo.create(1033, {}, [{ ...lang, values: { ProductName: 'Electron', CompanyName: 'GitHub, Inc.' } }])
    .outputToResourceEntries(res.entries);
  res.outputResource(exe);
  writeFileSync(source, Buffer.from(exe.generate()));

  execFileSync('node', [path.join(root, 'scripts/patch-exe.mjs'), source, output, icoFile, '0.1.0-20261214T131056Z']);

  const { entries } = NtExecutableResource.from(NtExecutable.from(readFileSync(output)));
  const groups = Resource.IconGroupEntry.fromEntries(entries);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].getIconItemsFromEntries(entries).map(icon => pngSize(Buffer.from(icon.bin))),
    [[16, 16], [32, 32], [48, 48], [256, 256]]);
  const [info] = Resource.VersionInfo.fromEntries(entries);
  assert.deepEqual({ ...info.getStringValues(lang) }, {
    CompanyName: 'Angry Potato contributors',
    FileDescription: 'Angry Potato',
    FileVersion: '0.1.0.0',
    InternalName: 'Angry Potato',
    LegalCopyright: readFileSync(path.join(root, 'LICENSE'), 'utf8').match(/^Copyright.*$/m)[0],
    OriginalFilename: 'Angry Potato.exe',
    ProductName: 'Angry Potato',
    ProductVersion: '0.1.0-20261214T131056Z',
  });
  assert.equal(info.fixedInfo.productVersionMS, 1);
  assert.deepEqual(Buffer.from(entries.find(entry => entry.type === 24).bin), Buffer.from(manifest.bin));
});
