// Friction removed, in the real browser at 1280 and 390 px: the day of the CPSC snapshot on home, a bad import file
// and a bad restore file shown inline as an alert with a retry, and a recall list that fails to load.
import { type Page, expect, test } from '@playwright/test';
import { guard } from './guard';
import { addPurchase } from './purchases';

const sizes = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
] as const;

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/wraith-${name}.png`, fullPage: true });
const snapshot = 'Checked against the US CPSC recall list of 17 November 2026.';
const badFile = { name: 'purchases.json', mimeType: 'application/json', buffer: Buffer.from('{ not a backup') };
const goodCsv = { name: 'purchases.csv', mimeType: 'text/csv', buffer: Buffer.from('name,bought\nDesk lamp,2026-11-20\n') };

for (const size of sizes) {
  test(`at ${size.width} px: home names the day of the CPSC snapshot`, async ({ page }) => {
    await page.setViewportSize(size);
    const g = guard(page);
    await page.goto('/');
    await addPurchase(page, { name: 'Desk lamp' });
    const caption = page.locator('.ww-hero .ww-source');
    await expect(caption).toHaveText(snapshot);
    await expect(caption).toBeInViewport();
    await shot(page, `snapshot-${size.width}`);
    g.check();
  });

  test(`at ${size.width} px: a bad import file shows an inline alert, and Try again opens the file picker`, async ({ page }) => {
    await page.setViewportSize(size);
    const g = guard(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'or import a list' }).click();
    const dialog = page.locator('oss-import dialog');
    await dialog.locator('oss-field [role="radio"]', { hasText: 'Upload file' }).click();
    await dialog.locator('input[type="file"]').setInputFiles(badFile);

    const alert = dialog.getByRole('alert');
    await expect(alert).toBeVisible();
    await expect(alert).toBeInViewport();
    await expect(alert).not.toBeEmpty();
    await expect(dialog.getByRole('button', { name: /^Import|^Restore|^Next/ })).toBeDisabled();
    await shot(page, `import-error-${size.width}`);

    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), alert.getByRole('button', { name: 'Try again' }).click()]);
    await expect(alert).toHaveCount(0);
    await chooser.setFiles(goodCsv);
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await expect(dialog.locator('.summary')).toHaveText('1 item ready, 0 skipped');
    g.check();
  });
}

test('a bad restore file shows an inline alert on the Backup screen, and Choose another file opens the picker', async ({ page }) => {
  await page.setViewportSize(sizes[0]);
  const g = guard(page);
  await page.goto('/');
  await page.locator('oss-shell nav[aria-label="Main"]').getByRole('button', { name: 'Backup' }).click();
  await page.locator('.ww-backup input[type="file"]').setInputFiles(badFile);
  const alert = page.locator('.ww-backup').getByRole('alert');
  await expect(alert).toBeVisible();
  await expect(page.locator('oss-toast .toast')).toBeHidden();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), alert.getByRole('button', { name: 'Choose another file' }).click()]);
  expect(chooser.isMultiple()).toBe(false);
  await expect(alert).toHaveCount(0);
  g.check();
});

test('a recall list that fails to load shows an inline alert, and Try again loads it', async ({ page }) => {
  await page.setViewportSize(sizes[1]);
  let fail = true;
  await page.route('**/src/data/recalls.json*', (route) => (fail ? route.abort() : route.continue()));
  await page.goto('/');
  await addPurchase(page, { name: 'Desk lamp' });
  const alert = page.locator('.ww-home').getByRole('alert');
  await expect(alert).toContainText('Recall notices could not be loaded, so purchases are not checked for recalls.');
  await expect(page.locator('.ww-hero .ww-source')).toBeHidden();
  await shot(page, 'recall-error-390');
  fail = false;
  await alert.getByRole('button', { name: 'Try again' }).click();
  await expect(alert).toHaveCount(0);
  await expect(page.locator('.ww-hero .ww-source')).toHaveText(snapshot);
});
