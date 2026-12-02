// The launcher hero (requirement 13) at the two sizes of the first screen: 1440x900 and 390x844. The first screen holds the
// headline, the stakes line, the bone.json chip, the three cards and the pill. Each beam ends on its own card, also after a
// resize. Runs against the built dist, like the other launcher specs. Screenshots go to docs/screenshots.
import { fileURLToPath } from 'node:url';
import { type Page, expect, test } from '@playwright/test';
import { checkAxe, runningMotion, settle } from '../../../packages/ossuary-core/src/testing/a11y';
import { guardNetwork } from '../../../packages/ossuary-core/src/testing/network-guard';

const shots = fileURLToPath(new URL('../../../docs/screenshots/', import.meta.url));
const sizes = [
  { project: 'launcher-desktop', viewport: { width: 1440, height: 900 }, shot: 'launcher-hero-1440.png' },
  { project: 'launcher-phone', viewport: { width: 390, height: 844 }, shot: 'launcher-hero-390.png' },
] as const;
const stakes = 'The TV that died a week after its warranty. The milk you poured out. The library fine.';

let external: () => string[] = () => [];
let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  external = guardNetwork(page.context());
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => {
  expect(errors).toEqual([]);
  expect(external()).toEqual([]);
});

async function open(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('a.card oss-decay')).toHaveCount(3);
  await expect(page.locator('svg.fx-beam')).toHaveCount(3);
  await settle(page);
}

/** Where each beam ends, in page coordinates, and the box of the card it should end on. */
const beamsAndCards = (page: Page) =>
  page.evaluate(() => {
    const ends = [...document.querySelectorAll<SVGSVGElement>('svg.fx-beam')].map((svg) => {
      const d = svg.querySelector('path')?.getAttribute('d') ?? '';
      const m = /Q\s*[\d.-]+,[\d.-]+\s+([\d.-]+),([\d.-]+)/.exec(d);
      const box = svg.getBoundingClientRect();
      const view = (svg.getAttribute('viewBox') ?? '0 0 1 1').split(' ').map(Number);
      const scaleX = box.width / (view[2] || 1);
      const scaleY = box.height / (view[3] || 1);
      return { x: box.left + Number(m?.[1] ?? Number.NaN) * scaleX, y: box.top + Number(m?.[2] ?? Number.NaN) * scaleY };
    });
    const cards = [...document.querySelectorAll('a.card')].map((c) => {
      const r = c.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    });
    return { ends, cards };
  });

/** Each beam ends on its own card: inside the box of the card the beam is for, give or take 2px for the tilt and rounding. */
async function expectBeamsOnCards(page: Page): Promise<void> {
  const { ends, cards } = await beamsAndCards(page);
  expect(ends).toHaveLength(3);
  expect(cards).toHaveLength(3);
  ends.forEach((end, i) => {
    const card = cards[i];
    expect(Number.isFinite(end.x) && Number.isFinite(end.y), `beam ${i} has an end`).toBe(true);
    expect(end.x, `beam ${i} x`).toBeGreaterThanOrEqual((card?.left ?? 0) - 2);
    expect(end.x, `beam ${i} x`).toBeLessThanOrEqual((card?.right ?? 0) + 2);
    expect(end.y, `beam ${i} y`).toBeGreaterThanOrEqual((card?.top ?? 0) - 2);
    expect(end.y, `beam ${i} y`).toBeLessThanOrEqual((card?.bottom ?? 0) + 2);
  });
}

