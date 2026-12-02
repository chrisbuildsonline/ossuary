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
    await addPurchase(page, { name, bought: day(-45) });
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

  test(`return wording at ${width} px: while the return window is open the sheet says "Return it"`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const g = guard(page);
    await page.goto('/');
    // Bought 20 days ago with the default 30-day window: ten days are left.
    await addPurchase(page, { name, bought: day(-20) });
    await page.locator('oss-item', { hasText: name }).click();
    const detail = page.locator('.ww-detail');
    await expect(detail.getByRole('heading', { level: 1 })).toHaveText(name);
    let downloads = 0;
    page.on('download', () => downloads++);
    await detail.getByRole('button', { name: 'Claim reminder' }).click();
    const sheet = page.getByRole('dialog', { name: 'Return it' });
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText(`I would like to return my ${name}, bought at Corner shop on `);
    await expect(sheet).toContainText('within the return window ending ');
    await expect(sheet).toContainText('Please let me know how to send it back and how I will be refunded.');
    await expect(sheet).not.toContainText('warranty claim');
    const href = (await sheet.getByRole('link', { name: 'Email' }).getAttribute('href')) ?? '';
    expect(decodeURIComponent(/subject=([^&]*)/.exec(href)?.[1] ?? '')).toBe(`Return request: ${name}`);
    expect(downloads).toBe(0);
    await settle(page);
    await checkAxe(page);
    g.check();
  });

  test.describe('first visit', () => {
    // A real first visit (no "visited" mark from the shared storage state), so the samples, the swing among them, are added.
    test.use({ storageState: { cookies: [], origins: [] } });

    test(`recall request at ${width} px: the Harkla sensory swing sample asks for the remedy the notice states`, async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.setViewportSize({ width, height: 844 });
      const g = guard(page);
      // The first visit adds the samples: the swing was bought 45 days ago, so its return window is closed, and it matches
      // CPSC recall 27060 (remedy "Repair" once data:wraith has rebuilt recalls.json).
      await page.goto('/');
      const swing = 'Harkla sensory swing';
      // By the card's link name, which carries the item name at both widths (a phone row draws it differently).
      await page.locator('oss-item', { hasText: swing }).first().click();
      const detail = page.locator('.ww-detail');
      await expect(detail.getByRole('heading', { level: 1 })).toHaveText(swing);
      await expect(detail.locator('oss-banner').getByRole('status')).toContainText('CPSC 27060');
      let downloads = 0;
      page.on('download', () => downloads++);
      const opener = detail.getByRole('button', { name: 'Claim reminder' });
      await opener.click();
      const sheet = page.getByRole('dialog', { name: 'Recall remedy request' });
      await expect(sheet).toBeVisible();
      await expect(sheet).toContainText(`My ${swing}, bought at Online marketplace on `);
      await expect(sheet).toContainText('may be covered by CPSC recall 27060: Harkla Recalls Children’s Sensory Swings');
      await expect(sheet).toContainText('Notice: https://www.cpsc.gov/Recalls/2027/Harkla-Recalls-Childrens-Sensory-Swings');
      await expect(sheet).toContainText('Please provide the remedy the notice states: a repair.');
      await expect(sheet).toContainText('I can provide my receipt.');
      await expect(sheet).not.toContainText('attached');
      expect(downloads).toBe(0);
      await settle(page);
      await checkAxe(page);

      // Copy and Email carry the same message, and the subject names the request.
      await sheet.getByRole('button', { name: 'Copy' }).click();
      await expect(sheet.getByRole('status')).toHaveText('Copied');
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(copied).toContain('CPSC recall 27060');
      const href = (await sheet.getByRole('link', { name: 'Email' }).getAttribute('href')) ?? '';
      const m = /^mailto:\?subject=([^&]*)&body=([^&]*)$/.exec(href);
      expect(decodeURIComponent(m?.[1] ?? '')).toBe(`Recall remedy request: ${swing}`);
      expect(decodeURIComponent(m?.[2] ?? '')).toBe(copied);

      // Only "Add to calendar" saves a file, and it is still the warranty reminder.
      expect(downloads).toBe(0);
      const [file] = await Promise.all([page.waitForEvent('download'), sheet.getByRole('button', { name: 'Add to calendar' }).click()]);
      expect(file.suggestedFilename()).toBe('warranty-wraith-claim.ics');
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
      await expect(opener).toBeFocused();
      g.check();
    });
  });
}
