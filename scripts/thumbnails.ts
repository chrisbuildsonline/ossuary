/// <reference lib="dom" />
// `bun run thumbnails`: the Devpost and YouTube thumbnails and the captioned gallery, rendered with Playwright from
// real screenshots of the built apps.
//   1. Builds the launcher and the three apps into a temp folder and serves it at /ossuary/, the GitHub Pages path.
//   2. Captures each app on a first visit (its sample items, crypt theme) at 1440x900 and 390x844, plus the summon flow.
//   3. Lays the captures out in HTML with the bundled Space Grotesk and Inter (OFL) and screenshots each layout:
//      docs/thumbnail.png (1500x1000), docs/youtube-thumb.png (1280x720), docs/gallery/NN-*.png (1500x1000 each).
// No address bar is drawn, so no URL appears in any image.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Browser, type Page, chromium } from '@playwright/test';
import { serveDist } from './preview-dist.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'ossuary-thumbs-'));
// The raw captures stay in .backups/ (gitignored), so --reuse can lay out again without a new build.
const shots = join(root, '.backups/thumbs');
mkdirSync(shots, { recursive: true });
const reuse = process.argv.includes('--reuse');

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
/** The gallery window holds 1340 x 726, so desktop captures use the same shape. */
const WINDOW = { width: 1200, height: 650 };

