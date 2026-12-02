// Playwright helpers for the gutter (DESIGN.md section 5): let sample items die overnight, then find and freeze the
// one-shot death so a screenshot shows a chosen moment. Generic (no app words) and only for tests.
import { type Locator, type Page, expect, test } from '@playwright/test';
import { WIDTHS, settle } from './a11y';

/** A fixed morning to open the first visit on; the apps read the clock only through Date. */
export const FIRST_MORNING = new Date('2026-11-17T09:30:00');
const DAY = 24 * 60 * 60 * 1000;

/** Cards (or rows) marked as dying by the list. */
export const dyingItems = (page: Page): Locator => page.locator('oss-item[dying]');

/**
 * A real first visit on FIRST_MORNING (sample items, crypt), then the same browser opens the app `days` later, as if
 * the app had been closed overnight. Resolves once the list has drawn after the reopen.
 */
export async function reopenLater(page: Page, days: number): Promise<void> {
  await page.clock.setFixedTime(FIRST_MORNING);
  await page.goto('/');
  await expect(page.locator('oss-item').first()).toBeVisible();
  // The list has written down what it showed, so the reopen can tell who died since.
  await page.waitForFunction(() => Object.keys(localStorage).some((k) => k.endsWith(':seen')));
  await page.clock.setFixedTime(new Date(FIRST_MORNING.getTime() + days * DAY));
  await page.reload();
  await expect(page.locator('oss-item').first()).toBeVisible();
}

/** Names of the gutter animations running in the page and its open shadow roots. */
export function gutterAnimations(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const roots: (Document | ShadowRoot)[] = [document];
    for (let i = 0; i < roots.length; i++) roots[i]?.querySelectorAll('*').forEach((e) => e.shadowRoot && roots.push(e.shadowRoot));
    return roots.flatMap((r) => r.getAnimations().filter((a): a is CSSAnimation => a instanceof CSSAnimation && a.animationName.startsWith('gutter-')).map((a) => a.animationName));
  });
}

/** Pauses every gutter animation at `ms` after it started (delays included), so a screenshot shows that moment. */
export function freezeGutter(page: Page, ms: number): Promise<void> {
  return page.evaluate((at) => {
    const roots: (Document | ShadowRoot)[] = [document];
    for (let i = 0; i < roots.length; i++) roots[i]?.querySelectorAll('*').forEach((e) => e.shadowRoot && roots.push(e.shadowRoot));
    for (const r of roots) {
      for (const a of r.getAnimations()) {
        if (!(a instanceof CSSAnimation) || !a.animationName.startsWith('gutter-')) continue;
        a.pause();
        a.currentTime = at;
      }
    }
  }, ms);
}

/** Screenshot of a card with room above it for the rising wisp. */
export async function shootCard(page: Page, item: Locator, path: string): Promise<void> {
  const box = await item.boundingBox();
  if (!box) throw new Error('the dying card is not on screen');
  const viewport = page.viewportSize() ?? { width: 1280, height: 800 };
  const x = Math.max(0, box.x - 24);
  const y = Math.max(0, box.y - 96);
  await page.screenshot({ path, clip: { x, y, width: Math.min(viewport.width - x, box.width + 48), height: box.height + 96 + 24 } });
}

const local = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Console errors, page errors and requests that leave the machine (workers included) for one page. */
function watch(page: Page): { errors: string[]; external: string[] } {
  const seen = { errors: [] as string[], external: [] as string[] };
  page.context().on('request', (r) => {
    const u = new URL(r.url());
    if (!['data:', 'blob:'].includes(u.protocol) && !local.has(u.hostname)) seen.external.push(r.url());
  });
  page.on('console', (m) => {
    if (m.type() === 'error') seen.errors.push(m.text());
  });
  page.on('pageerror', (e) => seen.errors.push(e.message));
  return seen;
}

