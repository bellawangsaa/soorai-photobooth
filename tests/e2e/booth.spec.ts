import { test, expect, type Page, type Request } from '@playwright/test';

const BLOB_API = /^https:\/\/vercel\.com\/api\/blob\//;
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'PUT, OPTIONS',
  'access-control-allow-headers': '*',
};

/**
 * Mocks a successful Vercel Blob client upload: the token request to
 * /api/upload, then the PUT to the Blob API. Returns the captured PUT requests.
 */
async function mockUploadOk(page: Page): Promise<Request[]> {
  const puts: Request[] = [];
  await page.route('**/api/upload', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      // client.js reads `clientToken`; the store id is the 4th "_" segment.
      body: JSON.stringify({ clientToken: 'vercel_blob_client_teststore_dGVzdA==' }),
    }),
  );
  await page.route(BLOB_API, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    puts.push(req);
    // Hold the PUT briefly so the "Menyimpan…" screen is observable.
    await new Promise((r) => setTimeout(r, 1500));
    const pathname = new URL(req.url()).searchParams.get('pathname') ?? 'strips/x.jpg';
    const url = `https://teststore.public.blob.vercel-storage.com/${pathname}`;
    return route.fulfill({
      status: 200,
      headers: CORS,
      contentType: 'application/json',
      body: JSON.stringify({
        url,
        downloadUrl: `${url}?download=1`,
        pathname,
        contentType: 'image/jpeg',
        contentDisposition: 'inline',
      }),
    });
  });
  return puts;
}

async function mockUploadDown(page: Page) {
  await page.route('**/api/upload', (route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"down"}' }),
  );
}

async function submitName(page: Page, name = 'Raff') {
  await page.goto('/?key=test');
  const input = page.getByLabel('Nama kamu');
  await expect(input).toBeFocused({ timeout: 20_000 });
  await input.fill(name);
  await input.press('Enter');
  await expect(page.locator('[data-shoot-screen]')).toBeVisible({ timeout: 20_000 });
  // Set by the Shoot screen's effects, which also attach the Space listener.
  await expect(page.locator('body[data-tracking]')).toBeAttached();
  await waitForSpaceReady(page);
}

/** Space is ignored until the video has frames (or the camera definitely failed). */
async function waitForSpaceReady(page: Page) {
  await page.waitForFunction(
    () => {
      if (document.body.dataset.tracking === 'no-camera') return true;
      const v = document.querySelector('video');
      return !!v && v.readyState >= 2 && v.videoWidth > 0;
    },
    undefined,
    { timeout: 20_000 },
  );
}

test('home shows logo and name form', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('img', { name: /Beyond The Visual/ }).first()).toBeVisible();
  await expect(page.getByLabel('Nama kamu')).toBeVisible();
});

test('empty name shows inline validation', async ({ page }) => {
  await page.goto('/');
  const input = page.getByLabel('Nama kamu');
  await expect(input).toBeFocused({ timeout: 20_000 });
  await input.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'Tulis nama kamu dulu, ya.' })).toBeVisible();
  await expect(page.getByLabel('Nama kamu')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('[data-shoot-screen]')).toHaveCount(0);
});

test('logo never sits inside an animated or filtered layer', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByLabel('Nama kamu')).toBeVisible({ timeout: 20_000 });
  const logos = page.getByRole('img', { name: /Beyond The Visual/ });
  expect(await logos.count()).toBeGreaterThan(0);
  for (const logo of await logos.all()) {
    const offenders = await logo.evaluate((el) => {
      const bad: string[] = [];
      for (let n: Element | null = el; n; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.animationName !== 'none' || cs.filter !== 'none' || /crt/i.test(n.className.toString())) {
          bad.push(`${n.tagName}.${n.className} anim=${cs.animationName} filter=${cs.filter}`);
        }
      }
      return bad;
    });
    expect(offenders).toEqual([]);
  }
});

