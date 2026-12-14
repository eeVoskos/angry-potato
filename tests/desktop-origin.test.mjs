import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import origin from '../desktop/game-origin.cjs';

const root = fileURLToPath(new URL('../public/', import.meta.url));

test('desktop art, fonts, and relative media resolve inside the packaged game', async () => {
  for (const name of [
    '/art/menu/title-scene.jpg',
    '/art/menu/sausage-alley-postcard.jpg',
    '/art/trails/sausage-alley.jpg',
    '/art/stages/garden/plate.webp',
    '/art/intro/waterpark.jpg',
    '/fonts/FiraSansExtraCondensed-BlackItalic.ttf',
    '/fonts/MPlusRounded1c-Regular-Greek.woff2',
    '/fonts/MPlusRounded1c-Regular-GreekExtended.woff2',
    '/fonts/MPlusRounded1c-Regular-Latin.woff2',
    '/fonts/MPlusRounded1c-Regular-LatinExtended.woff2',
    '/fonts/MPlusRounded1c-Bold-Greek.woff2',
    '/fonts/MPlusRounded1c-Bold-GreekExtended.woff2',
    '/fonts/MPlusRounded1c-Bold-Latin.woff2',
    '/fonts/MPlusRounded1c-Bold-LatinExtended.woff2',
    './audio/music/menu_theme.mp3',
    './video/waterslide-finale.mp4',
  ]) {
    const request = new Request(new URL(name, origin.home), { headers: { Range: 'bytes=32-63' } });
    const file = await readFile(path.join(root, name));
    const response = await origin.serveGame(request, root);
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('content-range'), `bytes 32-63/${file.length}`);
    assert.match(response.headers.get('content-security-policy'), /script-src 'self'/);
    if (name.endsWith('.woff2')) assert.equal(response.headers.get('content-type'), 'font/woff2');
    if (name.endsWith('.mp4')) assert.equal(response.headers.get('content-type'), 'video/mp4');
    if (name.endsWith('.webp')) assert.equal(response.headers.get('content-type'), 'image/webp');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), file.subarray(32, 64));
    const suffix = await origin.serveGame(new Request(request.url, { headers: { Range: 'bytes=-2' } }), root);
    assert.deepEqual(Buffer.from(await suffix.arrayBuffer()), file.subarray(-2));
    const bad = await origin.serveGame(new Request(request.url, { headers: { Range: `bytes=${file.length}-` } }), root);
    assert.equal(bad.status, 416);
  }
});

test('the desktop origin only reads game assets', async () => {
  for (const url of ['potato://other/index.html', 'https://game/index.html',
    'potato://game/art/%2e%2e%2f%2e%2e%2fmain.cjs', 'potato://game/%5c..%5cpreload.cjs', 'potato://game/.env.local']) {
    assert.equal((await origin.serveGame(new Request(url), root)).status, 404);
  }
  const post = new Request(origin.home, { method: 'POST' });
  assert.equal((await origin.serveGame(post, root)).status, 405);
});
