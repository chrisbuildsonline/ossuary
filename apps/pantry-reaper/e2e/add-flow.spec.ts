// F25: Add food opens the add sheet on the search, one baseline for the date jump, a plain CSV imports,
// and the phone import keeps every word on screen.
import { type Locator, type Page, expect, test } from '@playwright/test';
import { watchPage } from './guard';

const sizes = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

/** True when the element's text is not cut off and the box sits inside the viewport. */
async function fits(el: Locator): Promise<boolean> {
  return el.evaluate((node) => {
    const r = node.getBoundingClientRect();
    return node.scrollWidth <= node.clientWidth + 1 && r.left >= 0 && r.right <= window.innerWidth + 0.5;
  });
}

const settle = (page: Page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 400))));

for (const size of sizes) {
  const phone = size.width < 900;

  test(`Add food opens the add sheet with the search inside, ${size.width}`, async ({ page }) => {
    const guard = watchPage(page);
    await page.setViewportSize(size);
    await page.goto('/');

    // Empty kitchen: the empty state's button opens the same sheet, with common foods before a word is typed.
    await page.locator('oss-empty').getByRole('button').first().click();
    const adder = page.locator('pr-add-food dialog');
    await expect(adder).toBeVisible();
    await expect(adder.getByRole('heading', { name: 'Add food' })).toBeVisible();
    const search = adder.getByRole('combobox', { name: 'Search foods' });
    await expect(search).toBeFocused();
    await expect(adder.getByRole('option')).toHaveCount(8);
    await settle(page);
    await page.screenshot({ path: `test-results/f25-add-common-${size.width}.png` });
    await adder.getByRole('option', { name: /^Eggs/ }).click();
    const sheet = page.locator('oss-sheet dialog');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('textbox', { name: 'Food' })).toHaveValue('Eggs, in shell');
    await sheet.getByRole('button', { name: 'Save item' }).click();
    await expect(page.locator('oss-item', { hasText: 'Eggs' })).toBeVisible();

    // With food in the kitchen, the primary pill opens it too; typing narrows the list and Enter picks.
    await page.locator('oss-shell').getByRole('button', { name: 'Add food' }).click();
    await expect(adder).toBeVisible();
    await expect(search).toBeFocused();
    await search.fill('yogh');
    await expect(adder.getByText('No food matches')).toBeVisible();
    await search.fill('yogurt');
    await expect(adder.getByRole('option').first()).toContainText('Yogurt');
    await settle(page);
    await page.screenshot({ path: `test-results/f25-add-typed-${size.width}.png` });
    await search.press('Enter');
    await expect(adder).toBeHidden();
    await expect(sheet.getByRole('textbox', { name: 'Food' })).toHaveValue('Yogurt');
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();

    guard.check();
    expect(guard.errors).toEqual([]);
  });

  test(`the toast jump and the trace base share one baseline, ${size.width}`, async ({ page }) => {
    const guard = watchPage(page);
    await page.setViewportSize(size);
    await page.goto('/');
    await page.locator('oss-empty').getByRole('button').first().click();
    const adder = page.locator('pr-add-food dialog');
    await adder.getByRole('combobox', { name: 'Search foods' }).fill('yogurt');
    await adder.getByRole('combobox', { name: 'Search foods' }).press('Enter');
    await page.locator('oss-sheet dialog').getByRole('button', { name: 'Save item' }).click();
    await page.locator('oss-item', { hasText: 'Yogurt' }).click();

    const trace = page.locator('.pr-detail oss-trace');
    const baseDays = async () => {
      if (phone) await trace.getByRole('button', { name: 'Why this date?' }).click();
      const line = trace.locator('li').first();
      await expect(line).toContainText('Base: Storage is');
      const days = Number(/(\d+) days?$/.exec((await line.textContent()) ?? '')?.[1]);
      if (phone) await page.keyboard.press('Escape');
      return days;
    };
    const fridge = await baseDays();
    await page.locator('pr-storage-switch').getByRole('radio', { name: 'Freezer' }).click();
    await expect(page.locator('oss-toast .toast')).toContainText('Moved to freezer');
    const freezer = await baseDays();
    await expect(page.locator('oss-toast .toast')).toContainText(`Moved to freezer: +${freezer - fridge} days`);
    if (phone) await trace.getByRole('button', { name: 'Why this date?' }).click();
    await expect(trace.locator('li')).toHaveCount(1);
    await expect(trace.locator('.total')).toContainText(`= ${freezer} days`);
    await settle(page);
    await page.screenshot({ path: `test-results/f25-trace-${size.width}.png` });

    guard.check();
    expect(guard.errors).toEqual([]);
  });

  test(`a plain name,date CSV imports, and the import keeps every word on screen, ${size.width}`, async ({ page }) => {
    const guard = watchPage(page);
    await page.setViewportSize(size);
    await page.goto('/');
    await page.locator('oss-shell').getByRole('button', { name: 'Import' }).first().click();
    const dialog = page.locator('oss-import dialog');
    await expect(dialog).toBeVisible();
    for (const label of ['Paste CSV', 'Upload file', 'Restore backup']) expect(await fits(dialog.getByRole('radio', { name: label }))).toBe(true);
    await settle(page);
    await page.screenshot({ path: `test-results/f25-import-source-${size.width}.png` });

    // A file it cannot read: the alert wraps instead of running off a phone screen.
    await dialog.getByRole('textbox').fill('name,date\n"Yogurt,2026-11-15\n');
    const alert = dialog.getByRole('alert');
    await expect(alert).toBeVisible();
    expect(await fits(alert)).toBe(true);
    await settle(page);
    await page.screenshot({ path: `test-results/f25-import-alert-${size.width}.png` });
    await alert.getByRole('button', { name: 'Try again' }).click();

    const today = new Date();
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    await dialog.getByRole('textbox').fill(`item,date\nYogurt,${iso(today)}\nBananas,${iso(today)}\nA very long name for a food nobody has ever heard of,${iso(today)}\n`);
    await expect(dialog.locator('.summary')).toHaveText('2 items ready, 1 skipped');
    if (phone) await dialog.getByRole('button', { name: 'Next' }).click();
    await expect(dialog.locator('.map select').first()).toHaveValue('name');
    await expect(dialog.locator('.map select').nth(1)).toHaveValue('bought');
    // A select never scrolls, so measure the chosen option's words against the room left of the chevron.
    for (const select of await dialog.locator('.map select').all()) {
      const room = await select.evaluate((node: HTMLSelectElement) => {
        const style = getComputedStyle(node);
        const ctx = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D;
        ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        const text = node.selectedOptions[0]?.textContent ?? '';
        return node.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight) - ctx.measureText(text).width;
      });
      expect(room).toBeGreaterThanOrEqual(0);
    }
    const reason = dialog.locator('.skipped .reason');
    await expect(reason).toContainText('No USDA FoodKeeper food matches');
    expect(await fits(reason)).toBe(true);
    await reason.scrollIntoViewIfNeeded();
    await settle(page);
    await page.screenshot({ path: `test-results/f25-import-preview-${size.width}.png` });
    if (phone) await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Import 2 items' }).click();
    await expect(dialog).toBeHidden();
    const list = page.locator('oss-list');
    await expect(list.locator('oss-item', { hasText: 'Yogurt' })).toBeVisible();
    await expect(list.locator('oss-item', { hasText: 'Bananas' })).toBeVisible();

    guard.check();
    expect(guard.errors).toEqual([]);
  });
}
