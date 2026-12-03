// Tiny static file server for local preview and the Playwright tests. Zero dependencies.
// Serves the site folder, so the pages answer at the same paths as on the real host:
//   /index.html  /en/index.html  /mainmenu/index.html  /en/mainmenu/index.html
// A directory URL ("/", "/en/") serves its index.html, like the host does. Missing files are a plain 404, and so is
// anything in backend/.
// Usage: node tests/server.js [port]   (default 4173, or $PORT), on this machine only (127.0.0.1)
// The folder is the repo root, or $SITE_ROOT when set (e.g. SITE_ROOT=dist/oscarclubsofia.com serves the package).
// The tests also use createServer(root) to serve other folders (the package, a copy of the old site).
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.resolve(__dirname, '..');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json',
  '.mp4': 'video/mp4'
};

/** The folder the CLI serves: $SITE_ROOT (relative to the repo root) or the repo root itself. */
const siteRoot = () => path.resolve(REPO, process.env.SITE_ROOT || '.');

/** An http.Server (not yet listening) that serves `root` the way the host does. */
function createServer(root) {
  const ROOT = path.resolve(root);
  // The backend's folder is never served, as if it weren't there: a developer's backend/.env, its secrets, sits in it.
  // Windows opens a folder by other names too (another case, an NTFS stream's suffix: backend::$INDEX_ALLOCATION), so
  // each file is judged by the name the disk gives it, its real path, not by the name asked for.
  const REAL_ROOT = fs.realpathSync.native(ROOT);
  const inBackend = real => path.relative(REAL_ROOT, real).split(path.sep)[0].toLowerCase() === 'backend';
  const notFound = res => res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  return http.createServer((req, res) => {
    let rel;
    try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { rel = '/'; }
    let file = path.join(ROOT, path.normalize(rel));
    if (!file.startsWith(ROOT)) { res.writeHead(403).end('Forbidden'); return; }
    if (rel.endsWith('/')) file = path.join(file, 'index.html');
    fs.realpath.native(file, (err, real) => {
      if (err || inBackend(real)) { notFound(res); return; }
      fs.stat(real, (err, st) => {
        if (err || !st.isFile()) { notFound(res); return; }
        const head = { 'Content-Type': TYPES[path.extname(real).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' };
        // a byte range, like the host answers: browsers ask for one to seek in (and so loop) a video
        const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
        if (range && (range[1] || range[2])) {
          const start = range[1] ? Number(range[1]) : Math.max(0, st.size - Number(range[2]));
          const end = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1;
          if (start > end || start >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }).end(); return; }
          res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
          fs.createReadStream(real, { start, end }).pipe(res);
          return;
        }
        res.writeHead(200, { ...head, 'Content-Length': st.size });
        fs.createReadStream(real).pipe(res);
      });
    });
  });
}

/** Serve `root` on a free port. Resolves to { url, close() }. */
function serve(root) {
  const server = createServer(root);
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => ok({
      url: `http://127.0.0.1:${server.address().port}`,
      close: () => new Promise(done => server.close(() => done()))
    }));
  });
}

module.exports = { createServer, serve, siteRoot };

if (require.main === module) {
  const ROOT = siteRoot();
  const PORT = Number(process.argv[2] || process.env.PORT || 4173);
  if (!fs.existsSync(path.join(ROOT, 'index.html'))) { console.error(`No index.html in ${ROOT}`); process.exit(1); }
  // this machine only: the repo root holds more than the site, and nobody else on the network needs it
  createServer(ROOT).listen(PORT, '127.0.0.1', () => console.log(`Serving ${ROOT} at http://localhost:${PORT}/`));
}
