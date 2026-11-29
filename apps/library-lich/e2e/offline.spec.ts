// Runs against the built app on port 4175 (library-lich-offline project), where the core service worker exists.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import ICAL from 'ical.js';
import { addBook, day, watch } from './books';

test('keeps working offline after the first visit: books, due days, adding and the calendar', async ({ page, context }) => {
  const guard = watch(page);
  await page.goto('/');
  await addBook(page, { title: 'Dracula', borrowedDaysAgo: 10 });
  await page.locator('oss-item', { hasText: 'Dracula' }).click();
  const due = day(11);
  await expect(page.locator('.bone-detail oss-lifespan time')).toHaveAttribute('datetime', due);
  await page.waitForFunction(async () => {
    await navigator.serviceWorker.ready;
    return navigator.serviceWorker.controller !== null;
  });

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.bone-detail h1')).toHaveText('Dracula');
  await expect(page.locator('.bone-detail oss-lifespan time')).toHaveAttribute('datetime', due);

  await page.locator('.bone-detail').getByRole('button', { name: '← All items' }).click();
  await addBook(page, { title: 'Frankenstein' });
  await expect(page.locator('oss-item', { hasText: 'Frankenstein' })).toBeVisible();
  await page.locator('oss-item', { hasText: 'Dracula' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.bone-detail').getByRole('button', { name: 'Add to calendar' }).click()]);
  const events = new ICAL.Component(ICAL.parse(readFileSync((await download.path()) ?? '', 'utf8'))).getAllSubcomponents('vevent');
  expect(events.map((e) => new ICAL.Event(e).startDate.toString().slice(0, 10))).toEqual([due]);
  await context.setOffline(false);
  guard.check();
});
