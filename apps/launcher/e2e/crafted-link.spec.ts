// A link from anywhere can only prefill the summon form: summon.html?name=...&raise=1 never starts the ritual or writes
// to the visitor's storage by itself. Only the launcher's own "Raise it" in this tab asks for a raise.
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { type Browser, type Page, expect, test } from '@playwright/test';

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


// ---- shared links (summon-an-app, requirement 35) ---------------------------------------------------------------------------
// "Copy share link" puts summon.html#spec=<payload> on the clipboard. Opening such a link fills the form and says so, and does
// nothing else until the visitor presses "Raise it": no ritual, no saved app, no IndexedDB database.

const SAMPLE = 'Shared with you:';

/** Raises the default Passport app on `page`, presses "Copy share link" and returns what landed on the clipboard. */
async function copiedLink(page: Page): Promise<string> {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/summon.html');
  await page.getByRole('button', { name: 'Raise it' }).click();
  await expect(page.locator('.frame')).toHaveAttribute('data-state', 'running', { timeout: 15_000 });
  await page.getByRole('button', { name: 'Copy share link' }).click();
  await expect(page.getByText('Link copied')).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
}

/** A fresh visitor: no storage at all, as a person who got the link would have. */
async function newVisitor(browser: Browser, baseURL: string | undefined): Promise<Page> {
  return (await browser.newContext({ baseURL })).newPage();
}

const payloadOf = (link: string): string => link.slice(link.indexOf('#spec=') + '#spec='.length);
const readSpec = (payload: string): Record<string, unknown> => JSON.parse(inflateRawSync(Buffer.from(payload.slice(2), 'base64url')).toString());
const writePayload = (spec: Record<string, unknown>): string => `z.${deflateRawSync(Buffer.from(JSON.stringify(spec))).toString('base64url')}`;

test('"Copy share link" appears after a raise, and the copied link is an absolute summon.html#spec= address', async ({ page }) => {
  await page.goto('/summon.html');
  await expect(page.getByRole('button', { name: 'Copy share link' })).toBeHidden();
  const link = await copiedLink(page);
  expect(link).toMatch(/^https?:\/\/[^#]+\/summon\.html#spec=z\.[A-Za-z0-9_-]+$/);
  await expect(page.getByRole('link', { name: 'Open in its own tab' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy share link' })).toBeVisible();
});

test('a copied link opens in a fresh browser, fills the form and raises only on the click', async ({ page, browser, baseURL }) => {
  const link = await copiedLink(page);
  const visitor = await newVisitor(browser, baseURL);
  await visitor.goto(link);
  await expect(visitor.getByLabel('What expires?')).toHaveValue('Passport');
  await expect(visitor.getByText(`${SAMPLE} Passport. Press Raise it to make it on this device.`)).toBeVisible();
  expect(new URL(visitor.url()).hash).toBe('');
  await visitor.waitForTimeout(1500);
  await expect(visitor.locator('.frame')).not.toHaveAttribute('data-state', 'running');
  await visitor.getByRole('button', { name: 'Raise it' }).click();
  await expect(visitor.locator('.frame')).toHaveAttribute('data-state', 'running', { timeout: 15_000 });
  await visitor.context().close();
});

test('a hand-made #spec link fills the form, raises nothing and writes nothing until "Raise it"', async ({ page, browser, baseURL }) => {
  const spec = readSpec(payloadOf(await copiedLink(page)));
  const crafted = writePayload({ ...spec, name: 'Crafted thing' });
  const visitor = await newVisitor(browser, baseURL);
  await visitor.goto(`/summon.html?raise=1#spec=${crafted}`);
  await expect(visitor.getByLabel('What expires?')).toHaveValue('Crafted thing');
  await expect(visitor.getByText(`${SAMPLE} Crafted thing. Press Raise it to make it on this device.`)).toBeVisible();
  await visitor.waitForTimeout(1500);
  await expect(visitor.locator('.frame')).not.toHaveAttribute('data-state', 'running');
  expect(await visitor.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ossuary:summoned:')))).toEqual([]);
  expect(await visitor.evaluate(() => Object.keys(sessionStorage))).toEqual([]);
  expect(await visitor.evaluate(async () => (await indexedDB.databases()).length)).toBe(0);
  expect(new URL(visitor.url()).hash).toBe('');
  // Only the click raises, and then the app is saved on this device.
  await visitor.getByRole('button', { name: 'Raise it' }).click();
  await expect(visitor.locator('.frame')).toHaveAttribute('data-state', 'running', { timeout: 15_000 });
  expect(await visitor.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ossuary:summoned:')))).toEqual([
    'ossuary:summoned:crafted-thing',
  ]);
  await visitor.context().close();
});

test('an app that is already saved is offered "Open it" and is not replaced until "Raise it"', async ({ page }) => {
  const link = await copiedLink(page);
  // A link that differs only in its hash is a same-page jump, so leave the page first: the link must load the page afresh.
  await page.goto('about:blank');
  await page.goto(link);
  await expect(page.getByText(`${SAMPLE} Passport. It is already raised on this device.`)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open it' })).toHaveAttribute('href', 'summoned.html?app=passport');
  await page.waitForTimeout(1500);
  await expect(page.locator('.frame')).not.toHaveAttribute('data-state', 'running');
});

test('a link that does not decode shows the plain form and drops the hash', async ({ page }) => {
  await page.goto('/summon.html#spec=z.garbage');
  await expect(page.getByLabel('What expires?')).toHaveValue('Passport');
  await expect(page.getByText(SAMPLE)).toHaveCount(0);
  expect(new URL(page.url()).hash).toBe('');
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ossuary:summoned:')))).toEqual([]);
});
