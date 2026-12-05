import { test, expect } from '@playwright/test';

test('home shows logo', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('img', { name: /Beyond The Visual/ })).toBeVisible();
});
