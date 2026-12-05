import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

test('expired strip page shows message without horizontal scroll', async ({ page }) => {
  // A malformed id resolves to "not found" without touching Blob.
  await page.goto('/p/expired-id');
  await expect(page.getByText('Foto sudah kedaluwarsa')).toBeVisible();
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(390);
});
