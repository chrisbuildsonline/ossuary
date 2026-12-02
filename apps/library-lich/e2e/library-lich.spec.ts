// The dev-server flow (library-lich project) on a returning visit, so the store starts empty: the empty state, adding
// books, the stage each one lands in, the detail with its trace, the calendar file, Returned with Undo and the phone tab
// bar. Every test fails on a console error or a request that leaves the machine.
import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import ICAL from 'ical.js';
import { addBook, day, groupTone, watch } from './books';

let guard: { check(): void };
test.beforeEach(({ page }) => {
  guard = watch(page);
});
test.afterEach(() => guard.check());

const detail = (page: Page) => page.locator('.bone-detail');
const item = (page: Page, title: string) => page.locator('oss-item', { hasText: title });

for (const size of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  test(`at ${size.width} px: the empty state, then a book added with the loan prefilled`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/');
    await expect(page).toHaveTitle('Library Lich');
    await expect(page.getByRole('heading', { name: 'No books haunting you yet.' })).toBeVisible();

    await page.getByRole('button', { name: 'Add book' }).filter({ visible: true }).first().click();
    const sheet = page.locator('oss-sheet dialog');
    await expect(sheet.getByLabel('Borrowed on')).toHaveValue(day());
    await expect(sheet.getByRole('spinbutton', { name: 'Loan (days)' })).toHaveValue('21');
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();

    await addBook(page, { title: 'Wuthering Heights', library: 'Central Library' });
    await expect(item(page, 'Wuthering Heights')).toContainText('Central Library');
    await expect(page.locator('.bone-home .bone-hero h1')).toHaveText('Nothing due this week');
  });
}

test('each book lands in the stage its days left say: on loan, due soon, due today, overdue', async ({ page }) => {
  await page.goto('/');
  await addBook(page, { title: 'Jane Eyre', borrowedDaysAgo: 4 });
  await addBook(page, { title: 'Frankenstein', borrowedDaysAgo: 19 });
  await addBook(page, { title: 'Dracula', borrowedDaysAgo: 21 });
  await addBook(page, { title: 'The Turn of the Screw', borrowedDaysAgo: 16, loanDays: 14 });
  expect(await groupTone(page, 'Jane Eyre')).toBe('fresh');
  expect(await groupTone(page, 'Frankenstein')).toBe('soon');
  expect(await groupTone(page, 'Dracula')).toBe('urgent');
  // Overdue is the dead stage, open from the start so its ghost card shows.
  await expect(page.getByRole('button', { name: /Overdue/ })).toHaveAttribute('aria-expanded', 'true');
  expect(await groupTone(page, 'The Turn of the Screw')).toBe('dead');
  await expect(page.locator('.bone-home .bone-hero h1')).toHaveText('2 due this week');
  await expect(page.locator('.bone-home .bone-hero p')).toHaveText('Dracula: due today, Frankenstein: due in 2 days.');
});

test('the detail shows the due day, the trace, and saves it to the calendar', async ({ page }) => {
  await page.goto('/');
  await addBook(page, { title: 'Moby-Dick', library: 'Riverside branch', borrowedDaysAgo: 8, loanDays: 28 });
  await item(page, 'Moby-Dick').click();
  await expect(detail(page).getByRole('heading', { level: 1 })).toHaveText('Moby-Dick');
  await expect(detail(page).locator('.bone-meta')).toContainText('Riverside branch');
  const due = day(20);
  await expect(detail(page).locator('oss-lifespan time')).toHaveAttribute('datetime', due);
  await expect(detail(page).locator('oss-lifespan section')).toHaveAttribute('aria-label', /^Loan: due in 20 days/);
  // The trace total says "Due" too, never "Expires".
  await expect(detail(page).locator('oss-trace .total')).toContainText(/^Due /);
  const trace = detail(page).locator('oss-trace');
  if ((page.viewportSize()?.width ?? 0) < 900) await trace.getByRole('button', { name: /Why this date/ }).click();
  await expect(trace.locator('section.card')).toContainText('Loan period 28 days');

  const [download] = await Promise.all([page.waitForEvent('download'), detail(page).getByRole('button', { name: 'Add to calendar' }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.ics$/);
  const events = new ICAL.Component(ICAL.parse(readFileSync((await download.path()) ?? '', 'utf8'))).getAllSubcomponents('vevent');
  expect(events.map((e) => new ICAL.Event(e).startDate.toString().slice(0, 10))).toEqual([due]);
  expect(events.map((e) => new ICAL.Event(e).summary)).toEqual([expect.stringContaining('Moby-Dick')]);
});

test('Returned takes a returned book off the list, and Undo brings it back', async ({ page }) => {
  await page.goto('/');
  await addBook(page, { title: 'Jane Eyre', borrowedDaysAgo: 2 });
  await item(page, 'Jane Eyre').click();
  await page.getByRole('button', { name: 'Returned', exact: true }).filter({ visible: true }).first().click();
  await expect(page.locator('oss-toast .toast')).toContainText('Done with Jane Eyre');
  await expect(item(page, 'Jane Eyre')).toHaveCount(0);
  await page.locator('oss-toast .toast').getByRole('button', { name: 'Undo' }).click();
  await expect(item(page, 'Jane Eyre')).toHaveCount(1);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the tab bar is Items, Import and Backup around the Add pill, and Backup opens its screen', async ({ page }) => {
    await page.goto('/');
    await addBook(page, { title: 'Jane Eyre' });
    const bar = page.getByRole('navigation', { name: 'Tabs' });
    await expect(bar.getByRole('button')).toHaveText(['Items', 'Import', 'Backup']);
    await bar.getByRole('button', { name: 'Backup' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Backup' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download backup' })).toBeVisible();
  });

  test('a long Add label shows "Add", keeps its full name and never covers a tab', async ({ page }) => {
    await page.goto('/');
    await addBook(page, { title: 'Jane Eyre' });
    const pill = page.locator('oss-shell > oss-button[slot="primary"]:visible');
    await pill.evaluate((b) => {
      b.textContent = 'Add Smoke alarm battery';
    });
    await expect(page.getByRole('button', { name: 'Add Smoke alarm battery' })).toBeVisible();
    // The visible word is the short label (requirement 33), the full words stay the name.
    await expect(pill.locator('.short')).toBeVisible();
    await expect(pill.locator('.short')).toHaveText('Add');
    await expect(pill.locator('button')).toHaveAttribute('aria-label', 'Add Smoke alarm battery');
    const box = await pill.boundingBox();
    expect(box?.width).toBeLessThanOrEqual(160);
    const bar = page.getByRole('navigation', { name: 'Tabs' });
    for (const name of ['Items', 'Import', 'Backup']) {
      const tab = await bar.getByRole('button', { name }).boundingBox();
      if (!box || !tab) throw new Error('no box');
      expect(box.x + box.width <= tab.x || tab.x + tab.width <= box.x, `the pill covers the ${name} tab`).toBe(true);
    }
    // Import is reachable by a tap at its centre.
    await bar.getByRole('button', { name: 'Import' }).click();
    await expect(page.locator('oss-import dialog')).toBeVisible();
  });
});
