import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

/** Absolute path inside distDir, or null when the URL is malformed or escapes it. */
function safeResolve(distDir, urlPathname) {
  let clean;
  try {
    clean = decodeURIComponent(urlPathname.split('?')[0]);
  } catch {
    return null;
  }
  if (clean.includes('\0')) return null;
  const full = path.resolve(distDir, '.' + (clean === '/' ? '/index.html' : clean));
  return full.startsWith(distDir + path.sep) ? full : null;
}

function isFile(filePath) {
  return fs.statSync(filePath, { throwIfNoEntry: false })?.isFile() ?? false;
}

function sendText(res, status, message) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(message);
}

export const createAppServer = (distDir = path.join(__dirname, 'dist')) => http.createServer((req, res) => {
  const urlPath = req.url || '/';

  // Security headers compatible with Firebase Auth popup & PWA service worker
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendText(res, 405, 'Method Not Allowed');
    return;
  }

  let filePath = safeResolve(distDir, urlPath);
  if (!filePath) {
    sendText(res, 400, 'Bad Request');
    return;
  }
  if (!isFile(filePath)) {
    // A missing build asset must be a 404: HTML in its place would fail as a script
    if (filePath.startsWith(path.join(distDir, 'assets') + path.sep)) {
      sendText(res, 404, 'Not Found');
      return;
    }
    // SPA fallback to index.html
    filePath = path.join(distDir, 'index.html');
    if (!isFile(filePath)) {
      sendText(res, 503, 'The app has not been built. Run "npm run build" first.');
      return;
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  if (filePath.includes(`${path.sep}assets${path.sep}`)) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  } else if (path.basename(filePath) === 'sw.js') {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  } else {
    res.setHeader('Cache-Control', 'no-cache');
  }

  res.writeHead(200, { 'Content-Type': contentType });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(filePath)
    .on('error', () => res.destroy())
    .pipe(res);
});

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createAppServer().listen(PORT, HOST, () => {
    console.log(`Azul Palace listening at http://localhost:${PORT}`);
  });
}
