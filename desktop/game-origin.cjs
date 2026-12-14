const path = require('node:path');
const { openAsBlob } = require('node:fs');

const home = 'potato://game/index.html';
const policy = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:", "media-src 'self' blob:", "connect-src 'self' blob:",
  "object-src 'none'", "frame-src 'none'", "frame-ancestors 'none'", "base-uri 'none'",
].join('; ');

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp',
};

function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end && Number.isSafeInteger(start) ? { start, end } : null;
}

// Only the shipped renderer is addressable. A file-backed Blob serves
// Media byte ranges without buffering a full recording on every seek.
async function serveGame(request, gameRoot) {
  const url = new URL(request.url);
  if (url.protocol !== 'potato:' || url.host !== 'game' || url.username || url.password) {
    return new Response(null, { status: 404 });
  }
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
  let name;
  try {
    name = decodeURIComponent(url.pathname).slice(1) || 'index.html';
  } catch {
    return new Response(null, { status: 400 });
  }
  if (/[\\:\0]/.test(name) || name.split('/').some(part => !part || part.startsWith('.'))) {
    return new Response(null, { status: 404 });
  }

  try {
    const type = types[path.extname(name)] ?? 'application/octet-stream';
    const file = await openAsBlob(path.join(gameRoot, name), { type });
    const headers = new Headers({ 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Security-Policy': policy });
    let body = file, status = 200;
    const requested = request.headers.get('range');
    if (requested) {
      const range = byteRange(requested, file.size);
      if (!range) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${file.size}` } });
      headers.set('Content-Range', `bytes ${range.start}-${range.end}/${file.size}`);
      body = file.slice(range.start, range.end + 1, type);
      status = 206;
    }
    headers.set('Content-Length', String(body.size));
    return new Response(request.method === 'HEAD' ? null : body, { status, headers });
  } catch {
    return new Response(null, { status: 404 });
  }
}

module.exports = { home, serveGame };
