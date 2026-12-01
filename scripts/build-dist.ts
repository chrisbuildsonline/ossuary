// Builds the launcher and the three apps into one dist/: the launcher at the root, each app in its own folder.
// The relative base keeps every asset, manifest and service worker working from any sub-path.
// Usage: bun scripts/build-dist.ts [--out <dir>]. The launcher goes first, because it empties the output folder.
// --out builds somewhere other than dist/ (the thumbnails script uses it, so it never races a test build).
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const vite = join(root, 'node_modules/.bin/vite');
const outAt = process.argv.indexOf('--out');
const dist = outAt > 0 && process.argv[outAt + 1] ? resolve(process.argv[outAt + 1] as string) : join(root, 'dist');
const targets = [
  { app: 'apps/launcher', out: dist },
  { app: 'apps/pantry-reaper', out: join(dist, 'pantry-reaper') },
  { app: 'apps/warranty-wraith', out: join(dist, 'warranty-wraith') },
  { app: 'apps/library-lich', out: join(dist, 'library-lich') },
];

// Always a production build: an inherited NODE_ENV=test (vitest) would turn import.meta.env.PROD off and drop the worker.
const env = { ...process.env, NODE_ENV: 'production' };

for (const { app, out } of targets) {
  const run = spawnSync(vite, ['build', app, '--base', './', '--outDir', out, '--emptyOutDir'], { cwd: root, env, stdio: 'inherit' });
  if (run.status !== 0) process.exit(run.status ?? 1);
}
