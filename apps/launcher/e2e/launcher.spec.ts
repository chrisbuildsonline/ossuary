// Runs against the built dist (bun run build && bun run preview), so the apps run from their sub-paths with their workers.
import { fileURLToPath } from 'node:url';
import { type Page, expect, test } from '@playwright/test';
import { settle } from '../../../packages/ossuary-core/src/testing/a11y';
import { guardNetwork } from '../../../packages/ossuary-core/src/testing/network-guard';

const apps = [
  { name: 'Pantry Reaper', path: '/pantry-reaper/' },
  { name: 'Warranty Wraith', path: '/warranty-wraith/' },
  { name: 'Library Lich', path: '/library-lich/' },
];
const remix = /^https:\/\/github\.com\/[\w.-]+\/ossuary\/blob\/main\/docs\/REMIX\.md$/;

let errors: string[] = [];
let external: () => string[] = () => [];
test.beforeEach(({ page }) => {
  errors = [];
  // The context sees the workers' requests too.
  external = guardNetwork(page.context());
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => {
  expect(errors).toEqual([]);
  expect(external()).toEqual([]);
});

const shots = fileURLToPath(new URL('../../../.backups/shots/', import.meta.url));
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 900;
const cardFor = (page: Page, name: string) => page.getByRole('link', { name, exact: true });

/** Each card's rotation in whole degrees. */
const tilts = (page: Page) =>
  page.locator('a.card').evaluateAll((cards) =>
    cards.map((c) => {
      const t = getComputedStyle(c).transform;
      const m = t === 'none' ? new DOMMatrix() : new DOMMatrix(t);
      return Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI);
    }),
  );

async function open(page: Page): Promise<void> {
  await page.goto('/');
  // Fonts settle the layout, and the entrance of the intro and the cards ends, before anything is measured.
  await expect(page.locator('a.card oss-decay')).toHaveCount(3);
  await settle(page);
}

test('one headline, one line, three large app cards and one primary pill', async ({ page }) => {
  await open(page);
  await expect(page).toHaveTitle('Ossuary');
  const h1 = page.getByRole('heading', { level: 1 });
  await expect(h1).toHaveText('Everything expires. Know when.');
  await expect(page.locator('.lede')).toBeVisible();

  const boxes = [];
  for (const app of apps) {
    const card = cardFor(page, app.name);
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute('href', `.${app.path}`);
    const box = await card.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(isPhone(page) ? 340 : 200);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(isPhone(page) ? 96 : 380);
    if (box) boxes.push(box);
  }
  const [a, b, c] = boxes;
  // The one primary pill is "Raise it", the submit of the name box; the box has its own visible label.
  const pill = page.getByRole('button', { name: 'Raise it' });
  await expect(pill).toHaveAttribute('type', 'submit');
  await expect(pill).toBeInViewport();
  const nameBox = page.getByLabel('Name a thing that expires');
  await expect(nameBox).toBeVisible();
  await expect(nameBox).toHaveAttribute('maxlength', '60');
  await expect(nameBox).toBeInViewport();
  expect(await page.locator('.pill').count()).toBe(1);
  // The remix guide is a quiet link in a new tab, never a second pill.
  const guide = page.getByRole('link', { name: 'How remixing works' });
  await expect(guide).toHaveAttribute('href', remix);
  await expect(guide).toHaveAttribute('target', '_blank');
  await expect(guide).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(guide).not.toHaveClass(/pill/);

  const head = await h1.boundingBox();
  const p = await pill.boundingBox();
  const g = await guide.boundingBox();
  const viewport = page.viewportSize();
  if (isPhone(page)) {
    // Stacked under the headline, and the pill and the quiet link wait at the bottom of the screen.
    expect(a && head && a.y > head.y + head.height).toBe(true);
    expect(a && b && b.y >= a.y + a.height - 8).toBe(true);
    expect(b && c && c.y >= b.y + b.height - 8).toBe(true);
    // All three cards, the pill and the link fit the first screen.
    for (const app of apps) await expect(cardFor(page, app.name)).toBeInViewport({ ratio: 1 });
    await expect(guide).toBeInViewport({ ratio: 1 });
    expect(p && g && g.y >= p.y + p.height - 1).toBe(true);
    expect(g && viewport && g.y + g.height > viewport.height - 72 && g.y + g.height <= viewport.height).toBe(true);
  } else {
    // Side by side, right of the headline, all on the first screen.
    expect(a && b && b.x > a.x + a.width / 2).toBe(true);
    expect(b && c && c.x > b.x + b.width / 2).toBe(true);
    expect(a && head && a.x > head.x + head.width / 2).toBe(true);
    for (const app of apps) await expect(cardFor(page, app.name)).toBeInViewport({ ratio: 1 });
    expect(p && head && p.y > head.y + head.height).toBe(true);
  }
  // Tilted -3, +2 and -2 degrees on desktop, straight on a phone.
  expect(await tilts(page)).toEqual(isPhone(page) ? [0, 0, 0] : [-3, 2, -2]);
  await page.screenshot({ path: `${shots}launcher-${page.viewportSize()?.width}.png` });
});

