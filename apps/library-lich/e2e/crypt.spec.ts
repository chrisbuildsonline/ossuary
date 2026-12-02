// The first visit (DESIGN.md sections 2 and 5): the sample loans from samples.json in the crypt, named by an in-page
// note (never a toast), spread over every stage, axe clean; Clear samples, a second visit, and light from the toggle.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WIDTHS, checkAxe, settle } from '@ossuary/core/testing/a11y';
import { type Page, expect, test } from '@playwright/test';
import { groupTone, watch } from './books';

const samples = JSON.parse(readFileSync(new URL('../samples.json', import.meta.url), 'utf8')) as unknown[];

const shots = fileURLToPath(new URL('../../../.backups/shots/crypt/', import.meta.url));
// A real first visit: no "visited" mark from the shared storage state.
test.use({ storageState: { cookies: [], origins: [] } });

const items = (page: Page) => page.locator('oss-item');
const note = (page: Page) => page.locator('oss-note');
const bodyColour = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

async function firstVisit(page: Page): Promise<void> {
  await page.goto('/');
  await expect(items(page)).toHaveCount(samples.length);
  await expect(note(page)).toContainText('These are sample items');
  await expect(page.locator('oss-toast .toast')).toHaveCount(0);
}

for (const width of WIDTHS) {
  test.describe(`at ${width} px`, () => {
    test.use({ viewport: { width, height: width < 900 ? 844 : 800 } });

    test(`the first visit opens on labelled sample loans in the crypt, axe clean, at ${width}`, async ({ page }) => {
      const guard = watch(page);
      await firstVisit(page);
      expect(await page.evaluate(() => document.documentElement.dataset.mode)).toBe('crypt');
      expect(await bodyColour(page)).toBe('rgb(13, 19, 20)');
      // The samples cover every stage of a loan.
      expect(await groupTone(page, 'Jane Eyre')).toBe('fresh');
      expect(await groupTone(page, 'Frankenstein')).toBe('soon');
      expect(await groupTone(page, 'Dracula')).toBe('urgent');
      await expect(page.getByRole('button', { name: /Overdue/ })).toBeVisible();
      await expect(page.locator('.bone-home .bone-hero h1')).toHaveText('3 due this week');
      await settle(page);
      await checkAxe(page);
      await page.screenshot({ path: `${shots}lich-crypt-${width}.png`, fullPage: true });

      // A second visit keeps the samples and the note that names them, while they are there.
      await page.reload();
      await expect(items(page)).toHaveCount(samples.length);
      await expect(note(page)).toContainText('These are sample items');
      guard.check();
    });

    test(`the sample note sits above the list and never covers a card, at ${width}`, async ({ page }) => {
      await firstVisit(page);
      const box = await note(page).boundingBox();
      const list = await page.locator('oss-list').boundingBox();
      expect(box && list && box.y + box.height <= list.y).toBe(true);
      const overlaps = await items(page).evaluateAll(
        (els, b) => els.map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0 && b && r.y < b.y + b.height && b.y < r.y + r.height && r.x < b.x + b.width && b.x < r.x + r.width).length,
        box,
      );
      expect(overlaps).toBe(0);
    });
  });
}

test('Clear samples takes them away and leaves the empty crypt', async ({ page }) => {
  await firstVisit(page);
  await note(page).getByRole('button', { name: 'Clear samples' }).click();
  await expect(items(page)).toHaveCount(0);
  await expect(note(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'No books haunting you yet.' })).toBeVisible();
  // Gone for good: a reload brings back neither the samples nor the note.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'No books haunting you yet.' })).toBeVisible();
  await expect(note(page)).toHaveCount(0);
  await settle(page);
  await checkAxe(page);
});

test('the toggle switches to light, it survives a reload, and light is axe clean too', async ({ page }) => {
  await firstVisit(page);
  const toggle = page.getByRole('button', { name: 'Light theme' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(await bodyColour(page)).toBe('rgb(236, 241, 242)');
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.dataset.mode)).toBe('light');
  await settle(page);
  await checkAxe(page);
  await page.screenshot({ path: `${shots}lich-light-${page.viewportSize()?.width}.png`, fullPage: true });
});
