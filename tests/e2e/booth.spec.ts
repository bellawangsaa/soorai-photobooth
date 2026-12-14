import { test, expect, type Download, type Page, type Request } from '@playwright/test';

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

/** Cover → Mulai → Shoot screen with the camera running. */
async function openBooth(page: Page) {
  await page.goto('/?key=test');
  await page.getByRole('button', { name: 'Mulai', exact: true }).click({ timeout: 20_000 });
  await expect(page.locator('[data-shoot-screen]')).toBeVisible({ timeout: 20_000 });
  // Set by the Shoot screen's effects, which also attach the Space listener.
  await expect(page.locator('body[data-tracking]')).toBeAttached();
  await waitForSpaceReady(page);
}

/** Offline screen names the strip by its short code, and the local download carries the same code. */
async function expectOfflineCodeMatches(page: Page, download: Promise<Download>) {
  const text = page.getByText(/^Internet lagi bermasalah\. Foto layar ini, atau minta fotomu ke panitia dengan kode [A-Za-z0-9_-]{6}$/);
  await expect(text).toBeVisible({ timeout: 25_000 });
  const code = (await text.textContent())!.trim().slice(-6);
  const file = (await download).suggestedFilename();
  expect(file).toMatch(/^strip_\d{8}-\d{6}_[A-Za-z0-9_-]{6}\.jpg$/);
  expect(file.endsWith(`_${code}.jpg`)).toBe(true);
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

/** Records every camera stream the page opens, so tests can check the camera is off. */
async function trackCamera(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __streams: MediaStream[] };
    w.__streams = [];
    const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      const s = await orig(c);
      w.__streams.push(s);
      return s;
    };
  });
}
const liveTracks = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __streams: MediaStream[] }).__streams
      .flatMap((s) => s.getTracks())
      .filter((t) => t.readyState === 'live').length,
  );

test('home is a cover with the logo and Mulai; the camera stays off until Mulai', async ({ page }) => {
  await trackCamera(page);
  await page.goto('/');
  await expect(page.locator('[data-cover-screen]')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('img', { name: /Beyond The Visual/ }).first()).toBeVisible();
  await expect(page.locator('video')).toHaveCount(0);
  await page.waitForTimeout(1_500);
  expect(await liveTracks(page)).toBe(0);
  await page.getByRole('button', { name: 'Mulai', exact: true }).click();
  await expect(page.locator('[data-shoot-screen]')).toBeVisible();
  await expect.poll(() => liveTracks(page), { timeout: 10_000 }).toBeGreaterThan(0);
});

test('camera turns off again when the guest is done', async ({ page }) => {
  await trackCamera(page);
  await mockUploadOk(page);
  await openBooth(page);
  expect(await liveTracks(page)).toBeGreaterThan(0);
  await page.keyboard.press('Space');
  await expect(page.locator('img[alt="QR"]')).toBeVisible({ timeout: 25_000 });
  expect(await liveTracks(page)).toBe(0);
  await page.getByRole('button', { name: 'Selesai' }).click();
  await expect(page.locator('[data-cover-screen]')).toBeVisible();
  expect(await liveTracks(page)).toBe(0);
});

test('idle Shoot screen (no hands) returns to the cover after 60 s, camera off', async ({ page }) => {
  await trackCamera(page);
  await page.clock.install();
  await openBooth(page);
  // openBooth itself takes a few real seconds, which the installed clock also counts.
  await page.clock.fastForward(45_000);
  await expect(page.locator('[data-shoot-screen]')).toBeVisible();
  await page.clock.fastForward(20_000);
  await expect(page.locator('[data-cover-screen]')).toBeVisible({ timeout: 5_000 });
  expect(await liveTracks(page)).toBe(0);
});

test('logo never sits inside an animated or filtered layer', async ({ page }) => {
  for (const open of [() => page.goto('/'), () => openBooth(page)]) {
    await open();
    await expect(page.locator('[data-cover-screen], [data-shoot-screen]').first()).toBeVisible({ timeout: 20_000 });
    await checkLogos(page);
  }
});

async function checkLogos(page: Page) {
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
}

test('booth key is stored and removed from the URL', async ({ page }) => {
  await page.goto('/?key=test');
  await expect(page.locator('[data-cover-screen]')).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => localStorage.getItem('booth-key'))).toBe('test');
});

test('tracking becomes ready with fake camera', async ({ page }) => {
  await openBooth(page);
  await expect(page.locator('body[data-tracking="ready"]')).toBeAttached({ timeout: 20_000 });
});

test('no camera shows message @no-camera', async ({ page }) => {
  await openBooth(page);
  await expect(page.locator('body[data-tracking="no-camera"]')).toBeAttached({ timeout: 20_000 });
  await expect(page.getByText('Kamera tidak bisa diakses')).toBeVisible();
});

test('no camera still completes the loop on Space @no-camera', async ({ page }) => {
  await mockUploadOk(page);
  await openBooth(page);
  await expect(page.getByText('Kamera tidak bisa diakses')).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press('Space');
  await expect(page.locator('img[alt="QR"]')).toBeVisible({ timeout: 25_000 });
});

test('full loop online', async ({ page }) => {
  const puts = await mockUploadOk(page);
  await openBooth(page);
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

  // Next guest: back to the cover, then a fresh Shoot screen.
  await page.getByRole('button', { name: 'Selesai' }).click();
  await expect(page.locator('[data-cover-screen]')).toBeVisible();
  await expect(page.locator('img[alt="QR"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Mulai', exact: true }).click();
  await expect(page.locator('[data-shoot-screen]')).toBeVisible();
  await expect(page.locator('[data-slot-filled]')).toHaveCount(0);
});

