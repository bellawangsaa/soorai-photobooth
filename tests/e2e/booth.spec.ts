import { test, expect } from '@playwright/test';

test('home shows logo', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('img', { name: /Beyond The Visual/ })).toBeVisible();
});

test('tracking becomes ready with fake camera', async ({ page }) => {
  await page.goto('/dev/tracking');
  await expect(page.locator('body[data-tracking="ready"]')).toBeAttached({ timeout: 20_000 });
});

test('no camera shows message @no-camera', async ({ page }) => {
  await page.goto('/dev/tracking');
  await expect(page.locator('body[data-tracking="no-camera"]')).toBeAttached({ timeout: 20_000 });
  await expect(page.getByText('Kamera tidak bisa diakses')).toBeVisible();
});