/** Waits for fonts and every finite animation, in the page and in every shadow root. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForFunction(() => {
    const roots: (Document | ShadowRoot)[] = [document];
    for (let i = 0; i < roots.length; i++) roots[i]?.querySelectorAll('*').forEach((e) => e.shadowRoot && roots.push(e.shadowRoot));
    const finite = (a: Animation) => a.effect?.getComputedTiming().iterations !== Infinity;
    return roots.every((r) => r.getAnimations().every((a) => a.playState !== 'running' || !finite(a)));
  });
}

async function build(): Promise<string> {
  const site = join(tmp, 'site');
  mkdirSync(site);
  const out = join(site, 'ossuary');
  const run = spawnSync('bun', ['scripts/build-dist.ts', '--out', out], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  if (run.status !== 0) throw new Error('build failed');
  return site;
}

const problems: string[] = [];

async function capture(browser: Browser, base: string): Promise<void> {
  const fresh = async (size: { width: number; height: number }) => {
    const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2, hasTouch: size.width < 900 });
    const page = await context.newPage();
    // The captures double as a check that every page works from the /ossuary/ sub-path, as on GitHub Pages.
    page.on('pageerror', (e) => problems.push(`page error on ${page.url()}: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && problems.push(`console error on ${page.url()}: ${m.text()}`));
    page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} for ${r.url()}`));
    return { context, page };
  };

  for (const app of ['pantry-reaper', 'warranty-wraith', 'library-lich']) {
    for (const [label, size] of [['desktop', WINDOW], ['phone', PHONE]] as const) {
      const { context, page } = await fresh(size);
      await page.goto(`${base}${app}/`);
      await page.locator('oss-item').first().waitFor();
      await settle(page);
      await page.screenshot({ path: join(shots, `${app}-${label}.png`) });
      if (app === 'pantry-reaper' && label === 'desktop') {
        // Open the chicken sample, move it to the freezer and show why the date moved.
        await page.locator('oss-item', { hasText: /chicken thighs/i }).first().click();
        await page.locator('pr-storage-switch').getByRole('radio', { name: 'Freezer' }).click();
        await page.locator('.pr-detail oss-trace').waitFor();
        await page.waitForTimeout(400);
        await settle(page);
        await page.screenshot({ path: join(shots, 'pantry-trace.png') });
      }
      await context.close();
    }
  }

  for (const [label, size] of [['desktop', DESKTOP], ['phone', PHONE]] as const) {
    const { context, page } = await fresh(size);
    await page.goto(base);
    await page.locator('a.card').first().waitFor();
    await settle(page);
    await page.screenshot({ path: join(shots, `launcher-${label}.png`) });
    await context.close();
  }

  // The summon ritual: a preset raised into a running app, and the same page part-way through the bones.
  if ((await fetch(`${base}summon.html`)).status !== 200) {
    console.warn('no summon.html in the build yet: skipping the summon captures');
    return;
  }
  // A fourth costume: the sourdough preset with a candle on the launcher's slate palette, and one starter added in the frame.
  for (const [label, size] of [['desktop', DESKTOP], ['phone', PHONE]] as const) {
    const { context, page } = await fresh(size);
    await page.goto(`${base}summon.html`);
    await page.getByRole('button', { name: 'Sourdough starter' }).click();
    await page.getByRole('radio', { name: 'Candle' }).check();
    await page.getByRole('radio', { name: 'Slate' }).check();
    await page.evaluate(() => scrollTo(0, 0));
    // The panels without the page title: the frame and its three checks fill the gallery window.
    const panels = { x: 0, y: 160, width: DESKTOP.width, height: 740 };
    await page.getByRole('button', { name: 'Raise it' }).click();
    if (label === 'desktop') {
      await page.waitForTimeout(650);
      await page.screenshot({ path: join(shots, 'summon-ritual.png'), clip: panels });
    }
    await page.locator('.frame[data-state="running"]').waitFor({ timeout: 15_000 });
    const app = page.frameLocator('.frame iframe');
    await app.getByRole('button', { name: 'Add Sourdough starter' }).filter({ visible: true }).first().click();
    const sheet = app.locator('oss-sheet dialog');
    await sheet.getByLabel('Name', { exact: true }).fill('Rye starter');
    await sheet.getByRole('button', { name: 'Save item' }).click();
    // The "Added" toast leaves before the picture, so it never covers the list.
    await app.locator('oss-toast .toast').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => undefined);
    await page.locator('.checks').scrollIntoViewIfNeeded();
    if (label === 'desktop') await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(1600);
    await settle(page);
    await page.screenshot({ path: join(shots, `summon-${label}.png`), ...(label === 'desktop' ? { clip: panels } : {}) });
    await context.close();
  }
}

const font = (pkg: string, file: string) =>
  `file://${join(root, 'packages/ossuary-core/node_modules/@fontsource-variable', pkg, 'files', file)}`;

const BONE_PATH = 'M6.4 8.6H13.6A2.3 2.3 0 1 1 17.4 10 2.3 2.3 0 1 1 13.6 11.4H6.4A2.3 2.3 0 1 1 2.6 10 2.3 2.3 0 1 1 6.4 8.6Z';

const baseCss = `
@font-face { font-family: 'Space Grotesk'; src: url('${font('space-grotesk', 'space-grotesk-latin-wght-normal.woff2')}') format('woff2'); font-weight: 300 700; }
@font-face { font-family: 'Inter'; src: url('${font('inter', 'inter-latin-wght-normal.woff2')}') format('woff2'); font-weight: 100 900; }
* { box-sizing: border-box; margin: 0; }
html, body { width: 100%; height: 100%; }
body {
  font-family: 'Inter'; color: #efe8da; overflow: hidden; position: relative;
  background:
    radial-gradient(900px 520px at 18% 0%, rgba(255, 140, 70, .16), transparent 70%),
    radial-gradient(900px 600px at 100% 100%, rgba(120, 110, 255, .14), transparent 70%),
    #0d0f14;
}
.dust { position: absolute; inset: 0; pointer-events: none; }
.dust i { position: absolute; width: 3px; height: 3px; border-radius: 50%; background: #efe8da; opacity: .18; }
.title { font-family: 'Space Grotesk'; font-weight: 700; letter-spacing: -0.035em; line-height: .94; }
.brand { display: flex; align-items: center; gap: 12px; font-family: 'Space Grotesk'; font-weight: 700; letter-spacing: -0.02em; }
.brand svg { width: 34px; height: 34px; }
.shot { display: block; border-radius: 22px; box-shadow: 0 40px 80px rgba(0,0,0,.55), 0 0 0 1px rgba(239,232,218,.10); }
`;

/** Deterministic specks, so every render of the same image is identical. */
function dust(n: number, w: number, h: number, seed: number): string {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return `<div class="dust">${Array.from({ length: n }, () => `<i style="left:${(rnd() * w).toFixed(0)}px;top:${(rnd() * h).toFixed(0)}px;opacity:${(0.06 + rnd() * 0.18).toFixed(2)};transform:scale(${(0.6 + rnd()).toFixed(2)})"></i>`).join('')}</div>`;
}

const boneMark = (stroke = '#efe8da') =>
  `<svg viewBox="0 0 20 20"><path fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="${BONE_PATH}"/></svg>`;