test('the Warranty Wraith card carries a one-line teaser as plain text, inside its link, with no tab stop of its own', async ({ page }) => {
  await open(page);
  const wraith = cardFor(page, 'Warranty Wraith');
  const teaser = wraith.locator('.teaser');
  await expect(teaser).toHaveText('Checks 264 recalls · writes your claim');
  await expect(teaser).toBeVisible();
  // It is part of the card link and described by it, and no other card has one.
  expect(await teaser.evaluate((e) => e.closest('a.card') !== null && e.getAttribute('aria-hidden') === 'true')).toBe(true);
  expect(await wraith.getAttribute('aria-describedby')).toContain(await teaser.getAttribute('id'));
  await expect(page.locator('.teaser')).toHaveCount(1);
  await expect(teaser.locator('a, button, input, [tabindex]')).toHaveCount(0);
});

test('on a short phone screen the pill never covers a card, at any scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await open(page);
  const pill = page.getByRole('button', { name: 'Raise it' });
  const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (let y = 0; y <= max + 40; y += 40) {
    await page.evaluate((top) => scrollTo(0, top), Math.min(y, max));
    const p = await pill.boundingBox();
    for (const card of await page.locator('a.card').all()) {
      const c = await card.boundingBox();
      const overlap = p && c && p.y < c.y + c.height && c.y < p.y + p.height;
      expect(overlap, `pill over a card at scroll ${y}`).toBeFalsy();
    }
  }
  await expect(pill).toBeInViewport();
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('the cards stand straight and no motif moves on hover', async ({ page }) => {
    await open(page);
    expect(await tilts(page)).toEqual([0, 0, 0]);
    await cardFor(page, apps[0]?.name ?? '').hover();
    const running = await page.evaluate(() =>
      [...document.querySelectorAll('oss-decay')].flatMap((d) => d.shadowRoot?.getAnimations() ?? []).filter((a) => a.playState === 'running').length,
    );
    expect(running).toBe(0);
  });
});

