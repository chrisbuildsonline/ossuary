// "Raise a new app" end to end (summon-an-app, tasks 9.1 and 9.2). Runs against the built dist, like the other launcher
// specs, in launcher-desktop (shot at 1440x900) and launcher-phone (390x844). The app raised in the frame is the real
// bone-forge template in a same-origin iframe, so page.frameLocator reaches into it. Screenshots go to docs/screenshots.
import { fileURLToPath } from 'node:url';
import { type FrameLocator, type Page, expect, test } from '@playwright/test';
import { checkAxe, runningMotion, settle } from '../../../packages/ossuary-core/src/testing/a11y';
import { guardNetwork } from '../../../packages/ossuary-core/src/testing/network-guard';

const shots = fileURLToPath(new URL('../../../docs/screenshots/', import.meta.url));
const sizes = [
  { project: 'launcher-desktop', viewport: { width: 1440, height: 900 } },
  { project: 'launcher-phone', viewport: { width: 390, height: 844 } },
] as const;
const slow = { timeout: 15_000 };
const checkTitles = { valid: 'The spec is valid', boundary: 'The core boundary holds', engine: 'The engine counted a first item' } as const;

let external: () => string[] = () => [];
let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  // The context sees the workers' requests too.
  external = guardNetwork(page.context());
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => {
  expect(external()).toEqual([]);
});

/** The launcher, then "Raise it" with the name box left empty: the plain summon page, in the same tab. */
async function openSummon(page: Page, baseURL: string | undefined): Promise<void> {
  await page.goto('/');
  await expect(page.locator('a.card oss-decay')).toHaveCount(3);
  await page.getByRole('button', { name: 'Raise it' }).click();
  await expect(page).toHaveURL(`${baseURL}/summon.html`);
  await expect(page.getByRole('heading', { level: 1, name: 'Raise a new app' })).toBeVisible();
  await settle(page);
}

/** Presses "Raise it" and waits for the three checks to tick, one row each, in words. */
async function raise(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Raise it' }).click();
  for (const [key, title] of Object.entries(checkTitles)) {
    await expect(page.locator(`.check[data-check="${key}"][data-state="ok"]`)).toContainText(title, slow);
  }
  await expect(page.locator('.check[data-state="failed"]')).toHaveCount(0);
}

const frameOf = (page: Page, name: string): FrameLocator => page.frameLocator(`iframe[title="${name}, running on this device"]`);

/** Where the raised app is: the frame on the summon page, or a page of its own. */
type Scope = Pick<Page, 'getByRole' | 'locator'>;

/** Adds one item in the raised app, through its own sheet. The title field is always called "Name"; the add pill always reads "Add one". */
async function addItem(app: Scope, _appName: string, title: string): Promise<void> {
  await app.getByRole('button', { name: 'Add one' }).filter({ visible: true }).first().click();
  const sheet = app.locator('oss-sheet dialog');
  await expect(sheet).toBeVisible();
  await sheet.getByLabel('Name', { exact: true }).fill(title);
  await sheet.getByRole('button', { name: 'Save item' }).click();
  await expect(sheet).toBeHidden();
  await expect(app.locator('oss-toast .toast')).toContainText(`Added ${title}`);
}

const noSideScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Presses Tab until the focused control (through shadow roots) is named `name`; fails after 60 presses. */
async function tabTo(page: Page, name: string): Promise<void> {
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    const at = await page.evaluate(() => {
      let a: Element | null = document.activeElement;
      while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
      return (a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim().replace(/\s+/g, ' ');
    });
    if (at === name) return;
  }
  throw new Error(`Tab never reached "${name}"`);
}

