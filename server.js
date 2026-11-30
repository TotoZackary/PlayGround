// Tiny static file server with correct MIME types for ES modules.
import { createServer } from 'node:http';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve, join, extname, normalize } from 'node:path';

const root = resolve(process.cwd());
const port = Number(process.env.PORT || 3000);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

if (process.env.OPENCODE_WEB_DIR) {
  try {
    writeFileSync(
      join(process.env.OPENCODE_WEB_DIR, 'deployment-output.json'),
      JSON.stringify({ project: root, directory: root }),
    );
  } catch (err) {
    console.warn('Could not write deployment-output.json:', err.message);
  }
}

function send(res, status, body, type = 'text/plain; charset=utf-8', head = false) {
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(head ? undefined : body);
}

const server = createServer((req, res) => {
  const head = req.method === 'HEAD';
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send(res, 405, 'Method not allowed');
    return;
  }
  try {
    const url = new URL(req.url, 'http://localhost');
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      send(res, 400, 'Bad request');
      return;
    }
    const relative = normalize(pathname).replace(/^([/\\])+/, '');
    const file = resolve(root, relative || 'index.html');
    if (file !== root && !file.startsWith(root + '/')) {
      send(res, 404, 'Not found');
      return;
    }
    let target = file;
    try {
      if (statSync(target).isDirectory()) target = join(target, 'index.html');
    } catch {
      send(res, 404, 'Not found');
      return;
    }
    const content = readFileSync(target);
    const type = MIME[extname(target).toLowerCase()] || 'application/octet-stream';
    const ext = extname(target).toLowerCase();
    const noCache = ext === '.html' || ext === '.js' || ext === '.css' || ext === '.json';
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': content.length,
      'Cache-Control': noCache ? 'no-cache' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(head ? undefined : content);
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') send(res, 404, 'Not found');
    else {
      console.error(err);
      send(res, 500, 'Internal error');
    }
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Geometry Dash serving ${root} on http://localhost:${port}`);
});
