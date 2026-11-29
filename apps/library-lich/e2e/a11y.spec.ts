// Library Lich accessibility and motion: axe and Tab-through on the list, the detail and the open add sheet at 1280
// and 390, and nothing moving under reduced motion.
import { fileURLToPath } from 'node:url';
import { WIDTHS, checkAxe, runningMotion, settle, tabThrough } from '@ossuary/core/testing/a11y';
import { type Page, expect, test } from '@playwright/test';
import { addBook, watch } from './books';

const shots = fileURLToPath(new URL('../../../.backups/shots/a11y/', import.meta.url));
const sheet = (page: Page) => page.locator('oss-sheet dialog');

async function seed(page: Page): Promise<void> {
  await page.goto('/');
  await addBook(page, { title: 'Frankenstein', library: 'Riverside branch', borrowedDaysAgo: 19 });
  await addBook(page, { title: 'Jane Eyre', library: 'University library', borrowedDaysAgo: 4 });
  await page.evaluate(() => (document.querySelector('oss-toast') as unknown as { hide(): void }).hide());
}
const openDetail = async (page: Page) => {
  await page.locator('oss-item', { hasText: 'Frankenstein' }).click();
  await expect(page.locator('.bone-detail h1')).toHaveText('Frankenstein');
};
const back = (page: Page) => page.locator('.bone-detail').getByRole('button', { name: '← All items' }).click();
const openAdd = async (page: Page) => {
  await page.getByRole('button', { name: 'Add book' }).filter({ visible: true }).first().click();
  await expect(sheet(page)).toBeVisible();
};

for (const width of WIDTHS) {
  test.describe(`at ${width} px`, () => {
    test.use({ viewport: { width, height: width < 900 ? 844 : 800 } });

    test(`axe: list, detail and add sheet at ${width}`, async ({ page }) => {
      const guard = watch(page);
      await seed(page);
      await settle(page);
      await checkAxe(page);
      await page.screenshot({ path: `${shots}lich-list-${width}.png`, fullPage: true });
      await openDetail(page);
      await settle(page);
      await checkAxe(page);
      await page.screenshot({ path: `${shots}lich-detail-${width}.png`, fullPage: true });
      await back(page);
      await openAdd(page);
      await settle(page);
      await checkAxe(page);
      guard.check();
    });

    test(`Tab-through: list, detail and add sheet at ${width}, each stop with a ring`, async ({ page }) => {
      test.setTimeout(120_000);
      await seed(page);
      for (const screen of ['list', 'detail']) {
        if (screen === 'detail') await openDetail(page);
        const walk = await tabThrough(page);
        expect(walk.missed, screen).toEqual([]);
        expect(walk.noRing, screen).toEqual([]);
      }
      await back(page);
      await openAdd(page);
      const walk = await tabThrough(page);
      expect(walk.total).toBeGreaterThan(3);
      expect(walk.missed, 'sheet').toEqual([]);
      expect(walk.noRing, 'sheet').toEqual([]);
      await page.keyboard.press('Escape');
      await expect(sheet(page)).toBeHidden();
    });
  });
}

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('nothing moves on the list, the detail or the add sheet', async ({ page }) => {
    await seed(page);
    expect(await runningMotion(page)).toEqual([]);
    await openDetail(page);
    expect(await runningMotion(page)).toEqual([]);
    await back(page);
    await openAdd(page);
    expect(await runningMotion(page)).toEqual([]);
  });
});