for (const size of sizes) {
  test.describe(`summon at ${size.viewport.width}x${size.viewport.height}`, () => {
    test.use({ viewport: size.viewport });
    test.beforeEach(({}, info) => {
      test.skip(info.project.name !== size.project, `runs in ${size.project}`);
    });
    const phone = size.viewport.width < 900;
    const width = size.viewport.width;

    test('the form is one column on a phone and side by side on a desktop, with no sideways scroll', async ({ page, baseURL }) => {
      await openSummon(page, baseURL);
      const box = async (selector: string) => (await page.locator(selector).boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
      const form = await box('#panel-form');
      const ritual = await box('#panel-ritual');
      const json = await box('#panel-json');
      if (phone) {
        // One column, in the order form, ritual and frame, then JSON.
        expect(ritual.y).toBeGreaterThanOrEqual(form.y + form.height - 1);
        expect(json.y).toBeGreaterThanOrEqual(ritual.y + ritual.height - 1);
        expect(Math.abs(form.x - json.x)).toBeLessThanOrEqual(1);
      } else {
        expect(ritual.x).toBeGreaterThan(form.x + form.width / 2);
        expect(json.x).toBeGreaterThan(ritual.x + ritual.width / 2);
      }
      expect(await noSideScroll(page)).toBeLessThanOrEqual(0);
      await expect(page.locator('button.pill, a.pill')).toHaveCount(1);
      await expect(page.getByRole('button', { name: 'Raise it' })).toBeEnabled();
      await expect(page.locator('#spec-status')).toContainText('Valid bone spec');
      await page.screenshot({ path: `${shots}summon-form-${width}.png`, fullPage: true });
    });

    test('Passport: valid spec, three checks tick, an item added in the frame survives a reload, and its own tab works offline', async ({
      page,
      context,
      baseURL,
    }) => {
      await openSummon(page, baseURL);
      const passport = page.getByRole('button', { name: 'Passport', exact: true });
      await passport.click();
      await expect(passport).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('#spec-status')).toContainText('Valid bone spec');
      await expect(page.getByRole('region', { name: 'Bone spec JSON' })).toContainText('"id": "passport"');
      // The words fit the time left: a 10-year passport is "Ending soon" 90 days out and in its "Last days" in the last week.
      await expect(page.getByRole('region', { name: 'Bone spec JSON' })).toContainText('"enterAtDays": 90');
      await expect(page.getByRole('region', { name: 'Bone spec JSON' })).toContainText('"enterAtDays": 7');

      await raise(page);
      const app = frameOf(page, 'Passport');
      await expect(page.locator('.frame')).toHaveAttribute('data-state', 'running', slow);
      await expect(page.getByRole('heading', { level: 2, name: 'Passport' })).toBeFocused();
      // The mention line under the boundary check: nothing in the core uses "passport", so it is ticked.
      await expect(page.locator('.check[data-check="boundary"] .check-sub[data-mention="clear"]')).toHaveText('0 core files mention passport');
      // The first visit of a raised app shows three samples (fine, ending soon, dead) and the note with "Clear samples".
      await expect(app.locator('oss-note.bone-sample')).toBeVisible(slow);
      for (const name of ['My passport', 'Spare passport', 'Old passport']) await expect(app.locator('oss-item', { hasText: name })).toBeVisible(slow);
      await expect(page.getByRole('link', { name: 'Open in its own tab' })).toBeVisible();
      await expect(page.getByText('bun run bone-forge')).toBeVisible();
      // The framed app registers its worker, scoped to summoned.html only, so nothing controls the summon page itself.
      const scopes = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map((r) => r.scope));
      expect(scopes.every((s) => s.endsWith('/summoned.html'))).toBe(true);
      expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull();

      await addItem(app, 'Passport', 'Alex passport');
      const listed = (where: Scope) => where.locator('oss-item', { hasText: 'Alex passport' });
      await expect(listed(app)).toBeVisible();
      expect(await noSideScroll(page)).toBeLessThanOrEqual(0);
      await settle(page);
      await page.screenshot({ path: `${shots}summon-running-${width}.png`, fullPage: true });

      // Reloading the summon page starts from the form again, and the same name finds its items where they were left.
      await page.reload();
      await expect(page.getByRole('button', { name: 'Raise it' })).toBeEnabled();
      await raise(page);
      await expect(listed(frameOf(page, 'Passport'))).toBeVisible(slow);
      await expect(page.locator('.check[data-note="replaced"]')).toContainText('Replaced the app saved under this name');

      // Its own tab shows the same app and the same items, reloads, and keeps working offline.
      const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', { name: 'Open in its own tab' }).click()]);
      await expect(tab).toHaveURL(`${baseURL}/summoned.html?app=passport`);
      await expect(listed(tab)).toBeVisible(slow);
      await tab.reload();
      await expect(listed(tab)).toBeVisible(slow);
      await tab.waitForFunction(async () => {
        await navigator.serviceWorker.ready;
        return navigator.serviceWorker.controller !== null;
      });
      expect(await tab.evaluate(async () => (await navigator.serviceWorker.ready).scope)).toBe(`${baseURL}/summoned.html`);

      // Nothing went wrong while online. The offline run below is judged on its result, not on the browser's console.
      expect(errors).toEqual([]);
      await context.setOffline(true);
      await tab.reload();
      await expect(listed(tab)).toBeVisible(slow);
      await expect(tab).toHaveTitle('Passport');
      // Adding still works with no network, in the page itself (no frame around it).
      await addItem(tab, 'Passport', 'Sam passport');
      await expect(tab.locator('oss-item', { hasText: 'Sam passport' })).toBeVisible();
      await context.setOffline(false);
    });

    test('your own name: the chip lets go, the first label follows, added lifespans have real names, and the frame comes into view', async ({
      page,
      baseURL,
    }) => {
      await openSummon(page, baseURL);
      await page.getByLabel('What expires?').fill('Domain name');
      for (const chip of await page.locator('button.chip').all()) await expect(chip).toHaveAttribute('aria-pressed', 'false');
      const labels = page.locator('.lifespan input[name="label"]');
      await expect(labels.first()).toHaveValue('Domain name');
      await page.getByRole('button', { name: 'Add a lifespan' }).click();
      await expect(labels.nth(1)).toHaveValue('Renewal');
      const json = page.getByRole('region', { name: 'Bone spec JSON' });
      await expect(json).toContainText('"label": "Start of Renewal"');
      await expect(json).toContainText('"label": "Active"');
      await expect(json).not.toContainText('started on');

      // Start from the top, so a desktop sees the frame scrolled into view when the bones fly.
      await page.evaluate(() => window.scrollTo(0, 0));
      await raise(page);
      await expect(page.locator('.frame')).toBeInViewport({ ratio: 0.6 });
      // "Domain" and "name" are words the skeleton uses itself, so only the added "Renewal" is looked for: no "76 core files".
      const mention = page.locator('.check[data-check="boundary"] .check-sub');
      await expect(mention).toHaveText('0 core files mention renewal');
      await expect(mention).toHaveAttribute('data-mention', 'clear');
      await expect(page.locator('.frame')).toHaveAttribute('data-state', 'running', slow);
      expect(errors).toEqual([]);
    });

    test('a typed name starts from 1 year, labels the title field "Name" and counts no mention in the motif art', async ({ page, baseURL }) => {
      await openSummon(page, baseURL);
      await page.getByLabel('What expires?').fill('Smoke alarm battery');
      await expect(page.locator('.lifespan input[name="amount"]').first()).toHaveValue('1');
      await expect(page.locator('.lifespan select').first()).toHaveValue('year');
      const json = page.getByRole('region', { name: 'Bone spec JSON' });
      await expect(json).toContainText('"label": "Name"');
      await raise(page);
      // "smoke" and "battery" are in no core file outside the motif art, so the row is ticked, with the count in words.
      const row = page.locator('.check[data-check="boundary"]');
      await expect(row.locator('.check-sub')).toHaveText('0 core files mention smoke, battery');
      await expect(row).toHaveAttribute('data-state', 'ok');
      await expect(page.locator('.frame')).toHaveAttribute('data-state', 'running', slow);
      const app = frameOf(page, 'Smoke alarm battery');
      await app.getByRole('button', { name: 'Add one' }).filter({ visible: true }).first().click();
      await expect(app.locator('oss-sheet dialog').getByLabel('Name', { exact: true })).toBeVisible();
      for (const name of ['My smoke alarm battery', 'Spare smoke alarm battery', 'Old smoke alarm battery']) {
        await expect(app.locator('oss-item', { hasText: name })).toHaveCount(1);
      }
    });

    test('a preset with places shows the place on the samples, in the add sheet and on the new card; a typed name has none (requirement 44)', async ({ page, baseURL }) => {
      await openSummon(page, baseURL);
      const json = page.getByRole('region', { name: 'Bone spec JSON' });
      const places = page.getByLabel('Where is it kept');
      await expect(places).toHaveValue('Drawer, Safe, Travel bag');
      await expect(json).toContainText('"key": "place"');
      await expect(json).toContainText('"summaryFields"');
      // The copy is the same for every name and sits in the spec.
      await expect(json).toContainText('"addLabel": "Add one"');
      await expect(json).toContainText('"emptyTitle": "Nothing here yet"');
      await raise(page);
      await expect(page.locator('.frame')).toHaveAttribute('data-state', 'running', slow);
      const app = frameOf(page, 'Passport');
      // The three samples take the places in order, on the card's short line.
      await expect(app.locator('oss-item', { hasText: 'My passport' })).toContainText('Drawer', slow);
      await expect(app.locator('oss-item', { hasText: 'Spare passport' })).toContainText('Safe', slow);
      await expect(app.locator('oss-item', { hasText: 'Old passport' })).toContainText('Travel bag', slow);
      // The add sheet asks "Where", and the choice shows on the new card.
      await app.getByRole('button', { name: 'Add one' }).filter({ visible: true }).first().click();
      const sheet = app.locator('oss-sheet dialog');
      await expect(sheet).toBeVisible();
      await sheet.getByRole('radio', { name: 'Travel bag' }).click();
      await sheet.getByLabel('Name', { exact: true }).fill('Sam passport');
      await sheet.getByRole('button', { name: 'Save item' }).click();
      await expect(sheet).toBeHidden();
      await expect(app.locator('oss-item', { hasText: 'Sam passport' })).toContainText('Travel bag');

      // Your own name does not inherit the preset's places.
      await page.reload();
      await page.getByLabel('What expires?').fill('Smoke alarm battery');
      await expect(page.getByLabel('Where is it kept')).toHaveValue('');
      await expect(page.getByRole('region', { name: 'Bone spec JSON' })).not.toContainText('"key": "place"');
    });

    test('different typed names look different, and a pick of the visitor wins (requirement 31)', async ({ page, baseURL }) => {
      await openSummon(page, baseURL);
      const json = page.getByRole('region', { name: 'Bone spec JSON' });
      const looks = new Set<string>();
      for (const name of ['Fire extinguisher', 'Smoke alarm battery', 'Driving licence', 'Contact lenses', 'Fishing permit']) {
        await page.getByLabel('What expires?').fill(name);
        const motif = await page.locator('input[name="motif"]:checked').inputValue();
        const palette = await page.locator('input[name="palette"]:checked').inputValue();
        looks.add(`${motif}/${palette}`);
        // The JSON shows the derived motif.
        await expect(json).toContainText(`"motif": "${motif}"`);
      }
      expect(looks.size).toBeGreaterThan(1);
      // The same name always gives the same look.
      await page.getByLabel('What expires?').fill('Fire extinguisher');
      const first = `${await page.locator('input[name="motif"]:checked').inputValue()}/${await page.locator('input[name="palette"]:checked').inputValue()}`;
      await page.getByLabel('What expires?').fill('Smoke alarm battery');
      await page.getByLabel('What expires?').fill('Fire extinguisher');
      expect(`${await page.locator('input[name="motif"]:checked').inputValue()}/${await page.locator('input[name="palette"]:checked').inputValue()}`).toBe(first);
      // A motif the visitor picks stays, whatever is typed next.
      const pick = first.startsWith('ghost') ? 'hourglass' : 'ghost';
      const choice = page.getByLabel(pick === 'ghost' ? 'Ghost' : 'Hourglass', { exact: true });
      // On a phone the sticky "Raise it" bar sits over the bottom of the screen: bring the choice to the middle first.
      await choice.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await choice.check({ force: true });
      await page.getByLabel('What expires?').fill('Driving licence');
      await expect(page.locator('input[name="motif"]:checked')).toHaveValue(pick);
      await expect(json).toContainText(`"motif": "${pick}"`);
    });

    test('the flying bones are clipped to the frame, so none is drawn over "Download bone.json" or the checks', async ({ page, baseURL }) => {
      test.skip(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), 'reduced motion draws no bones');
      await openSummon(page, baseURL);
      await page.getByRole('button', { name: 'Raise it' }).click();
      // While the bones fly, the layer shows only the frame's box.
      await expect(page.locator('.bones .bone').first()).toBeAttached();
      const seen = await page.evaluate(() => {
        const layer = document.querySelector('.bones') as HTMLElement;
        const box = layer.getBoundingClientRect();
        // The computed inset() is written in its shortest form, like margin: 1 to 4 lengths.
        const m = /inset\(([^)]*)\)/.exec(getComputedStyle(layer).clipPath);
        const frame = (document.querySelector('.frame') as HTMLElement).getBoundingClientRect();
        const download = (document.querySelector('button.download') as HTMLElement).getBoundingClientRect();
        if (!m) return undefined;
        const v = (m[1] ?? '').split(/\s+/).map((x) => Number.parseFloat(x));
        const [top = 0, right = top, bottom = top, left = right] = v;
        const clip = { left: box.left + left, top: box.top + top, right: box.right - right, bottom: box.bottom - bottom };
        return {
          clip,
          frame: { left: frame.left, top: frame.top, right: frame.right, bottom: frame.bottom },
          overlapsDownload: clip.left < download.right && clip.right > download.left && clip.top < download.bottom && clip.bottom > download.top,
        };
      });
      expect(seen).toBeDefined();
      for (const side of ['left', 'top', 'right', 'bottom'] as const) expect(Math.abs((seen?.clip[side] ?? 0) - (seen?.frame[side] ?? 1e9))).toBeLessThanOrEqual(1.5);
      expect(seen?.overlapsDownload).toBe(false);
      await expect(page.locator('.frame')).toHaveAttribute('data-state', 'running', slow);
      await expect(page.locator('.bones .bone')).toHaveCount(0);
    });

    test(phone ? 'the "Raise it" bar is sticky on a phone' : 'the "Raise it" bar covers no motif or palette choice at 1440x900', async ({ page, baseURL }) => {
      await openSummon(page, baseURL);
      const position = await page.locator('.raise').evaluate((el) => getComputedStyle(el).position);
      if (phone) {
        expect(position).toBe('sticky');
        return;
      }
      expect(position).not.toBe('sticky');
      const choices = page.locator('.choices .choice');
      expect(await choices.count()).toBe(7);
      for (const choice of await choices.all()) {
        await choice.scrollIntoViewIfNeeded();
        const hit = await choice.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return { onChoice: el.contains(at), inRaise: at?.closest('.raise') !== null };
        });
        expect(hit, (await choice.textContent())?.trim()).toEqual({ onChoice: true, inRaise: false });
      }
    });

    test('a name typed on the launcher: Raise it lands on the running app, with no second press', async ({ page, baseURL }) => {
      await page.goto('/');
      await expect(page.locator('a.card oss-decay')).toHaveCount(3);
      await settle(page);
      await page.getByLabel('Name a thing that expires').fill('Bike lock');
      await page.getByRole('button', { name: 'Raise it' }).click();

      // The summon page has the name as if it was typed, and starts the ritual by itself.
      await expect(page.getByRole('heading', { level: 1, name: 'Raise a new app' })).toBeVisible();
      await expect(page.getByLabel('What expires?')).toHaveValue('Bike lock');
      for (const [key, title] of Object.entries(checkTitles)) {
        await expect(page.locator(`.check[data-check="${key}"][data-state="ok"]`)).toContainText(title, slow);
      }
      await expect(page.locator('.check[data-state="failed"]')).toHaveCount(0);
      await expect(page.locator('.frame')).toHaveAttribute('data-state', 'running', slow);
      await expect(page.locator('.frame')).toBeInViewport({ ratio: 0.6 });
      await expect(page.getByRole('heading', { level: 2, name: 'Bike lock' })).toBeFocused();

      // The custom-name rules of typing applied: no chip pressed, a 1 year length, its own id.
      for (const chip of await page.locator('button.chip').all()) await expect(chip).toHaveAttribute('aria-pressed', 'false');
      await expect(page.locator('.lifespan input[name="amount"]').first()).toHaveValue('1');
      await expect(page.locator('.lifespan select').first()).toHaveValue('year');
      await expect(page.getByRole('region', { name: 'Bone spec JSON' })).toContainText('"id": "bike-lock"');
      // The query is gone from the address bar: it was read once.
      await expect(page).toHaveURL(`${baseURL}/summon.html`);

      // The real app is running in the frame, with its three samples, and takes an item.
      const app = frameOf(page, 'Bike lock');
      await expect(app.getByRole('heading', { level: 1 })).toBeVisible(slow);
      for (const name of ['My bike lock', 'Spare bike lock', 'Old bike lock']) await expect(app.locator('oss-item', { hasText: name })).toBeVisible(slow);
      await addItem(app, 'Bike lock', 'Alex bike lock');
      await expect(app.locator('oss-item', { hasText: 'Alex bike lock' })).toBeVisible();
      expect(await noSideScroll(page)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `${shots}launcher-raise-${width}.png`, fullPage: true });

      // A reload shows the plain form again and raises nothing.
      await page.reload();
      await expect(page.getByLabel('What expires?')).toHaveValue('Passport');
      await expect(page.locator('.frame')).toHaveAttribute('data-state', 'idle');
      await expect(page.locator('.check')).toHaveCount(0);
      expect(errors).toEqual([]);
    });

    test('a name typed on the launcher opens the summon page at its top, with the header whole, and it stays there', async ({ page }) => {
      test.skip(phone, 'on a phone the frame is below the form, so it is scrolled into view');
      await page.goto('/');
      await expect(page.locator('a.card oss-decay')).toHaveCount(3);
      await settle(page);
      await page.getByLabel('Name a thing that expires').fill('Bike lock');
      await page.getByRole('button', { name: 'Raise it' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Raise a new app' })).toBeVisible();
      // The frame is already in view at 1440x900, so the ritual scrolls nothing: not when the bones start, not at the end.
      await expect(page.locator('.frame')).toHaveAttribute('data-state', 'flying', slow);
      expect(await page.evaluate(() => scrollY)).toBe(0);
      await expect(page.locator('header.top')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.frame')).toHaveAttribute('data-state', 'running', slow);
      expect(await page.evaluate(() => scrollY)).toBe(0);
    });

    test('the raise is a finale: key chips fly, the frame fills the screen with the checks over it, and a click or Escape ends the hold', async ({ page, baseURL }) => {
      test.skip(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), 'reduced motion has no finale');
      await openSummon(page, baseURL);
      const frame = page.locator('.frame');
      /** The frame is the size of the window (the fixed overlay), or back in its panel. */
      // The grown app fills the screen down to the checks row, which sits below it, so the row never covers its tab bar.
      const fillsScreen = () =>
        frame.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const d = document.documentElement;
          const checks = document.querySelector('.checks')?.getBoundingClientRect();
          return Math.abs(r.width - d.clientWidth) <= 1 && Math.abs(r.top) <= 1 && !!checks && r.bottom <= checks.top + 1 && r.height > d.clientHeight / 2;
        });
      const readsInViewport = async () => {
        for (const key of ['valid', 'boundary', 'engine']) await expect(page.locator(`.check[data-check="${key}"]`)).toBeInViewport();
      };

      await page.getByRole('button', { name: 'Raise it' }).click();
      // One labelled chip for each key that builds the frame, hidden from assistive technology, in the layer of the bones.
      await expect(page.locator('.bones .key-chip').first()).toBeAttached();
      const chips = await page.locator('.bones .key-chip').evaluateAll((els) => els.map((e) => ({ text: e.textContent, hidden: e.getAttribute('aria-hidden') })));
      expect(chips.map((c) => c.text)).toEqual(['"name"', '"copy"', '"lifespans"', '"stages"', '"theme"']);
      expect(chips.every((c) => c.hidden === 'true')).toBe(true);

      // The frame grows to fill the screen, and the three checks stay in view over it, with their words.
      await expect(frame).toHaveAttribute('data-finale', 'grown', slow);
      await expect.poll(fillsScreen).toBe(true);
      await readsInViewport();
      await expect(page.locator('.check[data-check="valid"]')).toContainText('The spec is valid');
      await expect(page.locator('.check[data-check="engine"][data-state="ok"]')).toContainText('days left', slow);
      await readsInViewport();

      // A click on the grown frame ends the hold at once: it settles back into its panel and the app starts.
      await frame.click({ position: { x: 24, y: 24 } });
      await expect(frame).not.toHaveAttribute('data-finale', 'grown', slow);
      await expect.poll(fillsScreen).toBe(false);
      await expect(frame).toHaveAttribute('data-state', 'running', slow);
      await expect(page.locator('.frame-hold')).toHaveCount(0);

      // Escape does the same.
      await page.reload();
      await page.getByRole('button', { name: 'Raise it' }).click();
      await expect(frame).toHaveAttribute('data-finale', 'grown', slow);
      await page.keyboard.press('Escape');
      await expect(frame).not.toHaveAttribute('data-finale', 'grown', slow);
      await expect(frame).toHaveAttribute('data-state', 'running', slow);
      expect(errors).toEqual([]);
    });

    test('the grown frame shows the real app with its samples, never the skeleton, and no blank frame follows the settle (requirement 40)', async ({ page, baseURL }) => {
      test.skip(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), 'reduced motion has no finale');
      await openSummon(page, baseURL);
      const frame = page.locator('.frame');
      // From the click to the running app, on every animation frame: once the iframe is shown it never goes transparent again, and its
      // address never changes (the app is loaded once, before the grow, and not again after the settle).
      await page.evaluate(() => {
        const w = window as Window & { blank?: boolean; srcs?: string[] };
        w.blank = false;
        w.srcs = [];
        let shown = false;
        const tick = (): void => {
          const f = document.querySelector<HTMLIFrameElement>('.frame iframe');
          if (f) {
            const src = f.getAttribute('src') ?? '';
            if (!w.srcs?.includes(src)) w.srcs?.push(src);
            if (getComputedStyle(f).opacity === '1') shown = true;
            else if (shown) w.blank = true;
          }
          if (document.querySelector('.frame[data-state="running"]') === null) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page.getByRole('button', { name: 'Raise it' }).click();
      await expect(frame).toHaveAttribute('data-finale', 'grown', slow);
      const iframe = frame.locator('iframe');
      // When the frame grows, the app is in it: shown, with every sample card's motif drawn, out of reach (inert) for now.
      await expect(iframe).toHaveAttribute('src', 'summoned.html?app=passport');
      await expect(iframe).toHaveCSS('opacity', '1');
      await expect(iframe).toHaveAttribute('inert', '');
      const drawn = await page.evaluate(() => {
        const deep = (root: ParentNode, selector: string): Element[] => [
          ...root.querySelectorAll(selector),
          ...[...root.querySelectorAll('*')].flatMap((e) => (e.shadowRoot ? deep(e.shadowRoot, selector) : [])),
        ];
        const doc = document.querySelector<HTMLIFrameElement>('.frame iframe')?.contentDocument;
        const items = doc ? deep(doc, 'oss-item') : [];
        return { items: items.length, drawn: items.filter((i) => deep(i.shadowRoot ?? i, 'oss-decay').every((d) => d.shadowRoot && d.shadowRoot.querySelector('svg'))).length };
      });
      expect(drawn).toEqual({ items: 3, drawn: 3 });
      await expect(frame).toHaveAttribute('data-state', 'running', slow);
      // Once settled, the iframe fills the frame, so the skeleton behind it is not seen (measured after the settle: mid-grow
      // the two boxes scale at slightly different moments).
      const [f, i] = await Promise.all([frame.boundingBox(), iframe.boundingBox()]);
      expect(Math.abs((f?.width ?? 0) - (i?.width ?? 1))).toBeLessThanOrEqual(1);
      expect(Math.abs((f?.height ?? 0) - (i?.height ?? 1))).toBeLessThanOrEqual(1);
      await expect(iframe).not.toHaveAttribute('inert');
      const watched = await page.evaluate(() => {
        const w = window as Window & { blank?: boolean; srcs?: string[] };
        return { blank: w.blank, srcs: w.srcs };
      });
      expect(watched).toEqual({ blank: false, srcs: ['summoned.html?app=passport'] });
      expect(errors).toEqual([]);
    });

    test('"Open full screen" goes straight to the running app in this tab, beside "Open in its own tab" (requirement 42)', async ({ page, baseURL }) => {
      await openSummon(page, baseURL);
      await expect(page.getByRole('link', { name: 'Open full screen' })).toBeHidden();
      await raise(page);
      await expect(page.locator('.frame')).toHaveAttribute('data-state', 'running', slow);
      const link = page.getByRole('link', { name: 'Open full screen' });
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('href', 'summoned.html?app=passport');
      await expect(link).not.toHaveAttribute('target', /.+/);
      await expect(page.getByRole('link', { name: 'Open in its own tab' })).toBeVisible();
      expect((await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      // The form and the JSON are still on the page, and the page still has one primary pill.
      await expect(page.locator('#panel-form')).toBeVisible();
      await expect(page.getByRole('region', { name: 'Bone spec JSON' })).toBeVisible();
      await expect(page.locator('button.pill, a.pill')).toHaveCount(1);
      await link.click();
      await expect(page).toHaveURL(`${baseURL}/summoned.html?app=passport`);
      await expect(page.locator('oss-item', { hasText: 'My passport' })).toBeVisible(slow);
      expect(errors).toEqual([]);
    });

    test('each check row reads its whole sentence with its final number as plain text, and no ticker', async ({ page, baseURL }) => {
      await openSummon(page, baseURL);
      await raise(page);
      const boundary = page.locator('.check[data-check="boundary"]');
      const engine = page.locator('.check[data-check="engine"]');
      const said = (await boundary.innerText()).replace(/\s+/g, ' ');
      const count = /The core boundary holds \((\d+) files checked\)/.exec(said);
      expect(count, said).not.toBeNull();
      expect(said).not.toContain('( files');
      // The number is in the words once: no moving digits and no hidden copy beside them.
      await expect(page.locator('.check oss-ticker')).toHaveCount(0);
      await expect(page.locator('.check .sr-only')).toHaveCount(0);
      const days = (await engine.innerText()).replace(/\s+/g, ' ');
      expect(days).toMatch(/The engine counted a first item: Passport: \d+ days left/);
      expect(days).not.toContain(': days left');
    });

    test('a check row is "Checking..." or its final number, never a partial count (requirement 41)', async ({ page, baseURL }) => {
      test.skip(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), 'reduced motion ticks at once');
      await openSummon(page, baseURL);
      // Sample every row's text on each animation frame from the click until the app runs.
      await page.evaluate(() => {
        const w = window as Window & { rows?: string[][] };
        w.rows = [];
        const tick = (): void => {
          const rows = [...document.querySelectorAll<HTMLElement>('.check[data-check]')].map((r) => r.innerText.replace(/\s+/g, ' ').trim());
          if (rows.length === 3) w.rows?.push(rows);
          if (document.querySelector('.frame[data-state="running"]') === null) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page.getByRole('button', { name: 'Raise it' }).click();
      await expect(page.locator('.frame')).toHaveAttribute('data-state', 'running', slow);
      const rows = await page.evaluate(() => (window as Window & { rows?: string[][] }).rows ?? []);
      expect(rows.length).toBeGreaterThan(10);
      const last = rows.at(-1) ?? [];
      const boundary = last[1] ?? '';
      const engine = last[2] ?? '';
      const files = /\((\d+) files checked\)/.exec(boundary)?.[1];
      const days = /Passport: (\d+) days left/.exec(engine)?.[1];
      expect(files, boundary).toBeDefined();
      expect(days, engine).toBeDefined();
      for (const sample of rows) {
        // A row that is not final says "Checking..." and has no digit of its count; a final row has the one final number.
        expect(sample[0]).toMatch(/^The spec is valid( Checking\.\.\.)?$/);
        expect(sample[1]).toMatch(new RegExp(`^The core boundary holds( Checking\\.\\.\\.|.*\\(${files} files checked\\))`));
        expect(sample[2]).toMatch(new RegExp(`^The engine counted a first item( Checking\\.\\.\\.|: Passport: ${days} days left$)`));
      }
    });

    test('the summoned page of an unknown app shows its error note and a way back', async ({ page, baseURL }) => {
      await page.goto('/summoned.html?app=nothing-here');
      await expect(page.getByText('This app could not be found on this device')).toBeVisible();
      const back = page.getByRole('link', { name: 'Raise an app' });
      await expect(back).toHaveAttribute('href', 'summon.html');
      await back.click();
      await expect(page).toHaveURL(`${baseURL}/summon.html`);
      expect(errors).toEqual([]);
    });

    test.describe('reduced motion', () => {
      test.use({ reducedMotion: 'reduce' });

      test('the finished frame and the three checks appear at once, nothing moves, and the app runs', async ({ page, baseURL }) => {
        await openSummon(page, baseURL);
        expect(await runningMotion(page)).toEqual([]);
        await page.getByRole('button', { name: 'Raise it' }).click();
        // No bones are flown, and no light runs round the frame.
        await expect(page.locator('.bones .bone')).toHaveCount(0);
        await expect(page.locator('.fx-layer')).toHaveCount(0);
        await expect(page.locator('canvas')).toHaveCount(0);
        for (const key of ['valid', 'boundary', 'engine']) await expect(page.locator(`.check[data-check="${key}"][data-state="ok"]`)).toBeVisible();
        await expect(page.locator('.frame')).toHaveAttribute('data-state', 'running', slow);
        const app = frameOf(page, 'Passport');
        await addItem(app, 'Passport', 'Alex passport');
        await expect(app.locator('oss-item', { hasText: 'Alex passport' })).toBeVisible();
        expect(await runningMotion(page)).toEqual([]);
        expect(errors).toEqual([]);
      });

      test('the frame is never grown and no key chip is drawn: the end state is there at once', async ({ page, baseURL }) => {
        await openSummon(page, baseURL);
        // Watch for the attribute from the start: a grown frame at any moment, however short, fails the case.
        await page.evaluate(() => {
          const w = window as Window & { grown?: boolean };
          w.grown = false;
          new MutationObserver(() => void (document.querySelector('[data-finale]') && (w.grown = true))).observe(document.documentElement, {
            subtree: true,
            attributes: true,
            attributeFilter: ['data-finale'],
          });
        });
        await page.getByRole('button', { name: 'Raise it' }).click();
        await expect(page.locator('.frame')).toHaveAttribute('data-state', 'running', slow);
        await expect(page.locator('.key-chip')).toHaveCount(0);
        expect(await page.evaluate(() => (window as Window & { grown?: boolean }).grown)).toBe(false);
        await expect(page.locator('.frame-hold')).toHaveCount(0);
      });

      test('axe is clean in the crypt and in light: the form, mid-ritual and with the app running', async ({ page, baseURL }) => {
        await openSummon(page, baseURL);
        const toggle = page.getByRole('button', { name: 'Light theme' });
        const both = async () => {
          await settle(page);
          await checkAxe(page);
          await toggle.click();
          await settle(page);
          await checkAxe(page);
          await toggle.click();
        };
        await both();

        // Mid-ritual: the app is saved and loading, so the three checks still say "Checking..." and the frame is held back until
        // the page of the app is let through (the rows tick only after the app has drawn, since the app is loaded before the finale).
        let release: () => void = () => undefined;
        const gate = new Promise<void>((done) => {
          release = done;
        });
        await page.route('**/summoned.html*', async (route) => {
          await gate;
          await route.continue();
        });
        await page.getByRole('button', { name: 'Raise it' }).click();
        await expect(page.locator('.frame')).toHaveAttribute('data-state', 'framed');
        await expect(page.locator('.check[data-state="pending"]')).toHaveCount(3);
        await both();

        release();
        await expect(page.locator('.frame')).toHaveAttribute('data-state', 'running', slow);
        await expect(frameOf(page, 'Passport').getByRole('heading', { level: 1 })).toBeVisible(slow);
        await both();
        expect(errors).toEqual([]);
      });
    });

    test('the whole flow with the keyboard alone', async ({ page, baseURL }) => {
      await page.goto('/');
      await expect(page.locator('a.card oss-decay')).toHaveCount(3);
      await tabTo(page, 'Raise it');
      // The name box is left empty, so Enter on the pill opens the plain summon page.
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(`${baseURL}/summon.html`);
      await settle(page);

      await tabTo(page, 'Gym pass');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('button', { name: 'Gym pass' })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('#spec-status')).toContainText('Valid bone spec');

      await tabTo(page, 'Raise it');
      await page.keyboard.press('Enter');
      for (const key of ['valid', 'boundary', 'engine']) await expect(page.locator(`.check[data-check="${key}"][data-state="ok"]`)).toBeVisible(slow);
      // Focus moves to the frame's heading when the app starts, and the next Tab enters the app.
      await expect(page.getByRole('heading', { level: 2, name: 'Gym pass' })).toBeFocused(slow);
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('IFRAME');
      await expect(frameOf(page, 'Gym pass').getByRole('heading', { level: 1 })).toBeVisible();
      expect(errors).toEqual([]);
    });
  });
}
