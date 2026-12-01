// The hourglass (design/DESIGN.md section 5, requirement 10): the sand drains on first load, grains fall on the detail
// glass, a press turns it over and replays the drain without changing a number, and under reduced motion it is still.
import { type Locator, type Page, expect, test } from '@playwright/test';
import { watch } from './books';

// A real first visit: no "visited" mark from the shared storage state, so the sample loans are seeded.
test.use({ storageState: { cookies: [], origins: [] } });

/** Names of the CSS animations running in the page and its open shadow roots (a finished drain keeps its fill, so only running ones count). */
function animations(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const roots: (Document | ShadowRoot)[] = [document];
    for (let i = 0; i < roots.length; i++) roots[i]?.querySelectorAll('*').forEach((e) => e.shadowRoot && roots.push(e.shadowRoot));
    return roots.flatMap((r) => r.getAnimations().filter((a): a is CSSAnimation => a instanceof CSSAnimation && a.playState === 'running').map((a) => a.animationName));
  });
}

const items = (page: Page) => page.locator('oss-item');
const glass = (page: Page): Locator => page.locator('.bone-detail oss-lifespan oss-decay');
const words = (page: Page) => page.locator('.bone-detail oss-lifespan').evaluate((e) => e.shadowRoot?.querySelector('section')?.getAttribute('aria-label'));

async function openDetail(page: Page): Promise<void> {
  await page.locator('oss-item', { hasText: 'Jane Eyre' }).click();
  await expect(page.locator('.bone-detail:not([hidden]) h1')).toHaveText('Jane Eyre');
}

for (const size of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  test.describe(`at ${size.width} px`, () => {
    test.use({ viewport: size });

    test('the sand of every glass drains from full to its fraction on the first load', async ({ page }) => {
      const guard = watch(page);
      await page.goto('/');
      await expect(items(page).first()).toBeVisible();
      await expect(page.locator('oss-item oss-decay[enter][motif="hourglass"]').first()).toBeAttached();
      await expect.poll(() => animations(page)).toEqual(expect.arrayContaining(['drain-top']));
      // Later renders are static: once it has finished, nothing drains.
      await expect.poll(() => animations(page), { timeout: 10_000 }).not.toContain('drain-top');
      guard.check();
    });

    test('the detail glass lets grains fall, and a press turns it over, replays the drain and changes no number', async ({ page }) => {
      const guard = watch(page);
      await page.goto('/');
      await openDetail(page);
      const g = glass(page);
      await expect(g).toHaveAttribute('idle', '');
      await expect.poll(() => animations(page)).toContain('grain');

      // The glass is decoration: hidden from assistive technology, no role and no tab stop.
      await expect(g).toHaveAttribute('aria-hidden', 'true');
      await expect(g).not.toHaveAttribute('role', /.*/);
      await expect(g).not.toHaveAttribute('tabindex', /.*/);

      const before = await words(page);
      await g.click();
      await expect(g).toHaveAttribute('turned', '');
      await expect.poll(() => animations(page)).toContain('drain-top');
      expect(await words(page)).toBe(before);
      await g.click();
      await expect(g).not.toHaveAttribute('turned', '');
      expect(await words(page)).toBe(before);
      guard.check();
    });

    test('under reduced motion the glass is drawn still: no drain, no grains, no turn', async ({ page }) => {
      const guard = watch(page);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await expect(items(page).first()).toBeVisible();
      await openDetail(page);
      const g = glass(page);
      await g.click();
      await expect(g).not.toHaveAttribute('turned', '');
      await expect(g).not.toHaveAttribute('drain', '');
      const names = await animations(page);
      expect(names.filter((n) => n === 'drain-top' || n === 'drain-bottom' || n === 'grain')).toEqual([]);
      guard.check();
    });
  });
}
