// A link from anywhere can only prefill the summon form: summon.html?name=...&raise=1 never starts the ritual or writes
// to the visitor's storage by itself. Only the launcher's own "Raise it" in this tab asks for a raise.
import { expect, test } from '@playwright/test';

test('a crafted ?raise=1 link fills in the name and raises nothing', async ({ page }) => {
  await page.goto('/summon.html?name=Smoke%20alarm%20battery&raise=1');
  await expect(page.getByLabel('What expires?')).toHaveValue('Smoke alarm battery');
  await page.waitForTimeout(1500);
  await expect(page.locator('.frame')).not.toHaveAttribute('data-state', 'running');
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ossuary:summoned:')))).toEqual([]);
  // The query is gone from the address bar, so a reload shows the plain form.
  expect(new URL(page.url()).search).toBe('');
});

test('the launcher\'s own "Raise it" still raises', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Name a thing that expires').fill('Bike lock');
  await page.getByRole('button', { name: 'Raise it' }).click();
  await expect(page.locator('.frame')).toHaveAttribute('data-state', 'running', { timeout: 15_000 });
});
