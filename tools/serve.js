import { createServer } from 'node:http';
import { realpathSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('../site', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

export async function resolveFile(root, url) {
  let path;
  try {
    path = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  } catch {
    return null;
  }
  if (path.includes('\0')) return null;
  let file = resolve(join(root, path));
  // Encoded "../" survives URL parsing, so check the final path as well.
  if (file !== root && !file.startsWith(root + sep)) return null;
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    await stat(file);
    return file;
  } catch {
    return null;
  }
}

export function serve({ root = SITE, port = 0, host = '127.0.0.1' } = {}) {
  const server = createServer(async (req, res) => {
    const file = await resolveFile(root, req.url);
    if (!file) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
      return;
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, {
        'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
        'Cache-Control': 'no-cache',
      }).end(body);
    } catch {
      res.writeHead(500).end();
    }
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, host, () => ok(server));
  });
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lan = process.argv.includes('--lan');
  const port = Number(process.env.PORT ?? 47310);
  try {
    await serve({ port, host: lan ? '0.0.0.0' : '127.0.0.1' });
  } catch (e) {
    console.error(e.code === 'EADDRINUSE' ? `Port ${port} is in use. Try PORT=47311 npm start` : e.message);
    process.exit(1);
  }
  console.log(`Bowling is running at http://localhost:${port}`);
  if (lan) {
    for (const n of Object.values(networkInterfaces()).flat()) {
      if (n.family === 'IPv4' && !n.internal) console.log(`On your network:       http://${n.address}:${port}`);
    }
  }
}
