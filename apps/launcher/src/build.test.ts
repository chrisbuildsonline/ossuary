// The one static build: the launcher at dist/, each app in its own folder, all of it working from any sub-path.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { type AddressInfo, createServer } from 'node:net';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { REMIX_URL, cards } from './cards';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const dist = join(repo, 'dist');

const filesIn = (dir: string): string[] =>
  (readdirSync(dir, { recursive: true }) as string[]).filter((f) => statSync(join(dir, f)).isFile()).map((f) => f.split(sep).join('/'));
const read = (...path: string[]) => readFileSync(join(dist, ...path), 'utf8');
const scripts = (dir: string) => filesIn(join(dist, dir)).filter((f) => f.endsWith('.js')).map((f) => read(dir, f));

/** Every src and href in a page and every url() in a stylesheet. */
const linksIn = (text: string) => [...text.matchAll(/\b(?:src|href)="([^"]*)"|url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((m) => m[1] ?? m[2] ?? '');

/** The precache list the plugin writes into sw.js. */
function precacheIn(file: string): { cacheName: string; urls: string[] } {
  const found = /\((\{"cacheName":"[^"]+","urls":\[[^\]]*\]\})\)/.exec(read(file));
  expect(found, `${file} carries its precache list`).not.toBeNull();
  return JSON.parse(found?.[1] ?? '{}');
}
const precacheOf = (folder: string) => precacheIn(`${folder}/sw.js`);

/**
 * True for the chunk that carries the core sources as text, for the boundary check of the summon page. That text includes the
 * core's own worker registration code as a string, so the word `serviceWorker` is in it without being run. The run-time check
 * that the summon page registers no worker is in the e2e specs.
 */
const embedsCore = (file: string): boolean => read(file).includes('src/engine/evaluate.ts');

/**
 * The files a page of the launcher loads, found the way a browser would: the files it links, then the files each of those names,
 * down to the fonts. Only the launcher's own files (the root and assets/) count; the app folders keep their own copies.
 */
function loadedBy(page: string): string[] {
  const own = filesIn(dist).filter((f) => (!f.includes('/') || f.startsWith('assets/')) && !/\.(html|map)$/.test(f) && f !== 'summoned-sw.js');
  const byName = new Map(own.map((f) => [f.split('/').pop() ?? f, f]));
  const seen = new Set<string>();
  const queue = [page];
  while (queue.length > 0) {
    const text = read(queue.pop() ?? '');
    for (const token of text.matchAll(/[\w.-]+\.(?:js|css|woff2?|svg|png|webmanifest)/g)) {
      const file = byName.get(token[0]);
      if (file && !seen.has(file)) {
        seen.add(file);
        if (/\.(js|css)$/.test(file)) queue.push(file);
      }
    }
  }
  return [...seen].sort();
}

describe('bun run build', () => {
  beforeAll(() => {
    execFileSync('bun', ['run', 'build'], { cwd: repo, stdio: 'pipe' });
  }, 180_000);

  it('writes the launcher to dist/ and each app to its own folder', () => {
    expect(read('index.html')).toContain('<title>Ossuary</title>');
    for (const c of cards) expect(read(c.folder, 'index.html')).toContain(`<title>${c.name}</title>`);
  });

  it('builds the three pages of the launcher: the gallery, the summon page and the host of a summoned app', () => {
    expect(read('summon.html')).toContain('<title>Raise a new app');
    expect(read('summoned.html')).toContain('<title>Ossuary app</title>');
    // The summon page carries the core sources as text for its boundary check; the host of the app does not.
    const carries = (page: string) => loadedBy(page).filter((f) => f.endsWith('.js') && read(f).includes('src/engine/evaluate.ts'));
    expect(carries('summon.html').length).toBeGreaterThan(0);
    expect(carries('summoned.html')).toEqual([]);
    expect(carries('index.html')).toEqual([]);
  });

  it('links every asset of every page and stylesheet relatively, to a file that exists', () => {
    const sources = filesIn(dist).filter((f) => /\.(html|css)$/.test(f));
    expect(sources).toEqual(
      expect.arrayContaining(['index.html', 'summon.html', 'summoned.html', 'pantry-reaper/index.html', 'warranty-wraith/index.html', 'library-lich/index.html']),
    );
    const bad: string[] = [];
    for (const file of sources) {
      for (const url of linksIn(read(file))) {
        if (url.startsWith('data:')) continue;
        if (/^(\/|[a-z][a-z0-9+.-]*:)/i.test(url)) bad.push(`${file}: ${url} is not relative`);
        else if (!existsSync(resolve(dirname(join(dist, file)), url.split(/[?#]/)[0] ?? ''))) bad.push(`${file}: ${url} is missing`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('builds no script that loads from the site root', () => {
    for (const folder of ['', ...cards.map((c) => c.folder)]) {
      for (const js of scripts(folder)) expect(js).not.toMatch(/["'`]\/assets\//);
    }
  });

  for (const c of cards) {
    it(`${c.folder}: ships a manifest scoped to its folder with relative icons`, () => {
      const manifest = JSON.parse(read(c.folder, 'manifest.webmanifest')) as { scope: string; start_url: string; icons: { src: string }[] };
      expect(manifest).toMatchObject({ scope: './', start_url: './' });
      for (const icon of manifest.icons) {
        expect(icon.src).not.toMatch(/^(\/|[a-z]+:)/);
        expect(existsSync(join(dist, c.folder, icon.src)), icon.src).toBe(true);
      }
    });

    it(`${c.folder}: registers ./sw.js, whose precache list is exactly its own folder`, () => {
      expect(scripts(c.folder).some((js) => /serviceWorker\.register\(["'`]\.\/sw\.js["'`]\)/.test(js))).toBe(true);
      const precache = precacheOf(c.folder);
      expect(precache.cacheName).toMatch(new RegExp(`^${c.folder}-[0-9a-f]{8}$`));
      const own = filesIn(join(dist, c.folder)).filter((f) => f !== 'sw.js' && !f.endsWith('.map'));
      expect([...precache.urls].sort()).toEqual(own.map((f) => `./${f}`).sort());
      expect(precache.urls).toContain('./index.html');
    });
  }

  it('is served by bun run preview on $PORT with a 200 for the launcher and every app folder', async () => {
    // A port that is free right now, handed to the server the way a container would: through PORT.
    const probe = createServer().listen(0);
    await new Promise((done) => probe.once('listening', done));
    const port = (probe.address() as AddressInfo).port;
    await new Promise((done) => probe.close(done));

    const server = spawn('bun', ['run', 'preview'], { cwd: repo, env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
    try {
      await new Promise<void>((done, fail) => {
        server.stdout.on('data', (chunk: Buffer) => chunk.toString().includes(`:${port}`) && done());
        server.once('exit', (code) => fail(new Error(`bun run preview exited with ${code}`)));
      });
      const paths = ['/', ...cards.map((c) => `/${c.folder}/`)];
      expect(paths).toEqual(['/', '/pantry-reaper/', '/warranty-wraith/', '/library-lich/']);
      const answers = await Promise.all(paths.map(async (p) => [p, (await fetch(`http://127.0.0.1:${port}${p}`)).status]));
      expect(answers).toEqual(paths.map((p) => [p, 200]));
    } finally {
      server.kill();
    }
  });

  it('puts no sw.js or manifest at the root, so the launcher never controls an app folder', () => {
    expect(existsSync(join(dist, 'sw.js'))).toBe(false);
    expect(existsSync(join(dist, 'manifest.webmanifest'))).toBe(false);
    // The one worker at the root is the one of summoned.html, and nothing else at the root is a script.
    expect(filesIn(dist).filter((f) => !f.includes('/') && f.endsWith('.js'))).toEqual(['summoned-sw.js']);
    const launcherJs = filesIn(dist).filter((f) => !f.includes('/') || f.startsWith('assets/'));
    // Reading navigator.serviceWorker is allowed (stage alerts ask whether a worker controls the page, to show a
    // notification through it). Registering one is not: that is what could take control of an app folder.
    for (const f of launcherJs.filter((x) => x.endsWith('.js') && !embedsCore(x))) expect(read(f), f).not.toMatch(/serviceWorker\s*\??\.\s*register\b/);
  });

  it('loads the core sources only when an app is raised, so the summon page opens light', () => {
    const html = read('summon.html');
    const upfront = [...html.matchAll(/<(?:script[^>]*src|link[^>]*rel="modulepreload"[^>]*href)="\.\/([^"]+\.js)"/g)].map((m) => m[1] ?? '');
    expect(upfront.length).toBeGreaterThan(0);
    for (const file of upfront) expect(embedsCore(file), `${file} is loaded up front`).toBe(false);
    expect(Math.max(...upfront.map((f) => read(f).length))).toBeLessThan(200_000);
    // The boundary check still reads the whole core: one chunk of loadedBy('summon.html') carries it.
    expect(loadedBy('summon.html').filter((f) => f.endsWith('.js') && embedsCore(f))).toHaveLength(1);
  });

  it('registers no worker from index.html or summon.html, nor from any script they load', () => {
    for (const page of ['index.html', 'summon.html']) {
      expect(read(page), page).not.toMatch(/serviceWorker|sw\.js/);
      for (const file of loadedBy(page).filter((f) => f.endsWith('.js') && !embedsCore(f))) expect(read(file), `${page} loads ${file}`).not.toContain('serviceWorker');
    }
  });

  it('registers ./summoned-sw.js from summoned.html alone, with the scope ./summoned.html', () => {
    expect(read('summoned.html')).toMatch(/serviceWorker\.register\(\s*["']\.\/summoned-sw\.js["']\s*,\s*\{\s*scope:\s*["']\.\/summoned\.html["']/);
    // A worker scope is a URL prefix: the query of ?app=<id> does not count, and the summon page is another path.
    expect(read('summoned.html').match(/scope:\s*["']([^"']+)["']/)?.[1]).toBe('./summoned.html');
    expect('./summoned.html'.startsWith('./summon.html')).toBe(false);
  });

  it('summoned-sw.js precaches exactly the files summoned.html loads, and nothing of the summon page or the launcher', () => {
    const worker = read('summoned-sw.js');
    expect(worker).not.toMatch(/^\s*(import|export)\s/m);
    const precache = precacheIn('summoned-sw.js');
    expect(precache.cacheName).toMatch(/^summoned-[0-9a-f]{8}$/);
    const loaded = loadedBy('summoned.html');
    expect(loaded.some((f) => f.endsWith('.js'))).toBe(true);
    expect(loaded.some((f) => f.endsWith('.woff2'))).toBe(true);
    expect([...precache.urls].sort()).toEqual(['./summoned.html', ...loaded.map((f) => `./${f}`)].sort());
    for (const page of ['./index.html', './summon.html', './summoned-sw.js']) expect(precache.urls).not.toContain(page);
    const summonOnly = loadedBy('summon.html').filter((f) => !loaded.includes(f));
    expect(summonOnly.length).toBeGreaterThan(0);
    for (const f of summonOnly) expect(precache.urls, `${f} is only for the summon page`).not.toContain(`./${f}`);
    for (const url of precache.urls) expect(existsSync(join(dist, url)), url).toBe(true);
  });

  it('points each card at a built app folder, the pill at the built summon page and the quiet link at the remix guide', () => {
    const launcherJs = filesIn(join(dist, 'assets'))
      .filter((f) => f.endsWith('.js'))
      .map((f) => read('assets', f))
      .join('\n');
    for (const c of cards) {
      expect(c.href).toBe(`./${c.folder}/`);
      expect(launcherJs).toContain(c.folder);
      expect(existsSync(join(dist, c.href, 'index.html'))).toBe(true);
    }
    expect(launcherJs).toContain('docs/REMIX.md');
    expect(launcherJs).toContain('summon.html');
    expect(existsSync(join(dist, 'summon.html'))).toBe(true);
    expect(REMIX_URL).toMatch(/^https:\/\/github\.com\/[\w.-]+\/ossuary\/blob\/main\/docs\/REMIX\.md$/);
  });
});