/** One bone from (x1, y1) to (x2, y2): a shaft with two knuckles at each end. */
function bone(x1: number, y1: number, x2: number, y2: number, w: number): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * w * 0.55;
  const ny = (dx / len) * w * 0.55;
  const r = w * 0.72;
  const knob = (x: number, y: number) => `<circle cx="${x + nx}" cy="${y + ny}" r="${r}"/><circle cx="${x - nx}" cy="${y - ny}" r="${r}"/>`;
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="${w}" stroke-linecap="round"/>${knob(x1, y1)}${knob(x2, y2)}`;
}

/** The skeleton of an app: a frame, a top bar, a headline, two cards and a pill, all made of bones. */
function skeleton(displayW: number, displayH: number): string {
  const width = 200;
  const height = 330;
  const w = 8;
  const m = 14;
  const parts = [
    bone(m, m, width - m, m, w),
    bone(width - m, m, width - m, height - m, w),
    bone(width - m, height - m, m, height - m, w),
    bone(m, height - m, m, m, w),
    bone(m + 30, 62, width - m - 30, 62, w * 0.7),
    bone(m + 30, 104, m + 30 + (width - 2 * m - 60) * 0.62, 104, w),
    bone(m + 30, 150, width / 2 - 12, 150, w * 0.6),
    bone(m + 30, 150, m + 30, 250, w * 0.6),
    bone(m + 30, 250, width / 2 - 12, 250, w * 0.6),
    bone(width / 2 - 12, 150, width / 2 - 12, 250, w * 0.6),
    bone(width / 2 + 12, 150, width - m - 30, 150, w * 0.6),
    bone(width / 2 + 12, 150, width / 2 + 12, 250, w * 0.6),
    bone(width / 2 + 12, 250, width - m - 30, 250, w * 0.6),
    bone(width - m - 30, 150, width - m - 30, 250, w * 0.6),
    bone(width / 2 - 60, height - 58, width / 2 + 60, height - 58, w * 1.4),
  ];
  return `<svg class="skeleton" viewBox="-6 -6 ${width + 12} ${height + 12}" width="${displayW}" height="${displayH}"><g fill="#efe8da" stroke="#efe8da">${parts.join('')}</g></svg>`;
}

const jsonCard = (size: number) => `
<div class="json" style="font-size:${size}px">
  <div class="file">${boneMark('#ff9c6b')}<span>bone.json</span><small>simplified</small></div>