for (const size of sizes) {
  test.describe(`the hero at ${size.viewport.width}x${size.viewport.height}`, () => {
    test.use({ viewport: size.viewport });
    test.beforeEach(({}, info) => {
      test.skip(info.project.name !== size.project, `runs in ${size.project}`);
    });
    const phone = size.viewport.width < 900;

    test('the first screen holds the headline, the stakes line, the chip, the three cards and the pill, with no scrolling', async ({ page }) => {
      await open(page);
      const inView = async (locator: ReturnType<Page['locator']>) => expect(locator).toBeInViewport({ ratio: 1 });
      await inView(page.getByRole('heading', { level: 1 }));
      await expect(page.locator('.lede .stakes')).toHaveText(stakes);
      await inView(page.locator('.lede .stakes'));
      await expect(page.locator('.chip')).toHaveText('bone.json');
      await inView(page.locator('.chip'));
      await expect(page.locator('figure.hero figcaption')).toHaveText('Each app is one bone.json');
      for (const name of ['Pantry Reaper', 'Warranty Wraith', 'Library Lich']) await inView(page.getByRole('link', { name, exact: true }));
      // The Wraith card says what is special about it, as text inside the card (no tab stop), and it fits the first screen.
      const wraithCard = page.getByRole('link', { name: 'Warranty Wraith', exact: true });
      const teaser = wraithCard.locator('.teaser');
      await expect(teaser).toHaveText('Checks 264 recalls · writes your claim');
      await inView(teaser);
      await expect(teaser.locator('a, button, [tabindex]')).toHaveCount(0);
      // On a phone it takes the place of the description, so the card stays as tall as the others.
      if (phone) {
        await expect(wraithCard.locator('.blurb')).toBeHidden();
        const heights = await page.locator('a.card').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
        expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(24);
      }
      const box = page.getByLabel('Name a thing that expires');
      await inView(box);
      const pill = page.getByRole('button', { name: 'Raise it' });
      await inView(pill);
      await inView(page.getByRole('link', { name: 'How remixing works' }));
      expect(await page.evaluate(() => scrollY)).toBe(0);
      expect(await page.locator('.pill').count()).toBe(1);
      // The name box and its pill share one row, and the box is at least 44px tall.
      const field = await box.boundingBox();
      const button = await pill.boundingBox();
      expect(field && button && Math.abs(field.y + field.height / 2 - (button.y + button.height / 2)) <= 2).toBe(true);
      expect(field && button && button.x >= field.x + field.width - 1).toBe(true);
      expect(field?.height ?? 0).toBeGreaterThanOrEqual(44);
      // The chip is text: not a link, not a button, not a tab stop.
      expect(await page.locator('.chip').evaluate((e) => e.closest('a, button') === null && !e.hasAttribute('tabindex'))).toBe(true);

      const head = await page.getByRole('heading', { level: 1 }).boundingBox();
      const chip = await page.locator('.chip').boundingBox();
      const first = await page.getByRole('link', { name: 'Pantry Reaper', exact: true }).boundingBox();
      if (phone) {
        // One column: headline, then the chip, then the cards, then the pill.
        expect(head && chip && chip.y > head.y + head.height).toBe(true);
        expect(chip && first && first.y > chip.y + chip.height).toBe(true);
        const p = await pill.boundingBox();
        expect(p && first && p.y > first.y + first.height).toBe(true);
        expect(p?.height ?? 0).toBeGreaterThanOrEqual(56);
        expect((first?.height ?? 0)).toBeGreaterThanOrEqual(96);
      } else {
        // The chip sits over the apps column, to the right of the headline, with the cards under it.
        expect(head && chip && chip.x > head.x + head.width / 2).toBe(true);
        expect(chip && first && first.y > chip.y + chip.height).toBe(true);
      }
      await page.screenshot({ path: `${shots}${size.shot}` });
    });

    test('each beam ends on its own card, and stays on it after the window is resized', async ({ page }) => {
      await open(page);
      const beamsShown = () => page.locator('main.launcher > svg.fx-beam').evaluateAll((s) => s.filter((e) => getComputedStyle(e).display !== 'none').length);
      if (phone) {
        // One column puts the chip right above its three cards, so the beams are a desktop picture only.
        await expect.poll(beamsShown).toBe(0);
        await page.setViewportSize({ width: 1280, height: 800 });
        await expect.poll(beamsShown).toBe(3);
        await expect.poll(() => beamsAreOnCards(page)).toBe(true);
        await page.setViewportSize(size.viewport);
        await expect.poll(beamsShown).toBe(0);
        return;
      }
      await expectBeamsOnCards(page);
      const { ends } = await beamsAndCards(page);
      // The cards are dealt at different heights, so the beams end at different heights.
      expect(new Set(ends.map((e) => Math.round(e.y / 4))).size).toBeGreaterThanOrEqual(2);
      // A resize inside the same arrangement.
      await page.setViewportSize({ width: size.viewport.width - 260, height: size.viewport.height });
      await expect.poll(async () => (await beamsAndCards(page)).ends.length).toBe(3);
      await expect.poll(() => beamsAreOnCards(page)).toBe(true);
      // The phone arrangement hides them, and they come back on the cards.
      await page.setViewportSize({ width: 390, height: 844 });
      await expect.poll(beamsShown).toBe(0);
      await page.setViewportSize(size.viewport);
      await expect.poll(() => beamsAreOnCards(page)).toBe(true);
      await expectBeamsOnCards(page);
    });

    test('no sideways scroll, and every target is at least 44x44', async ({ page }) => {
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
    });

    test('axe is clean in the crypt and in light', async ({ page }) => {
      await open(page);
      await checkAxe(page);
      const toggle = page.getByRole('button', { name: 'Light theme' });
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-pressed', 'true');
      await settle(page);
      await checkAxe(page);
      // In light the beams are still lines: no pulse is drawn.
      await expect(page.locator('svg.fx-beam')).toHaveCount(3);
      for (const pulse of await page.locator('.fx-beam-pulse').all()) expect(await pulse.evaluate((e) => getComputedStyle(e).display)).toBe('none');
      await page.screenshot({ path: `${shots}${size.shot.replace('.png', '-light.png')}` });
    });

    test.describe('no motion preference', () => {
      test.use({ reducedMotion: 'no-preference' });

      test('the first ten seconds move: the three motifs burn down, drain and fade, and the first screen still fits', async ({ page }) => {
        await open(page);
        const fractions = () => page.locator('a.card oss-decay').evaluateAll((els) => els.map((e) => Number(e.getAttribute('fraction'))));
        const first = await fractions();
        await expect.poll(async () => (await fractions()).every((f, i) => f < (first[i] ?? 0)), { timeout: 5000 }).toBe(true);
        // What the loop changed is the picture inside each motif, not the layout: no scroll, and the pill is still in view.
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
        await expect(page.getByRole('button', { name: 'Raise it' })).toBeInViewport({ ratio: 1 });
      });
    });

    test.describe('reduced motion', () => {
      test.use({ reducedMotion: 'reduce' });

      test('shows the same hero with the beams as still lines and no pulse, and still ends them on their cards', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('svg.fx-beam')).toHaveCount(3);
        await settle(page);
        await expect(page.locator('.fx-beam-pulse')).toHaveCount(0);
        await expect(page.locator('svg.fx-beam animate')).toHaveCount(0);
        await expect(page.locator('.fx-beam-still')).toHaveCount(3);
        await expect(page.locator('.lede .stakes')).toHaveText(stakes);
        await expect(page.locator('.chip')).toHaveText('bone.json');
        await expect(page.locator('canvas')).toHaveCount(0);
        expect(await runningMotion(page)).toEqual([]);
        // No decay loop either: the three motifs keep their first fraction.
        await page.waitForTimeout(2600);
        expect(await page.locator('a.card oss-decay').evaluateAll((els) => els.map((e) => e.getAttribute('fraction')))).toEqual(['0.75', '0.75', '0.75']);
        // The beams are drawn on a desktop only (one column puts the chip right above its cards).
        if (!phone) await expectBeamsOnCards(page);
        await checkAxe(page);
      });
    });
  });
}

/** The same check as expectBeamsOnCards, as a boolean, for polling while the layout settles. */
async function beamsAreOnCards(page: Page): Promise<boolean> {
  const { ends, cards } = await beamsAndCards(page);
  return (
    ends.length === 3 &&
    cards.length === 3 &&
    ends.every((end, i) => {
      const c = cards[i];
      return !!c && end.x >= c.left - 2 && end.x <= c.right + 2 && end.y >= c.top - 2 && end.y <= c.bottom + 2;
    })
  );
}