test('Escape on an idle Shoot screen returns to Name', async ({ page }) => {
  await submitName(page);
  await page.keyboard.press('Escape');
  const input = page.getByLabel('Nama kamu');
  await expect(input).toBeVisible();
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
  await expect(page.locator('[data-shoot-screen]')).toHaveCount(0);
});

test('idle Shoot screen returns to Name after 60 s', async ({ page }) => {
  await page.clock.install();
  await submitName(page);
  await page.clock.fastForward(59_000);
  await expect(page.locator('[data-shoot-screen]')).toBeVisible();
  await page.clock.fastForward(2_000);
  await expect(page.getByLabel('Nama kamu')).toBeVisible({ timeout: 5_000 });
});

test('booth key is stored and removed from the URL', async ({ page }) => {
  await page.goto('/?key=test');
  await expect(page.getByLabel('Nama kamu')).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => localStorage.getItem('booth-key'))).toBe('test');
});

test('tracking becomes ready with fake camera', async ({ page }) => {
  await submitName(page);
  await expect(page.locator('body[data-tracking="ready"]')).toBeAttached({ timeout: 20_000 });
});

test('no camera shows message @no-camera', async ({ page }) => {
  await submitName(page);
  await expect(page.locator('body[data-tracking="no-camera"]')).toBeAttached({ timeout: 20_000 });
  await expect(page.getByText('Kamera tidak bisa diakses')).toBeVisible();
});

test('no camera still completes the loop on Space @no-camera', async ({ page }) => {
  await mockUploadOk(page);
  await submitName(page);
  await expect(page.getByText('Kamera tidak bisa diakses')).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press('Space');
  await expect(page.locator('img[alt="QR"]')).toBeVisible({ timeout: 25_000 });
});

test('full loop online', async ({ page }) => {
  const puts = await mockUploadOk(page);
  await submitName(page);
  await page.keyboard.press('Space');

  await expect(page.locator('[data-slot-filled]')).toHaveCount(1, { timeout: 15_000 });
  // Shots are cropped to the 16:9 screen the guest saw.
  const aspect = await page
    .locator('[data-slot-filled] img')
    .first()
    .evaluate((img: HTMLImageElement) => img.naturalWidth / img.naturalHeight);
  expect(aspect).toBeCloseTo(16 / 9, 2);
  // A second Space mid-sequence must not start another run.
  await page.keyboard.press('Space');

  await expect(page.getByText('Menyimpan…')).toBeVisible({ timeout: 15_000 });
  const qr = page.locator('img[alt="QR"]');
  await expect(qr).toBeVisible({ timeout: 25_000 });
  // Measured after the CRT power-on (a scale animation) has settled.
  await expect.poll(async () => (await qr.boundingBox())?.width ?? 0, { timeout: 5_000 }).toBeGreaterThanOrEqual(280);
  await expect(page.getByRole('img', { name: /^(60|59) detik/ })).toBeVisible();

  // Exactly one strip was uploaded: a JPEG under 1 MB.
  expect(puts).toHaveLength(1);
  expect(new URL(puts[0].url()).searchParams.get('pathname')).toMatch(/^strips\/[A-Za-z0-9_-]{12}\.jpg$/);
  expect(puts[0].headers()['x-content-type']).toBe('image/jpeg');
  const body = puts[0].postDataBuffer()!;
  expect(body.subarray(0, 3).toString('hex')).toBe('ffd8ff');
  expect(body.length).toBeLessThan(1_000_000);

  // Space on the QR screen never starts a new sequence.
  await page.keyboard.press('Space');
  await page.waitForTimeout(500);
  await expect(page.locator('[data-shoot-screen]')).toHaveCount(0);
  expect(puts).toHaveLength(1);

  await page.getByRole('button', { name: 'Selesai' }).click();
  const input = page.getByLabel('Nama kamu');
  await expect(input).toBeVisible();
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
});

