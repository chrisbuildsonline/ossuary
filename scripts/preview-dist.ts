// Serves dist/ (the launcher and the three apps) as a plain static host would, on $PORT (default 4180) on every
// interface. Usage: bun scripts/preview-dist.ts, after bun run build.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { type Server, createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

const decode = (path: string): string | undefined => {
  try {
    return decodeURIComponent(path);
  } catch {
    return undefined;
  }
};

/** The path inside root that a URL path names, or undefined when it leaves root. */
function inside(root: string, urlPath: string): string | undefined {
  const path = decode(urlPath.split(/[?#]/)[0] ?? '/');
  if (path === undefined) return undefined;
  const full = resolve(root, `.${path}`);
  return full === root || full.startsWith(root + sep) ? full : undefined;
}

/** The file to send for a URL path: a folder gives its index.html. Undefined for no file or a path outside root. */
export function fileFor(root: string, urlPath: string): string | undefined {
  const full = inside(resolve(root), urlPath);
  if (!full || !existsSync(full)) return undefined;
  const file = statSync(full).isDirectory() ? join(full, 'index.html') : full;
  return existsSync(file) && statSync(file).isFile() ? file : undefined;
}

/** Every interface: inside a container, loopback alone cannot be reached from the host. */
export const HOST = '0.0.0.0';
const DEFAULT_PORT = 4180;

/** The PORT variable as a TCP port, or 4180 when it is missing or not a whole number from 1 to 65535. */
export function portFrom(env: Record<string, string | undefined>): number {
  const text = env.PORT ?? '';
  const port = /^\d+$/.test(text) ? Number(text) : 0;
  return port >= 1 && port <= 65535 ? port : DEFAULT_PORT;
}

export function serveDist(root: string, port: number, host = HOST): Server {
  return createServer((req, res) => {
    const url = req.url ?? '/';
    const path = url.split(/[?#]/)[0] ?? '/';
    const full = inside(resolve(root), url);
    // A folder without its slash would resolve relative links one level up.
    if (full && !path.endsWith('/') && existsSync(full) && statSync(full).isDirectory()) {
      // One leading slash only: "//name/" would send the browser to another host.
      res.writeHead(301, { location: `/${path.replace(/^\/+/, '')}/` }).end();
      return;
    }
    const file = fileFor(root, url);
    if (!file) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
      return;
    }
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  }).listen(port, host);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = portFrom(process.env);
  serveDist(fileURLToPath(new URL('../dist', import.meta.url)), port);
  console.log(`dist on http://localhost:${port} (listening on ${HOST})`);
}
