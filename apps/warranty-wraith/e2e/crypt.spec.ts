// The crypt (DESIGN.md sections 2 and 5): the first visit opens on sample purchases in the dark theme, with ghosts faded
// to different strengths, a glow on what closes now, lapsed purchases as ghost cards, axe clean, then light.
import { fileURLToPath } from 'node:url';
import { WIDTHS, checkAxe, runningMotion, settle } from '@ossuary/core/testing/a11y';
import { type Page, expect, test } from '@playwright/test';
import { guard as watchPage } from './guard';
import { addPurchase, day, measure } from './purchases';

const shots = fileURLToPath(new URL('../../../.backups/shots/crypt/', import.meta.url));
const SAMPLES = 6;
// A real first visit: no "visited" mark from the shared storage state.
test.use({ storageState: { cookies: [], origins: [] } });

const items = (page: Page) => page.locator('oss-item');
const bodyColour = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
/** Fill strengths of the ghosts on screen. */
const ghostFills = (page: Page) => page.locator('path.body').evaluateAll((paths) => paths.filter((p) => p.getBoundingClientRect().height > 0).map((p) => Number(p.getAttribute('fill-opacity'))));

const note = (page: Page) => page.locator('oss-note');
const BONE = 'rgb(239, 232, 218)';

async function firstVisit(page: Page): Promise<void> {
  await page.goto('/');
  await expect(items(page)).toHaveCount(SAMPLES);
  // The samples are named in the page flow above the list, never in a toast over the cards.
  await expect(note(page)).toContainText('sample items');
  await expect(page.locator('oss-toast .toast')).toHaveCount(0);
}

/** Boxes of the item cards or rows on screen that overlap `box`. */
const covered = (page: Page, box: { x: number; y: number; width: number; height: number }) =>
  page.locator('oss-item').evaluateAll(
    (els, b) =>
      els
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.height > 0 && r.x < b.x + b.width && b.x < r.x + r.width && r.y < b.y + b.height && b.y < r.y + r.height).length,
    box,
  );

for (const width of WIDTHS) {
  test.describe(`at ${width} px`, () => {
    test.use({ viewport: { width, height: width < 900 ? 844 : 800 } });

    test(`the first visit opens on a decaying crypt, axe clean, at ${width}`, async ({ page }) => {
      const guard = watchPage(page);
      await firstVisit(page);
      expect(await page.evaluate(() => document.documentElement.dataset.mode)).toBe('crypt');
      expect(await bodyColour(page)).toBe('rgb(11, 14, 22)');
      await settle(page);

      // Ghosts fade with the life left: several strengths, and the recall match is named on the list.
      expect(new Set(await ghostFills(page)).size).toBeGreaterThanOrEqual(3);
      await expect(page.getByText(/1 possible recall/)).toBeVisible();
      // What closes now glows ember.
      const urgent = page.locator('a.tone-urgent').first();
      // A card glows ember; a phone row gets the ember bar on its left edge (DESIGN.md section 5).
      const shadow = await urgent.evaluate((a) => getComputedStyle(a).boxShadow);
      if (width < 900) expect(shadow).toContain('rgb(255, 156, 140) 3px 0px 0px 0px inset');
      else expect(shadow).toContain('rgba(255, 112, 82');
      await checkAxe(page);
      await page.screenshot({ path: `${shots}wraith-crypt-${width}.png`, fullPage: true });

      // A lapsed purchase is a ghost: a grey faded motif, and on desktop a card with no slab and a dashed outline.
      await expect(page.getByRole('button', { name: /Lapsed/ })).toHaveAttribute('aria-expanded', 'true');
      const ghost = page.locator('a.ghost').first();
      await expect(ghost).toBeVisible();
      // On a phone the dead item is a row in its group card: a faded grey motif and a muted name.
      expect(await ghost.locator('oss-decay').evaluate((d) => [getComputedStyle(d).opacity, getComputedStyle(d).filter])).toEqual(['0.55', 'grayscale(1)']);
      if (width >= 900) {
        // The ended card (requirement 32): a dashed outline in --text-3 round a faint wash, not a slab.
        const look = await ghost.evaluate((a) => {
          const probe = document.createElement('i');
          probe.style.color = 'var(--text-3)';
          document.body.append(probe);
          const text3 = getComputedStyle(probe).color;
          probe.remove();
          const s = getComputedStyle(a);
          return { style: s.borderTopStyle, colour: s.borderTopColor, text3, background: s.backgroundColor };
        });
        expect(look.style).toBe('dashed');
        expect(look.colour).toBe(look.text3);
        const alpha = Number(/([\d.]+)\)$/.exec(look.background)?.[1]);
        expect(alpha).toBeGreaterThan(0);
        expect(alpha).toBeLessThanOrEqual(0.1);
      }
      await settle(page);
      await checkAxe(page);

      // A second visit keeps what is there, adds nothing and says nothing.
      await page.reload();
      await expect(items(page)).toHaveCount(SAMPLES);
      await expect(note(page)).toHaveCount(0);
      await expect(page.locator('oss-toast .toast')).toHaveCount(0);
      guard.check();
    });

    test(`the sample note never covers a card, at any scroll, at ${width}`, async ({ page }) => {
      await firstVisit(page);
      const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      for (let y = 0; y <= max; y += 120) {
        await page.evaluate((top) => scrollTo(0, top), y);
        for (const floating of [note(page), page.locator('oss-toast .toast')]) {
          for (const el of await floating.all()) {
            const box = await el.boundingBox();
            if (box) expect(await covered(page, box), `covers a card at scroll ${y}`).toBe(0);
          }
        }
      }
    });

    test(`dimmed cards fade the motif, never the words, at ${width}`, async ({ page }) => {
      await firstVisit(page);
      await expect(page.getByRole('button', { name: /Lapsed/ })).toHaveAttribute('aria-expanded', 'true');
      await settle(page);
      const looks = await page.locator('oss-item a.item').evaluateAll((links) =>
        links.map((a) => {
          const opacity = (e: Element | null) => {
            let o = 1;
            for (let n: Element | null = e; n; n = n.parentElement ?? ((n.getRootNode() as ShadowRoot).host ?? null)) o *= Number(getComputedStyle(n).opacity);
            return Math.round(o * 100) / 100;
          };
          const title = a.querySelector('.title');
          const value = a.querySelector('.value');
          return {
            tone: [...a.classList].find((c) => c.startsWith('tone-')),
            title: title && getComputedStyle(title).color,
            value: value && getComputedStyle(value).color,
            textOpacity: Math.min(opacity(title), opacity(value)),
            motif: Number(getComputedStyle(a.querySelector('oss-decay') as Element).opacity),
          };
        }),
      );
      expect(looks.length).toBe(SAMPLES);
      for (const l of looks) {
        expect([l.title, l.value, l.textOpacity], String(l.tone)).toEqual([BONE, BONE, 1]);
        if (l.tone === 'tone-dead') expect(l.motif).toBeLessThan(1);
      }
    });
  });
}