<pre>{
  <k>"id"</k>: <s>"pantry-reaper"</s>,
  <k>"lifespans"</k>: [{
    <k>"label"</k>: <s>"Best by"</s>,
    <k>"base"</k>: { <k>"amount"</k>: <n>7</n>,
              <k>"unit"</k>: <s>"day"</s> },
    <k>"stages"</k>: [<s>"Fresh"</s>, <s>"Use soon"</s>,
               <s>"Spoiled"</s>]
  }],
  <k>"theme"</k>: { <k>"motif"</k>: <s>"candle"</s> }
}</pre>
</div>`;

const jsonCss = `
.json { background: #171a22; border-radius: 22px; padding: 22px 26px 26px; box-shadow: 0 30px 70px rgba(0,0,0,.5), 0 0 0 1px rgba(239,232,218,.12); }
.json .file { display: flex; align-items: center; gap: 10px; font-family: 'Space Grotesk'; font-weight: 600; color: #ff9c6b; margin-bottom: 14px; font-size: 1.05em; }
.json .file svg { width: 1.4em; height: 1.4em; }
.json .file small { margin-left: auto; font: 500 0.7em 'Inter'; color: #8d8679; letter-spacing: 0.04em; text-transform: uppercase; }
.json pre { font-family: 'Inter'; font-feature-settings: 'tnum'; font-weight: 500; line-height: 1.5; color: #b9b2a5; white-space: pre; }
.json k { color: #efe8da; } .json s { color: #ffb27a; text-decoration: none; } .json n { color: #a99bff; }
`;

let arrows = 0;
const arrow = (w: number) => {
  const id = `beam${arrows++}`;
  return `<svg class="arrow" width="${w}" height="40" viewBox="0 0 ${w} 40"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${w}" y2="0"><stop offset="0" stop-color="#ff9c6b" stop-opacity=".35"/><stop offset="1" stop-color="#ffb27a"/></linearGradient></defs><path d="M4 20H${w - 16}" stroke="url(#${id})" stroke-width="5" stroke-linecap="round" stroke-dasharray="9 9"/><path d="M${w - 22} 9l13 11-13 11" fill="none" stroke="#ffb27a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
};

const img = (name: string) => `file://${join(shots, name)}`;

/** The hero: a bone spec, then the skeleton, then three phones in three costumes. Sizes are for 1500 wide, times s. */
function heroHtml(w: number, h: number, title: string, sub: string, s: number): string {
  const px = (n: number) => `${Math.round(n * s)}px`;
  const phoneW = 222 * s;
  return `<!doctype html><html><head><style>${baseCss}${jsonCss}
.left { position: absolute; left: ${px(72)}; top: ${px(62)}; width: ${px(790)}; }
.brand { font-size: ${px(30)}; color: #efe8da; }
.brand svg { width: ${px(36)}; height: ${px(36)}; }
.title { font-size: ${px(116)}; margin-top: ${px(26)}; }
.title small { display: block; margin-top: ${px(14)}; font-size: ${px(54)}; letter-spacing: -0.02em; line-height: 1.05; }
.title em { font-style: normal; color: #ffb27a; }
.sub { margin-top: ${px(24)}; font-size: ${px(29)}; line-height: 1.35; color: #b9b2a5; font-weight: 500; max-width: ${px(740)}; }
.flow { position: absolute; left: ${px(72)}; bottom: ${px(64)}; display: flex; align-items: center; gap: ${px(14)}; }
.json { flex: none; padding: ${px(18)} ${px(22)} ${px(20)}; }
.skeleton { flex: none; filter: drop-shadow(0 0 ${px(16)} rgba(239,232,218,.28)); }
.phones { position: absolute; left: ${px(858)}; top: ${px(60)}; width: ${px(590)}; height: ${px(860)}; }
.phones img { position: absolute; width: ${phoneW}px; border-radius: ${px(30)}; box-shadow: 0 ${px(30)} ${px(60)} rgba(0,0,0,.6), 0 0 0 ${px(5)} #1c1f27, 0 0 0 ${px(6)} rgba(239,232,218,.16); }
.phones img:nth-child(1) { left: 0; top: ${px(190)}; transform: rotate(-4deg); }
.phones img:nth-child(2) { left: ${px(198)}; top: ${px(50)}; z-index: 2; }
.phones img:nth-child(3) { left: ${px(396)}; top: ${px(190)}; transform: rotate(4deg); }
.glow { position: absolute; left: ${px(880)}; top: ${px(120)}; width: ${px(600)}; height: ${px(760)}; background: radial-gradient(closest-side, rgba(255,156,107,.20), transparent); }
</style></head><body>${dust(70, w, h, 7)}<div class="glow"></div>
<div class="left"><div class="brand">${boneMark()}Ossuary</div><h1 class="title">${title}</h1><p class="sub">${sub}</p></div>
<div class="flow">${jsonCard(15 * s)}${arrow(Math.round(54 * s))}${skeleton(Math.round(170 * s), Math.round(280 * s))}${arrow(Math.round(250 * s))}</div>
<div class="phones"><img src="${img('pantry-reaper-phone.png')}"><img src="${img('warranty-wraith-phone.png')}"><img src="${img('library-lich-phone.png')}"></div>
</body></html>`;
}

interface GalleryCard {
  file: string;
  title: string;
  line: string;
  body: string;
}

function galleryHtml(n: number, card: GalleryCard): string {
  return `<!doctype html><html><head><style>${baseCss}${jsonCss}
.cap { position: absolute; left: 80px; top: 62px; right: 80px; display: flex; align-items: baseline; gap: 26px; }
.num { font-family: 'Space Grotesk'; font-weight: 700; font-size: 34px; color: #ffb27a; }
.cap h1 { font-size: 64px; }
.cap p { position: absolute; top: 84px; left: 0; padding-left: 74px; font-size: 26px; color: #b9b2a5; font-weight: 500; }
.stage { position: absolute; left: 80px; right: 80px; top: 230px; bottom: 0; display: flex; justify-content: center; align-items: flex-start; gap: 36px; }
.window { width: 1340px; border-radius: 22px 22px 0 0; overflow: hidden; background: #171a22; box-shadow: 0 40px 80px rgba(0,0,0,.6), 0 0 0 1px rgba(239,232,218,.12); }
.bar { height: 44px; display: flex; align-items: center; gap: 9px; padding: 0 18px; }
.bar i { width: 13px; height: 13px; border-radius: 50%; background: #3a3d47; }
.bar b { margin-left: 14px; font: 600 15px 'Inter'; color: #8d8679; }
.window img { display: block; width: 100%; }
.phone { width: 300px; border-radius: 32px; box-shadow: 0 30px 60px rgba(0,0,0,.6), 0 0 0 5px #1c1f27, 0 0 0 6px rgba(239,232,218,.14); }
.phone-label { margin-top: 18px; text-align: center; font: 600 22px 'Space Grotesk'; color: #efe8da; }
</style></head><body>${dust(50, 1500, 1000, n * 31)}
<div class="cap"><span class="num">${String(n).padStart(2, '0')}</span><h1 class="title">${card.title}</h1><p>${card.line}</p></div>
<div class="stage">${card.body}</div></body></html>`;
}

const windowed = (shot: string, label: string) => `<div class="window"><div class="bar"><i></i><i></i><i></i><b>${label}</b></div><img src="${img(shot)}"></div>`;
const phone = (shot: string, label: string) => `<div><img class="phone" src="${img(shot)}"><div class="phone-label">${label}</div></div>`;

const gallery: GalleryCard[] = [
  {
    file: 'warranty-wraith',
    title: 'Recalled? Claim ready.',
    line: 'Warranty Wraith checks purchases against 264 CPSC recalls and writes the claim before the warranty dies.',
    body: windowed('warranty-wraith-desktop.png', 'Warranty Wraith'),
  },
  {
    file: 'summon',
    title: 'Raise a new app in four seconds',
    line: 'A sourdough starter, from a form to a running app with three checks, all in the browser.',
    body: windowed('summon-desktop.png', 'Ossuary · Raise a new app'),
  },
  {
    file: 'ritual',
    title: 'Bones snap into the frame',
    line: 'Then three real checks tick: the spec, the core boundary over 181 core files, the engine.',
    body: windowed('summon-ritual.png', 'Ossuary · the ritual'),
  },
  {
    file: 'pantry-reaper',
    title: 'The milk you poured out',
    line: 'Pantry Reaper burns a candle down for every food, timed by the USDA FoodKeeper.',
    body: windowed('pantry-reaper-desktop.png', 'Pantry Reaper'),
  },
  {
    file: 'trace',
    title: 'Every date explains itself',
    line: 'Move chicken to the freezer and the trace shows the USDA rule that moved the date.',
    body: windowed('pantry-trace.png', 'Pantry Reaper · why this date'),
  },
  {
    file: 'library-lich',
    title: 'The library fine',
    line: 'Library Lich drains an hourglass as each loan nears its due date. bone-forge scaffolded it.',
    body: windowed('library-lich-desktop.png', 'Library Lich'),
  },
  {
    file: 'three-apps',
    title: 'One skeleton, three costumes',
    line: 'The same core, engine and store. Only the bone spec and a little domain data differ.',
    body: [phone('pantry-reaper-phone.png', 'Pantry Reaper'), phone('warranty-wraith-phone.png', 'Warranty Wraith'), phone('library-lich-phone.png', 'Library Lich')].join(''),
  },
];

async function render(browser: Browser, html: string, size: { width: number; height: number }, out: string): Promise<void> {
  const file = join(tmp, `${out.replace(/[/\\]/g, '_')}.html`);
  writeFileSync(file, html);
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1 });
  await page.goto(`file://${file}`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const families = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family));
  if (!families.some((f) => f.includes('Space Grotesk'))) throw new Error(`${out}: the display font did not load`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  await page.screenshot({ path: join(root, out) });
  await page.close();
}

async function main(): Promise<void> {
  const site = reuse ? tmp : await build();
  const server = serveDist(site, 0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/ossuary/`;
  const browser = await chromium.launch();
  try {
    if (!reuse) await capture(browser, base);
    if (problems.length > 0) throw new Error(`the build does not work from /ossuary/:\n${problems.join('\n')}`);
    mkdirSync(join(root, 'docs/gallery'), { recursive: true });
    await render(browser, heroHtml(1500, 1000, 'One skeleton.<small>Every app is one <em>bone.json</em>.</small>', 'Recall checks and a ready claim before your warranty dies. Raise an app for anything else that expires in seconds.', 1), { width: 1500, height: 1000 }, 'docs/thumbnail.png');
    await render(browser, heroHtml(1280, 720, 'One skeleton.<small>Every app is one <em>bone.json</em>.</small>', 'Recall checks and a ready claim before the warranty dies.', 0.72), { width: 1280, height: 720 }, 'docs/youtube-thumb.png');
    for (const [i, card] of gallery.entries()) {
      const needs = [...card.body.matchAll(/file:\/\/[^"]+/g)].map((m) => m[0].slice('file://'.length));
      if (!needs.every((f) => existsSync(f))) {
        console.warn(`skipping gallery ${card.file}: a capture is missing`);
        continue;
      }
      await render(browser, galleryHtml(i + 1, card), { width: 1500, height: 1000 }, `docs/gallery/${String(i + 1).padStart(2, '0')}-${card.file}.png`);
    }
    console.log('wrote docs/thumbnail.png, docs/youtube-thumb.png and the gallery');
  } finally {
    await browser.close();
    server.close();
    rmSync(tmp, { recursive: true, force: true });
  }
}

await main();