test('offline mode', async ({ page }) => {
  await mockUploadDown(page);
  await openBooth(page);
  const download = page.waitForEvent('download', { timeout: 30_000 });
  await page.keyboard.press('Space');
  await expectOfflineCodeMatches(page, download);
  await expect(page.locator('img[alt="QR"]')).toHaveCount(0);
  await expect(page.getByRole('status', { name: /menunggu diunggah/ })).toBeVisible();
});

test('QR timer returns to the cover after 60 s', async ({ page }) => {
  await page.clock.install();
  await mockUploadOk(page);
  await openBooth(page);
  await page.keyboard.press('Space');
  await expect(page.locator('img[alt="QR"]')).toBeVisible({ timeout: 25_000 });
  await page.clock.fastForward(61_000);
  await expect(page.locator('[data-cover-screen]')).toBeVisible({ timeout: 5_000 });
  await expect(page.locator('img[alt="QR"]')).toHaveCount(0);
});

test('hand model fails but the camera works: real photos via Space, no camera error (I1)', async ({ page }) => {
  await page.route('**/models/hand_landmarker.task', (route) => route.fulfill({ status: 404, body: '' }));
  await mockUploadOk(page);
  await openBooth(page);
  await expect(page.locator('body[data-tracking="no-tracking"]')).toBeAttached({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Ambil foto' })).toBeVisible();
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
  await expect(page.locator('[data-cover-screen]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-key-status="missing"]')).toBeVisible();
  await expect(page.locator('[data-key-status="missing"]')).toHaveText('KEY ✗');
});

test('rejected booth key: one token request, guest gets the offline path, KEY marker shows (I2)', async ({ page }) => {
  let tokenRequests = 0;
  await page.route('**/api/upload', (route) => {
    tokenRequests++;
    return route.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"Unauthorized"}' });
  });
  await openBooth(page);
  await expect(page.locator('[data-key-status]')).toHaveCount(0);
  const download = page.waitForEvent('download', { timeout: 30_000 });
  await page.keyboard.press('Space');
  await expectOfflineCodeMatches(page, download);
  await expect(page.locator('[data-key-status="rejected"]')).toBeVisible();
  // No retries on a 401 (the queue was empty at load, so this is the save alone).
  expect(tokenRequests).toBe(1);
  // The persistent strip log has the queued strip (no guest name).
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem('booth-strip-log') ?? '[]'));
  expect(log).toEqual([expect.objectContaining({ status: 'queued' })]);
  expect(log[0]).not.toHaveProperty('name');
});

test('after Mulai the pinch hint shows and nothing starts on its own', async ({ page }) => {
  const puts = await mockUploadOk(page);
  await openBooth(page);
  await expect(page.locator('body[data-tracking="ready"]')).toBeAttached({ timeout: 20_000 });
  await expect(page.getByText('Cubit & tahan untuk foto 🤏')).toBeVisible();
  await page.waitForTimeout(1_500);
  await expect(page.locator('[data-shoot-screen][data-running]')).toHaveCount(0);
  // Space (operator fallback) still takes the photos.
  await page.keyboard.press('Space');
  await expect(page.locator('img[alt="QR"]')).toBeVisible({ timeout: 25_000 });
  expect(puts).toHaveLength(1);
});

test('without hand tracking, an "Ambil foto" button takes the photos', async ({ page }) => {
  await page.route('**/models/hand_landmarker.task', (route) => route.fulfill({ status: 404, body: '' }));
  await mockUploadOk(page);
  await openBooth(page);
  await expect(page.locator('body[data-tracking="no-tracking"]')).toBeAttached({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Ambil foto' }).click();
  await expect(page.locator('[data-shoot-screen][data-running]')).toBeAttached();
  await expect(page.locator('img[alt="QR"]')).toBeVisible({ timeout: 25_000 });
});

test('countdown sits small in the corner, not over the guest', async ({ page }) => {
  await mockUploadOk(page);
  await openBooth(page);
  await page.keyboard.press('Space');
  const cd = page.locator('[data-shoot-screen] [aria-live="assertive"]');
  await expect(cd).toBeVisible({ timeout: 5_000 });
  const box = (await cd.boundingBox())!;
  const screen = (await page.locator('video').boundingBox())!;
  expect(box.width * box.height).toBeLessThan(screen.width * screen.height * 0.06);
  expect(box.x + box.width / 2).toBeGreaterThan(screen.x + screen.width * 0.75);
  expect(box.y + box.height / 2).toBeLessThan(screen.y + screen.height * 0.25);
});

test('the red box is printed into every photo (inside the strip crop), even without hands in frame', async ({ page }) => {
  await mockUploadOk(page);
  await openBooth(page);
  await page.keyboard.press('Space');
  // Check each shot as it lands (after the 3rd the screen moves on to saving).
  for (const n of [1, 2]) {
    await expect(page.locator('[data-slot-filled]')).toHaveCount(n, { timeout: 15_000 });
    const img = page.locator('[data-slot-filled] img').nth(n - 1);
    const redPixels = await img.evaluate(async (el: HTMLImageElement) => {
      await el.decode();
      const c = document.createElement('canvas');
      c.width = el.naturalWidth;
      c.height = el.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(el, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      // Vermilion #C72B08, allowing for JPEG error.
      // Only the centred 4:3 part counts: that is what the strip prints.
      const x0 = Math.round((c.width - (c.height * 4) / 3) / 2);
      for (let y = 0; y < c.height; y++)
        for (let x = x0; x < c.width - x0; x++) {
          const i = (y * c.width + x) * 4;
          if (d[i] > 160 && d[i + 1] < 90 && d[i + 2] < 60) n++;
        }
      return n;
    });
    expect(redPixels).toBeGreaterThan(500);
  }
});