/**
 * The gutter end to end for one app, at the desktop and the phone width: sample items that die while the app is closed
 * gutter out once on the next open (screenshots at three moments and at rest into `shots`), never again on a reload,
 * and not at all under reduced motion, where the ghost card is drawn straight away. `days` must kill at least one
 * sample that was alive on the first visit.
 */
export function gutterSpecs(app: string, days: number, shots: string): void {
  // A real first visit: no "visited" mark from the shared storage state, so the samples are seeded.
  test.use({ storageState: { cookies: [], origins: [] } });
  const deadToggle = (page: Page) => page.locator('oss-list section[data-tone="dead"] .toggle');

  for (const width of WIDTHS) {
    test.describe(`at ${width} px`, () => {
      test.use({ viewport: { width, height: width < 900 ? 844 : 800 } });

      test(`an item that died overnight gutters out once on the next open, at ${width}`, async ({ page }) => {
        const seen = watch(page);
        await reopenLater(page, days);
        const dying = dyingItems(page).first();
        await expect(dying).toBeVisible();
        await expect(dying.locator('a.gutter.ghost')).toHaveCount(1);
        await expect(dying.locator('oss-decay[gutter]')).toHaveCount(1);
        // The dead group opens by itself, so the death is seen.
        await expect(deadToggle(page)).toHaveAttribute('aria-expanded', 'true');
        expect(await gutterAnimations(page)).toContain(width < 900 ? 'gutter-bar' : 'gutter-drain');
        // Below the fold it waits on its first frame; once it is on screen it plays.
        const below = await dying.evaluate((e) => e.getBoundingClientRect().top > innerHeight - 96);
        if (below) await expect(dying.locator('a.gutter.held')).toHaveCount(1);
        await dying.evaluate((e) => e.scrollIntoView({ block: 'center' }));
        await expect(dying.locator('a.gutter.held')).toHaveCount(0);
        for (const ms of [300, 900, 1500, 60_000]) {
          await freezeGutter(page, ms);
          await shootCard(page, dying, `${shots}${app}-gutter-${width}-${ms === 60_000 ? 'end' : `${ms}ms`}.png`);
        }
        await settle(page);
        // At rest it is the still ghost card: the motif grey and faded, and on desktop a dashed --text-3 outline round a faint wash (no slab).
        expect(await dying.locator('oss-decay').evaluate((d) => [getComputedStyle(d).opacity, getComputedStyle(d).filter])).toEqual(['0.55', 'grayscale(1)']);
        if (width >= 900) {
          const [style, background] = await dying.locator('a').evaluate((a) => [getComputedStyle(a).borderTopStyle, getComputedStyle(a).backgroundColor]);
          expect(style).toBe('dashed');
          const alpha = Number(/([\d.]+)\)$/.exec(background ?? '')?.[1]);
          expect(alpha).toBeGreaterThan(0);
          expect(alpha).toBeLessThanOrEqual(0.1);
        }

        // Once per crossing: a reload of the same dead item stays still.
        await page.reload();
        await expect(page.locator('oss-item').first()).toBeVisible();
        await expect(dyingItems(page)).toHaveCount(0);
        expect(await gutterAnimations(page)).toEqual([]);
        expect(seen.errors, 'console errors').toEqual([]);
        expect(seen.external, 'requests that left the machine').toEqual([]);
      });

      test(`under reduced motion the item that died is a ghost straight away, with no gutter, at ${width}`, async ({ page }) => {
        const seen = watch(page);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await reopenLater(page, days);
        await expect(deadToggle(page)).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator('a.ghost').first()).toBeVisible();
        await expect(dyingItems(page)).toHaveCount(0);
        await expect(page.locator('a.gutter')).toHaveCount(0);
        await expect(page.locator('oss-decay[gutter]')).toHaveCount(0);
        expect(await gutterAnimations(page)).toEqual([]);
        await page.screenshot({ path: `${shots}${app}-reduced-${width}.png` });
        expect(seen.errors, 'console errors').toEqual([]);
        expect(seen.external, 'requests that left the machine').toEqual([]);
      });
    });
  }
}
