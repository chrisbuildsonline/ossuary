// Shared steps for the Library Lich end-to-end tests: days relative to today, the add sheet, and a page watch that
// fails on a console error or a request that leaves the machine.
import { type Page, expect } from '@playwright/test';

const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
/** True for data: and blob: URLs and for anything served from this machine. */
const isLocal = (url: string) => {
  const u = new URL(url);
  return u.protocol === 'data:' || u.protocol === 'blob:' || loopback.has(u.hostname);
};

/** The local day `offset` days from today, as the date input wants it. */
export function day(offset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface NewBook {
  title: string;
  library?: string;
  /** Days before today it was borrowed; today when left out. */
  borrowedDaysAgo?: number;
  loanDays?: number;
}

/** Opens the add sheet from whichever "Add book" button is on screen, fills it and saves. */
export async function addBook(page: Page, b: NewBook): Promise<void> {
  await page.getByRole('button', { name: 'Add book' }).filter({ visible: true }).first().click();
  const sheet = page.locator('oss-sheet dialog');
  await expect(sheet).toBeVisible();
  await sheet.getByLabel('Book', { exact: true }).fill(b.title);
  if (b.library) await sheet.getByLabel('Library', { exact: true }).fill(b.library);
  if (b.borrowedDaysAgo !== undefined) await sheet.getByLabel('Borrowed on').fill(day(-b.borrowedDaysAgo));
  if (b.loanDays !== undefined) await sheet.getByRole('spinbutton', { name: 'Loan (days)' }).fill(String(b.loanDays));
  await sheet.getByRole('button', { name: 'Save item' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.locator('oss-toast .toast')).toContainText(`Added ${b.title}`);
}

/** Collects console errors, page errors and requests that leave the machine (workers included) for one page. */
export function watch(page: Page): { check(): void } {
  const errors: string[] = [];
  const external: string[] = [];
  // The context sees the service worker's requests too.
  page.context().on('request', (r) => {
    if (!isLocal(r.url())) external.push(r.url());
  });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return {
    check() {
      expect(errors, 'console errors').toEqual([]);
      expect(external, 'requests that left the machine').toEqual([]);
    },
  };
}

/** The stage group (oss-list section) an item with this title sits in, by tone. */
export const groupTone = (page: Page, title: string) =>
  page.locator('oss-list section', { has: page.locator('oss-item', { hasText: title }) }).getAttribute('data-tone');