test('with no name, "Raise it" opens the plain summon page in the same tab, which has a way back and registers no worker', async ({ page, context, baseURL }) => {
  await open(page);
  await page.getByRole('button', { name: 'Raise it' }).click();
  // No parameters: an empty name keeps the old link's behaviour.
  await expect(page).toHaveURL(`${baseURL}/summon.html`);
  await expect(page).toHaveTitle(/Raise a new app/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Raise a new app');
  expect(context.pages()).toHaveLength(1);
  // The brand and the "All apps" link both lead back to the launcher.
  await expect(page.locator('header a.brand')).toHaveAttribute('href', 'index.html');
  await expect(page.getByRole('link', { name: 'All apps' })).toHaveAttribute('href', 'index.html');
  // No worker from this page: the launcher and the summon page stay worker-free.
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
  expect(await page.evaluate(() => navigator.serviceWorker.controller === null)).toBe(true);
  await page.locator('header a.brand').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Everything expires. Know when.');
});

test('the effects are decoration: hidden from assistive technology, out of the way of the pointer and gone in light', async ({ page }) => {
  await open(page);
  const layers = await page.evaluate(() =>
    [...document.querySelectorAll('.fx-layer, canvas')].map((e) => ({
      hidden: e.getAttribute('aria-hidden'),
      pointer: getComputedStyle(e).pointerEvents,
      tabbable: e.hasAttribute('tabindex'),
    })),
  );
  expect(layers.length).toBeGreaterThanOrEqual(5);
  for (const layer of layers) expect(layer).toEqual({ hidden: 'true', pointer: 'none', tabbable: false });
  // The label of the pill reads the same with the sweep behind it.
  await expect(page.locator('.pill')).toHaveText('Raise it');
  await expect(page.locator('canvas.fx-dust')).toHaveCount(1);
  await page.getByRole('button', { name: 'Light theme' }).click();
  await expect(page.locator('canvas.fx-dust')).toHaveCount(0);
  await page.getByRole('button', { name: 'Light theme' }).click();
  await expect(page.locator('canvas.fx-dust')).toHaveCount(1);
});

test('a card shows its light under a mouse and keeps its words and its link', async ({ page }) => {
  test.skip(isPhone(page), 'a fine pointer only');
  await open(page);
  const card = cardFor(page, apps[0]?.name ?? '');
  await card.hover();
  const before = await card.evaluate((c) => getComputedStyle(c).getPropertyValue('--spot-x'));
  expect(before).not.toBe('');
  expect(parseFloat(before)).toBeGreaterThanOrEqual(0);
  await expect(card).toHaveAttribute('href', './pantry-reaper/');
  await expect(card).toContainText(apps[0]?.name ?? '');
});

test('no sideways scroll, 44px targets and a visible focus ring in reading order', async ({ page }) => {
  await open(page);
  const m = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: [...document.querySelectorAll('a[href], button, input:not([type="hidden"])')]
      .map((e) => ({ e, r: e.getBoundingClientRect() }))
      .filter(({ r }) => r.width < 44 || r.height < 44)
      .map(({ e, r }) => `${e.textContent?.trim()} ${r.width}x${r.height}`),
  }));
  expect(m.scroll).toBeLessThanOrEqual(0);
  expect(m.small).toEqual([]);

  const stops = [];
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    stops.push(
      await page.evaluate(() => {
        // The theme toggle's button lives in its shadow root, so follow focus all the way in.
        let a = document.activeElement as HTMLElement;
        while (a.shadowRoot?.activeElement) a = a.shadowRoot.activeElement as HTMLElement;
        const s = getComputedStyle(a);
        // A link is known by its address, the name box by its id and "Raise it" by its text.
        return { href: a.getAttribute('href') ?? a.getAttribute('aria-label') ?? (a.id || a.textContent?.trim()), ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 };
      }),
    );
  }
  expect(stops.map((s) => s.href)).toEqual([
    'Light theme',
    expect.stringMatching(/^https:\/\/github\.com\//),
    'raise-name',
    'Raise it',
    expect.stringMatching(remix),
    './pantry-reaper/',
    './warranty-wraith/',
    './library-lich/',
  ]);
  expect(stops.every((s) => s.ring)).toBe(true);
});

for (const app of apps) {
  test(`${app.name}: its card opens it, and its worker serves only its folder, offline too`, async ({ page, context, baseURL }) => {
    await open(page);
    await cardFor(page, app.name).click();
    await expect(page).toHaveURL(`${baseURL}${app.path}`);
    await expect(page).toHaveTitle(app.name);
    await expect(page.locator('oss-shell')).toBeVisible();

    expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)).toBe(`${baseURL}${app.path}`);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await context.setOffline(true);
    await page.reload();
    await expect(page).toHaveTitle(app.name);
    await expect(page.locator('oss-shell')).toBeVisible();
    await context.setOffline(false);

    // Back on the launcher: the app's worker is registered for its folder only and controls nothing here.
    await page.goto('/');
    expect(await page.evaluate(() => navigator.serviceWorker.controller === null)).toBe(true);
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map((r) => r.scope))).toEqual([`${baseURL}${app.path}`]);
    for (const other of apps.filter((a) => a !== app)) {
      expect(await page.evaluate(async (path) => (await navigator.serviceWorker.getRegistration(path)) === undefined, other.path)).toBe(true);
    }
  });
}