test('offline mode', async ({ page }) => {
  await mockUploadDown(page);
  await submitName(page);
  const download = page.waitForEvent('download', { timeout: 30_000 });
  await page.keyboard.press('Space');
  await expect(
    page.getByText('Internet lagi bermasalah. Foto layar ini, atau minta fotomu ke panitia dengan nama Raff'),
  ).toBeVisible({ timeout: 25_000 });
  expect((await download).suggestedFilename()).toMatch(/^raff_\d{8}-\d{6}\.jpg$/);
  await expect(page.locator('img[alt="QR"]')).toHaveCount(0);
  await expect(page.getByRole('status', { name: /menunggu diunggah/ })).toBeVisible();
});

test('timer returns to name', async ({ page }) => {
  await page.clock.install();
  await mockUploadOk(page);
  await submitName(page);
  await page.keyboard.press('Space');
  await expect(page.locator('img[alt="QR"]')).toBeVisible({ timeout: 25_000 });
  await page.clock.fastForward(61_000);
  await expect(page.getByLabel('Nama kamu')).toBeVisible({ timeout: 5_000 });
  await expect(page.locator('img[alt="QR"]')).toHaveCount(0);
});

test('hand model fails but the camera works: real photos via Space, no camera error (I1)', async ({ page }) => {
  await page.route('**/models/hand_landmarker.task', (route) => route.fulfill({ status: 404, body: '' }));
  await mockUploadOk(page);
  await submitName(page);
  await expect(page.locator('body[data-tracking="no-tracking"]')).toBeAttached({ timeout: 20_000 });
  await expect(page.getByText('Tekan spasi untuk foto')).toBeVisible();
  await expect(page.getByText('Kamera tidak bisa diakses')).toHaveCount(0);
  // The video keeps running.
  expect(await page.locator('video').evaluate((v: HTMLVideoElement) => !v.paused && v.srcObject !== null)).toBe(true);

  await page.keyboard.press('Space');
  await expect(page.locator('[data-slot-filled]')).toHaveCount(1, { timeout: 15_000 });
  // The shot is the fake camera's frame, not a flat Obsidian placeholder.
  const distinctColours = await page
    .locator('[data-slot-filled] img')
    .first()
    .evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 36;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, 64, 36);
      const d = ctx.getImageData(0, 0, 64, 36).data;
      const seen = new Set<string>();
      for (let i = 0; i < d.length; i += 4) seen.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`);
      return seen.size;
    });
  expect(distinctColours).toBeGreaterThan(4);
  await expect(page.locator('img[alt="QR"]')).toBeVisible({ timeout: 25_000 });
});

test('no booth key stored: operator KEY marker shows at load (I2)', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByLabel('Nama kamu')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-key-status="missing"]')).toBeVisible();
  await expect(page.locator('[data-key-status="missing"]')).toHaveText('KEY ✗');
});

test('rejected booth key: one token request, guest gets the offline path, KEY marker shows (I2)', async ({ page }) => {
  let tokenRequests = 0;
  await page.route('**/api/upload', (route) => {
    tokenRequests++;
    return route.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"Unauthorized"}' });
  });
  await submitName(page);
  await expect(page.locator('[data-key-status]')).toHaveCount(0);
  const download = page.waitForEvent('download', { timeout: 30_000 });
  await page.keyboard.press('Space');
  await expect(
    page.getByText('Internet lagi bermasalah. Foto layar ini, atau minta fotomu ke panitia dengan nama Raff'),
  ).toBeVisible({ timeout: 25_000 });
  expect((await download).suggestedFilename()).toMatch(/^raff_\d{8}-\d{6}\.jpg$/);
  await expect(page.locator('[data-key-status="rejected"]')).toBeVisible();
  // No retries on a 401 (the queue was empty at load, so this is the save alone).
  expect(tokenRequests).toBe(1);
  // The persistent name -> id log has the queued strip.
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem('booth-strip-log') ?? '[]'));
  expect(log).toEqual([expect.objectContaining({ name: 'Raff', status: 'queued' })]);
});

