// The claim sheet (claim-reminder requirement 5): "Claim reminder" on a purchase shows the written claim as text, with
// Copy, Email and Add to calendar; Escape and Close give focus back to the button. At 1280 and 390 px, in the crypt.
import { WIDTHS, checkAxe, settle } from '@ossuary/core/testing/a11y';
import { expect, test } from '@playwright/test';
import { guard } from './guard';
import { addPurchase, day } from './purchases';

const name = 'Acme kettle';

for (const width of WIDTHS) {
  test(`claim sheet at ${width} px: the written claim, Copy, Email, Add to calendar, and focus back on close`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize({ width, height: 844 });
    const g = guard(page);
    await page.goto('/');
    await addPurchase(page, { name, bought: day(-20) });
    await page.locator('oss-item', { hasText: name }).click();
    const detail = page.locator('.ww-detail');
    await expect(detail.getByRole('heading', { level: 1 })).toHaveText(name);

    // Open: nothing is downloaded yet; the message is on screen as text.
    let downloads = 0;
    page.on('download', () => downloads++);
    const opener = detail.getByRole('button', { name: 'Claim reminder' });
    await opener.click();
    const sheet = page.getByRole('dialog', { name: 'Claim reminder' });
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText(`I would like to make a warranty claim for my ${name}, bought at Corner shop on `);
    await expect(sheet).toContainText('I can provide my receipt.');
    await expect(sheet).not.toContainText('attached');
    expect(downloads).toBe(0);
    await settle(page);
    await checkAxe(page);

    // Copy: the clipboard holds the message and the sheet says so in words.
    await sheet.getByRole('button', { name: 'Copy' }).click();
    await expect(sheet.getByRole('status')).toHaveText('Copied');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain(`warranty claim for my ${name}`);
    expect(copied).toContain('I can provide my receipt.');

    // Email: a real link with the subject and the message, both encoded.
    const href = (await sheet.getByRole('link', { name: 'Email' }).getAttribute('href')) ?? '';
    const m = /^mailto:\?subject=([^&]*)&body=([^&]*)$/.exec(href);
    expect(m).not.toBeNull();
    expect(decodeURIComponent(m?.[1] ?? '')).toBe(`Warranty claim: ${name}`);
    expect(decodeURIComponent(m?.[2] ?? '')).toBe(copied);

    // Add to calendar: the claim file, a toast, and the sheet stays open.
    const [file] = await Promise.all([page.waitForEvent('download'), sheet.getByRole('button', { name: 'Add to calendar' }).click()]);
    expect(file.suggestedFilename()).toBe('warranty-wraith-claim.ics');
    await expect(page.locator('oss-toast .toast')).toContainText('Claim reminder saved');
    await expect(sheet).toBeVisible();

    // Escape closes and focus is back on the button; so does Close.
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(opener).toBeFocused();
    await opener.click();
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: 'Close' }).click();
    await expect(sheet).toBeHidden();
    await expect(opener).toBeFocused();
    g.check();
  });
}
