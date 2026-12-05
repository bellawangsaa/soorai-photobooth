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

test('space runs three shots', async ({ page }) => {
  await page.goto('/dev/shoot');
  await expect(page.locator('[data-shoot-screen]')).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press('Space');
  await expect(page.locator('[data-slot-filled]')).toHaveCount(1, { timeout: 15_000 });
  // A second Space mid-sequence must not start another run.
  await page.keyboard.press('Space');
  await expect(page.locator('[data-slot-filled]')).toHaveCount(3, { timeout: 15_000 });
  await page.waitForTimeout(4500);
  await expect(page.locator('[data-slot-filled]')).toHaveCount(3);
  await expect(page.locator('[data-shot-count]')).toHaveAttribute('data-shot-count', '3');
  // Shots are cropped to the 16:9 screen the guest saw.
  const aspect = await page
    .locator('[data-slot-filled] img')
    .first()
    .evaluate((img: HTMLImageElement) => img.naturalWidth / img.naturalHeight);
  expect(aspect).toBeCloseTo(16 / 9, 2);
});

test('shoot screen without camera still captures on Space @no-camera', async ({ page }) => {
  await page.goto('/dev/shoot');
  await expect(page.getByText('Kamera tidak bisa diakses')).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press('Space');
  await expect(page.locator('[data-slot-filled]')).toHaveCount(3, { timeout: 15_000 });
});

test('compose produces jpeg under 1MB', async ({ page }) => {
  await page.goto('/dev/strip');
  const img = page.locator('img[data-strip]');
  await expect(img).toBeVisible({ timeout: 20_000 });
  expect(await img.getAttribute('data-type')).toBe('image/jpeg');
  expect(Number(await img.getAttribute('data-size'))).toBeLessThan(1_000_000);
  // Full-resolution strip for visual review.
  const dataUrl = await img.evaluate(async (el: HTMLImageElement) => {
    const b = await (await fetch(el.src)).blob();
    return await new Promise<string>((res) => {
      const r = new FileReader();
      r.onload = () => res(r.result as string);
      r.readAsDataURL(b);
    });
  });
  const fs = await import('node:fs');
  fs.mkdirSync('/private/tmp/claude-501/s/859323016126/scratchpad', { recursive: true });
  fs.writeFileSync('/private/tmp/claude-501/s/859323016126/scratchpad/strip.png', Buffer.from(dataUrl.split(',')[1], 'base64'));
});
