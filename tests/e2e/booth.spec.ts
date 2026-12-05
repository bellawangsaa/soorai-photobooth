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

test('compose produces jpeg under 1MB', async ({ page }, testInfo) => {
  await page.goto('/dev/strip');
  const img = page.locator('img[data-strip]');
  await expect(img).toBeVisible({ timeout: 20_000 });
  expect(await img.getAttribute('data-type')).toBe('image/jpeg');
  expect(Number(await img.getAttribute('data-size'))).toBeLessThan(1_000_000);
  // Full-resolution strip for visual review.
  const b64 = await img.evaluate(async (el: HTMLImageElement) => {
    const b = await (await fetch(el.src)).blob();
    return await new Promise<string>((res) => {
      const r = new FileReader();
      r.onload = () => res((r.result as string).split(',')[1]);
      r.readAsDataURL(b);
    });
  });
  const out = testInfo.outputPath('strip.jpg');
  const fs = await import('node:fs');
  fs.writeFileSync(out, Buffer.from(b64, 'base64'));
  await testInfo.attach('strip.jpg', { path: out, contentType: 'image/jpeg' });
});

async function noisyStripSize(page: import('@playwright/test').Page, mode: string) {
  await page.goto(`/dev/strip?noise=${mode}`);
  const img = page.locator('img[data-strip]');
  await expect(img).toBeVisible({ timeout: 30_000 });
  expect(await img.getAttribute('data-type')).toBe('image/jpeg');
  return Number(await img.getAttribute('data-size'));
}

test('sensor-noise frames still compose under 1MB', async ({ page }) => {
  const size = await noisyStripSize(page, 'sensor');
  console.log(`sensor-noise strip bytes: ${size}`);
  expect(size).toBeLessThan(1_000_000);
});

test('pure white-noise frames: size is measured, not bounded', async ({ page }) => {
  // Unrealistic upper bound for JPEG 0.85; reported only (spec fixes quality at 0.85).
  const size = await noisyStripSize(page, 'full');
  console.log(`white-noise strip bytes: ${size}`);
  expect(size).toBeGreaterThan(0);
});
