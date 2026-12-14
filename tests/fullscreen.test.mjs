import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import video from '../desktop/video.cjs';
import { bindFullscreen } from '../src/ui/fullscreen.ts';

test('desktop defaults to fullscreen for new and upgraded profiles, and remembers an explicit Off', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'potato-video-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'video.json');
  assert.equal(video.readFullscreen(file), true);
  for (const invalid of ['{', 'null', '{}', '{"fullscreen":"false"}']) {
    writeFileSync(file, invalid);
    assert.equal(video.readFullscreen(file), true);
  }
  for (const mode of [false, true]) {
    video.saveFullscreen(file, mode);
    assert.equal(video.readFullscreen(file), mode);
  }
});

test('a newer native transition wins over a delayed initial state read, and leaving Video unsubscribes', async t => {
  let read, changed, requested;
  const desktop = {
    getFullscreen: () => new Promise(resolve => { read = resolve; }),
    onFullscreenChange(callback) { changed = callback; return () => { changed = undefined; }; },
    async setFullscreen(mode) { requested = mode; },
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { angryPotatoDesktop: desktop } });
  t.after(() => original ? Object.defineProperty(globalThis, 'window', original) : delete globalThis.window);
  const label = {}, note = {}, attrs = {};
  const button = { ownerDocument: { documentElement: {} }, querySelector: s => s === 'b' ? label : note,
    setAttribute: (k, v) => { attrs[k] = v; } };
  const view = new AbortController();
  bindFullscreen(button, view.signal, () => {});
  changed(true);
  read(false);
  await Promise.resolve();
  assert.equal(attrs['aria-pressed'], 'true');
  await button.onclick();
  assert.equal(requested, false);
  assert.equal(label.textContent, 'On'); // macOS has not completed its animation yet.
  changed(false);
  assert.equal(label.textContent, 'Off');
  view.abort();
  assert.equal(changed, undefined);
});