test('Clear takes the samples away and leaves the empty crypt', async ({ page }) => {
  await firstVisit(page);
  await note(page).getByRole('button', { name: 'Clear samples' }).click();
  await expect(items(page)).toHaveCount(0);
  await expect(note(page)).toHaveCount(0);
  await expect(page.locator('oss-empty')).toBeVisible();
  await settle(page);
  await checkAxe(page);
});

test('the toggle switches to light, the choice survives a reload, and light is axe clean too', async ({ page }) => {
  await firstVisit(page);
  const toggle = page.getByRole('button', { name: 'Light theme' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(await bodyColour(page)).toBe('rgb(237, 239, 246)');
  await page.reload();
  await expect(items(page)).toHaveCount(SAMPLES);
  expect(await page.evaluate(() => document.documentElement.dataset.mode)).toBe('light');
  expect(await bodyColour(page)).toBe('rgb(237, 239, 246)');
  await settle(page);
  await checkAxe(page);
});

test.describe('motion', () => {
  test('the first load fades the ghosts in from full, and a later render does not', async ({ page }) => {
    await page.goto('/');
    await expect.poll(async () => (await runningMotion(page)).join('\n')).toMatch(/oss-decay >> path: animation haunt/);
    await settle(page);
    // Into a detail and back: the list renders again, static this time.
    await items(page).first().click();
    await page.locator('.ww-detail').getByRole('button', { name: '← All purchases' }).click();
    await expect(items(page)).toHaveCount(SAMPLES);
    expect((await runningMotion(page)).filter((m) => /animation (burn|rise|haunt|arrive|to-ghost)/.test(m))).toEqual([]);
  });

  test.describe('reduced', () => {
    test.use({ reducedMotion: 'reduce' });
    test('nothing moves on first load: ghosts and glows are drawn in their final state', async ({ page }) => {
      await firstVisit(page);
      expect(await runningMotion(page)).toEqual([]);
      // Each ghost shows its own fade straight away.
      const final = await page.locator('path.body').evaluateAll((paths) => paths.map((p) => [Number(p.getAttribute('fill-opacity')), Number(getComputedStyle(p).fillOpacity)]));
      for (const [attr, shown] of final) expect(shown).toBeCloseTo(attr ?? 0, 2);
    });
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('long purchase names wrap instead of being cut off', async ({ page }) => {
    await firstVisit(page);
    // A name far wider than a phone row, bought today so it lands in an open group.
    const long = 'Cordless stick vacuum with wall dock and spare battery';
    await addPurchase(page, { name: long, bought: day(0) });
    const titles = await page.locator('oss-item .title').evaluateAll((els) =>
      els.filter((e) => e.getBoundingClientRect().height > 0).map((e) => ({ text: e.textContent, cut: e.scrollWidth > e.clientWidth + 1, lines: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)) })),
    );
    expect(titles.length).toBeGreaterThan(1);
    expect(titles.filter((t) => t.cut)).toEqual([]);
    expect(titles.find((t) => t.text === long)?.lines).toBeGreaterThanOrEqual(2);
    expect(await measure(page).then((m) => m.scroll)).toBe(0);
  });

  test('the tab bar has Items, Import and Backup, each a 44px target clear of the primary pill', async ({ page }) => {
    await firstVisit(page);
    const bar = page.getByRole('navigation', { name: 'Tabs' });
    const tabs = bar.getByRole('button');
    await expect(tabs).toHaveText(['Items', 'Import', 'Backup']);
    const pill = await page.getByRole('button', { name: 'Add purchase' }).filter({ visible: true }).first().boundingBox();
    for (const tab of await tabs.all()) {
      const b = await tab.boundingBox();
      expect(b && b.width >= 44 && b.height >= 44, await tab.innerText()).toBe(true);
      const apart = b && pill && (b.x + b.width <= pill.x || pill.x + pill.width <= b.x);
      expect(apart, `${await tab.innerText()} clear of the pill`).toBe(true);
    }
    await bar.getByRole('button', { name: 'Import' }).click();
    await expect(page.locator('oss-import dialog')).toBeVisible();
  });
});
