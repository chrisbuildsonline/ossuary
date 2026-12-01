// The launcher's build: three pages (the gallery, the summon page and the host of a summoned app) and one worker.
// scripts/build-dist.ts calls it as `vite build apps/launcher --base ./ --outDir dist`, so every link stays relative.
//
// The worker is summoned-sw.js, scoped to summoned.html only. The core PWA plugin cannot make it: it writes sw.js, answers every
// navigation with index.html and precaches the whole folder. The launcher must keep no sw.js and no manifest at its root, and the
// summon page needs the network like the gallery, so this step precaches exactly what summoned.html loads.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Plugin, defineConfig } from 'vite';
import { precacheList } from '../../packages/ossuary-core/src/pwa/precache.ts';

const here = dirname(fileURLToPath(import.meta.url));
const WORKER = 'summoned-sw.js';
const PAGE = 'summoned.html';

/** Every file under `dir`, with `/` separators. */
function filesUnder(dir: string): string[] {
  return (readdirSync(dir, { recursive: true }) as string[]).filter((f) => statSync(join(dir, f)).isFile()).map((f) => f.split(sep).join('/'));
}

/**
 * The files `page` loads: the files it names, then the files each of those names, down to the fonts. Only the launcher's own
 * files count (the root and assets/). The pages, the source maps and the worker are never part of the list.
 */
function filesLoadedBy(page: string, dir: string, files: readonly string[]): string[] {
  const own = files.filter((f) => (!f.includes('/') || f.startsWith('assets/')) && !/\.(html|map)$/.test(f) && f !== WORKER);
  const byName = new Map(own.map((f) => [f.split('/').pop() ?? f, f]));
  const seen = new Set<string>();
  const queue = [page];
  while (queue.length > 0) {
    const text = readFileSync(join(dir, queue.pop() ?? ''), 'utf8');
    for (const token of text.matchAll(/[\w.-]+\.(?:js|css|woff2?|svg|png|webmanifest)/g)) {
      const file = byName.get(token[0]);
      if (file && !seen.has(file)) {
        seen.add(file);
        if (/\.(js|css)$/.test(file)) queue.push(file);
      }
    }
  }
  return [...seen];
}

function summonedWorker(): Plugin {
  return {
    name: 'ossuary-summoned-worker',
    apply: 'build',
    enforce: 'post',
    // After the files are on disk, so the list and its hash are those of the real dist.
    writeBundle({ dir }) {
      if (!dir) return this.error('no output dir');
      const files = filesUnder(dir);
      const names = [PAGE, ...filesLoadedBy(PAGE, dir, files)];
      const list = precacheList(names.map((name) => ({ name, content: readFileSync(join(dir, name)) })), { prefix: 'summoned-' });
      const path = join(dir, WORKER);
      const worker = readFileSync(path, 'utf8');
      if (!worker.includes('__PRECACHE__')) return this.error(`${WORKER} was not built`);
      writeFileSync(path, worker.replaceAll('__PRECACHE__', `(${JSON.stringify(list)})`));
    },
  };
}

export default defineConfig({
  plugins: [summonedWorker()],
  build: {
    // core-sources is the core's own source text for the in-browser boundary check (about 780 kB, 200 kB gzipped). It loads
    // on the first "Raise it", never with a page, so the size warning would only repeat that.
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      input: {
        index: join(here, 'index.html'),
        summon: join(here, 'summon.html'),
        summoned: join(here, PAGE),
        'summoned-sw': join(here, 'src/summon/summoned-sw.ts'),
      },
      // The worker is a classic script, so entries keep no exports.
      preserveEntrySignatures: false,
      output: { entryFileNames: (chunk: { name: string }) => (chunk.name === 'summoned-sw' ? WORKER : 'assets/[name]-[hash].js') },
    },
  },
});
