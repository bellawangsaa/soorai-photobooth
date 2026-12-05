# SooraiTA Hand-Tracking Photobooth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A laptop photobooth website where a guest types their name, pinches to trigger three photos while holding a Windows-9x window that follows their hands, then scans a QR (60 s) to download their photo strip.

**Architecture:** One Next.js App Router project on Vercel. The booth (`/`) is a client-only state machine: Name → Shoot → Uploading → QR / Offline → Name. MediaPipe HandLandmarker runs in the browser from self-hosted WASM and model files. Pure logic (pinch, window geometry, session reducer, strip layout, retry/queue) lives in `lib/` with unit tests. Strips go to Vercel Blob via client upload, gated by a booth key. `/p/[id]` serves the download page, and a daily cron deletes blobs older than 7 days.

**Tech Stack:** Next.js 16 (App Router, TypeScript), React, `@mediapipe/tasks-vision` ^1.3.0, `@vercel/blob` ^2.9.0, `qrcode` ^1.5.4, `idb-keyval` ^6.3.0, Vitest ^5 (+ `fake-indexeddb`), `@playwright/test` ^1.65 (Chrome fake camera).

**Spec:** `docs/superpowers/specs/2026-12-05-handtracking-photobooth-design.md`. Read it before any task. Section numbers below (§) refer to it.

## Global Constraints

- Booth target: Chrome on a macOS laptop, landscape, fullscreen. Only `/p/[id]` must be mobile-friendly.
- All MediaPipe code is client-only (no SSR). WASM is served from `/mediapipe/wasm`, the model from `/models/hand_landmarker.task`. No CDN at runtime.
- Brand colors (§4.1), exactly: Obsidian `#111114`, Oxblood `#5E1B10`, Vermilion `#C72B08`, Dark Cocoa `#38291D`, Cloud Mist `#C0D0DE`, Soft Ivory `#F2F1EB`. Silver/chrome is for housing only, never text or logo.
- Fonts: Instrument Serif (headings), Open Sauce (body/UI), VT323 (retro OS elements only: window title bar, taskbar, digital clock).
- Logo (`BTV Logo white.png`): height ≥ 24 px; keep clear space; white only on dark backgrounds; never rotated, mirrored, stretched, recolored except solid Obsidian for the black variant, no gradient, stroke, shadow, dither or CRT effect; never inside the tilted window and never mirrored with the video.
- Strip: 3 photos, one fixed design, JPEG quality 0.85, target < 1 MB, about 1200×3600 px.
- Timings: pinch hold 500 ms; countdown 3-2-1 per shot, 3 shots; QR screen 60 s; upload retried 3× within about 10 s before offline mode; blobs deleted after 7 days.
- Name: required, trimmed, max 20 characters.
- UI copy is Indonesian. Exact strings: "Nama kamu", "Cubit & tahan untuk mulai 🤏", "Menyimpan…", "Selesai", "Foto sudah kedaluwarsa", "Kamera tidak bisa diakses", offline message "Internet lagi bermasalah. Foto layar ini, atau minta fotomu ke panitia dengan nama {nama}".
- Env vars: `BLOB_READ_WRITE_TOKEN` (auto from Vercel), `BOOTH_KEY`, `CRON_SECRET`.

## Review Focus

1. **Camera permission denied or no camera:** the Shoot screen shows a clear message, Space still works or is disabled gracefully, and nothing throws. Test in Task 4.
2. **Unusual names** (only spaces, emoji, 50 characters, `../`, `<script>`): blocked or cleaned, and the filename/title bar stays safe. Test in Task 2.
3. **Pinch during or after a sequence** (still held when shot 3 ends, or on the QR screen): never starts a second sequence. Test in Task 2 (reducer) and Task 5.
4. **Late results from a session that is already over:** an upload finishing after "Selesai" or after the 60 s timeout must not overwrite the next guest's screen. Guard with a session id. Test in Task 2.
5. **Tab throttled or laptop briefly asleep during the QR timer:** the timer uses a wall-clock deadline, not tick counting, so it never runs long. Test in Task 9.

---

## File Structure

```
app/
  layout.tsx              fonts, <body> tokens
  globals.css             CSS tokens (brand + silver housing), base styles
  page.tsx                renders <Booth/> (dynamic, ssr:false)
  p/[id]/page.tsx         mobile download page (server component)
  api/upload/route.ts     Blob client-upload token, booth key check
  api/cleanup/route.ts    cron: delete blobs older than 7 days
components/
  Logo.tsx                brand logo (white | black), enforces min height
  booth/Booth.tsx         orchestrates session reducer + screens
  booth/Bezel.tsx         silver kiosk housing / CRT frame
  booth/NameScreen.tsx
  booth/ShootScreen.tsx   video, overlay canvas, pinch indicator, countdown, slots
  booth/QrScreen.tsx      QR or offline mode, 60 s clock, Selesai
  booth/DigitalClock.tsx  VT323 LED-style digits
  booth/TrayIndicator.tsx offline queue count
lib/
  config.ts               event text + all tunable constants
  brand.ts                color constants for canvas drawing
  name.ts                 sanitizeName, fileSafeName
  session.ts              reducer + types
  tracking/pinch.ts       createPinchDetector
  tracking/geometry.ts    windowFromTwoHands, windowFromOneHand
  tracking/smoothing.ts   createSmoother
  tracking/landmarker.ts  initHandLandmarker (browser only)
  tracking/useHandTracking.ts  hook: camera + detection loop
  strip/layout.ts         stripLayout() rects
  strip/drawWindow.ts     drawRetroWindow(ctx, video, rect, title)
  strip/compose.ts        composeStrip(shots, name, date) -> Blob
  upload/boothKey.ts      read/store booth key
  upload/uploadStrip.ts   uploadWithRetry
  upload/offlineQueue.ts  enqueue, flushQueue, queueSize
  blob/findStrip.ts       server: find blob URL by id
public/
  brand/btv-logo-white.png
  fonts/OpenSauce*.woff2
  mediapipe/wasm/*        copied on postinstall
  models/hand_landmarker.task  fetched by script
scripts/fetch-model.mjs
tests/unit/*.test.ts
tests/e2e/booth.spec.ts
vercel.json               cron
```

---

### Task 1: Scaffold, brand tokens, fonts, logo

**Files:**
- Create: the Next.js project in the repo root, `app/layout.tsx`, `app/globals.css`, `app/page.tsx`, `lib/brand.ts`, `lib/config.ts`, `components/Logo.tsx`, `public/brand/btv-logo-white.png`, `public/fonts/`, `vitest.config.ts`, `playwright.config.ts`, `.gitignore`
- Test: `tests/unit/brand.test.ts`, `tests/e2e/booth.spec.ts`

**Interfaces:**
- Produces: `BRAND` from `lib/brand.ts`: `{ obsidian:'#111114', oxblood:'#5E1B10', vermilion:'#C72B08', cocoa:'#38291D', cloudMist:'#C0D0DE', ivory:'#F2F1EB' }`. CSS vars `--obsidian … --ivory`, `--silver-1..3`. Font CSS vars `--font-serif`, `--font-sans`, `--font-retro`.
- Produces: `CONFIG` from `lib/config.ts`: `{ eventName: string, pinchHoldMs: 500, pinchClose: 0.25, pinchOpen: 0.35, countdownSec: 3, shots: 3, qrSeconds: 60, uploadRetries: 3, uploadBudgetMs: 10000, retentionDays: 7, windowAspect: 4/3, windowMinW: 0.15, windowMaxW: 0.9, oneHandWindowW: 0.3, nameMax: 20, maxUploadBytes: 3_000_000 }`. Widths are fractions of the video width.
- Produces: `<Logo variant="white"|"black" height={number} />`, which clamps the height to ≥ 24. The black variant uses a CSS filter that turns the white PNG solid `#111114`.

- [ ] **Step 1:** Run `git init`, then `npx create-next-app@latest . --ts --app --eslint --no-tailwind --src-dir=false --import-alias "@/*" --use-npm` (move the reference files aside first and back afterwards if the CLI refuses a non-empty directory). Copy `BTV Logo white.png` to `public/brand/btv-logo-white.png`. Add `.gitignore` entries: `*.MP4`, `*.pdf`, `/public/mediapipe/`, `/public/models/`, `.playwright-mcp/`.
- [ ] **Step 2:** Install dev deps: `npm i -D vitest fake-indexeddb @playwright/test` and run `npx playwright install chromium`. Add scripts `"test": "vitest run"`, `"e2e": "playwright test"`. Configure Playwright with `webServer: npm run dev` and Chromium launch args `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`.
- [ ] **Step 3: Write the failing test** `tests/unit/brand.test.ts`: assert each `BRAND` value equals the hex above, `CONFIG.shots === 3`, `CONFIG.qrSeconds === 60`, `CONFIG.pinchHoldMs === 500`.
- [ ] **Step 4:** Run `npm test` and confirm it FAILS (module not found).
- [ ] **Step 5:** Implement `lib/brand.ts` and `lib/config.ts`. Fonts: Instrument Serif and VT323 via `next/font/google`. Download Open Sauce Sans (OFL, github.com/marcologous/Open-Sauce-Fonts) woff2 Light/Regular/SemiBold/ExtraBold into `public/fonts/` and load with `next/font/local`. Write `globals.css` tokens. Write `Logo.tsx`. Make `app/page.tsx` a placeholder: Obsidian background with a 64 px white logo.
- [ ] **Step 6:** Run `npm test` and confirm it PASSES. Add an e2e test `home shows logo` that checks `getByRole('img', {name: /Beyond The Visual/})` is visible. Run `npm run e2e` and confirm it PASSES.
- [ ] **Step 7: Commit** `feat: scaffold Next.js app with Soorai brand tokens and logo`.

---

### Task 2: Name sanitizing and session reducer

**Files:**
- Create: `lib/name.ts`, `lib/session.ts`
- Test: `tests/unit/name.test.ts`, `tests/unit/session.test.ts`

**Interfaces:**
- Produces: `sanitizeName(raw: string): string` trims, collapses whitespace, strips control characters and `<>/\\:*?"|`, keeps letters (incl. accented), digits, space, `.-_'`, cuts to `CONFIG.nameMax`. Emoji are removed. `fileSafeName(name: string): string` lowercases, turns spaces into `_`, keeps `[a-z0-9_-]`, falls back to `"tamu"` if empty.
- Produces from `lib/session.ts`:
  ```ts
  type Shot = { dataUrl: string }
  type State =
    | { screen: 'name'; sessionId: number }
    | { screen: 'shoot'; sessionId: number; name: string; running: boolean; shots: Shot[] }
    | { screen: 'uploading'; sessionId: number; name: string; shots: Shot[] }
    | { screen: 'qr'; sessionId: number; name: string; stripUrl: string; pageUrl: string; deadline: number }
    | { screen: 'offline'; sessionId: number; name: string; stripUrl: string; deadline: number }
  type Action =
    | { type: 'SUBMIT_NAME'; name: string }
    | { type: 'START_SEQUENCE' }
    | { type: 'SHOT_TAKEN'; sessionId: number; shot: Shot }
    | { type: 'UPLOAD_OK'; sessionId: number; stripUrl: string; pageUrl: string; now: number }
    | { type: 'UPLOAD_OFFLINE'; sessionId: number; stripUrl: string; now: number }
    | { type: 'FINISH' }          // "Selesai" button or timer expiry
  function reducer(s: State, a: Action): State
  const initialState: State // { screen: 'name', sessionId: 0 }
  ```
  `stripUrl` is a local object URL used for preview.

- [ ] **Step 1: Write failing tests** `name.test.ts`:
  - `sanitizeName('   ')` → `''`
  - `sanitizeName('  Raff   Melvern ')` → `'Raff Melvern'`
  - `sanitizeName('<script>x')` → `'scriptx'`
  - `sanitizeName('a'.repeat(50)).length` → `20`
  - `sanitizeName('Zoë 😀')` → `'Zoë'`
  - `fileSafeName('Raff Melvern')` → `'raff_melvern'`
  - `fileSafeName('')` → `'tamu'`
  - `fileSafeName('../x')` → `'x'`
- [ ] **Step 2: Write failing tests** `session.test.ts`:
  - SUBMIT_NAME with `'  '` stays on `name`. With `'Raff'` it moves to `shoot`, `sessionId` 1, `running:false`.
  - START_SEQUENCE sets `running:true`. A second START_SEQUENCE while running returns the same state object (Review Focus 3).
  - START_SEQUENCE on `qr`, `uploading`, or `name` returns the state unchanged.
  - Three SHOT_TAKEN actions move to `uploading` with 3 shots. A SHOT_TAKEN with a stale `sessionId` is ignored.
  - UPLOAD_OK with `now=1000` moves to `qr` with `deadline === 1000 + 60000`.
  - UPLOAD_OFFLINE moves to `offline` with the same deadline rule.
  - FINISH from `qr` or `offline` moves to `name` and keeps the sessionId. After FINISH, an UPLOAD_OK carrying the old sessionId is ignored (Review Focus 4).
- [ ] **Step 3:** Run `npm test` and confirm both FAIL.
- [ ] **Step 4:** Implement `lib/name.ts` and `lib/session.ts`.
- [ ] **Step 5:** Run `npm test` and confirm PASS.
- [ ] **Step 6: Commit** `feat: add name sanitizing and booth session reducer`.

---

### Task 3: Tracking math (pinch, window geometry, smoothing)

**Files:**
- Create: `lib/tracking/pinch.ts`, `lib/tracking/geometry.ts`, `lib/tracking/smoothing.ts`
- Test: `tests/unit/pinch.test.ts`, `tests/unit/geometry.test.ts`, `tests/unit/smoothing.test.ts`

**Interfaces:**
- `type Pt = { x: number; y: number }` holds normalized 0..1 coordinates **already mirrored for display** (`x' = 1 - x`).
- `pinchRatio(lm: Pt[]): number` returns `dist(lm[4], lm[8]) / dist(lm[0], lm[9])`.
- `createPinchDetector(opts?: { closeAt?: number; openAt?: number; holdMs?: number })` returns `{ update(ratio: number | null, nowMs: number): { closed: boolean; progress: number; fired: boolean }, reset(): void }`. Defaults come from `CONFIG`. Hysteresis: it closes when ratio < closeAt and opens only when ratio > openAt. `progress` runs 0..1 over `holdMs`. `fired` is true exactly once per close, when progress reaches 1. A `null` ratio (no hand) opens the detector.
- `type WindowRect = { cx: number; cy: number; w: number; h: number; angle: number }` in normalized video units, angle in radians.
- `windowFromTwoHands(leftTip: Pt, rightTip: Pt, videoAspect: number): WindowRect`. The tips sit at the midpoints of the window's left and right edges. `w` is the distance between the tips in pixel-aspect-correct space, clamped to `[windowMinW, windowMaxW]`. `h = w / windowAspect` (corrected for videoAspect). `angle = atan2(dy, dx)` in pixel space. The center is the midpoint. The left tip is whichever has the smaller x.
- `windowFromOneHand(tip: Pt, videoAspect: number): WindowRect`. Width is `oneHandWindowW`, angle 0, and the window hangs with its top edge centered just below the tip (`cy = tip.y + h/2`).
- `createSmoother(alpha = 0.35)` returns `{ next(r: WindowRect | null): WindowRect | null }`. It applies an exponential moving average per field and averages the angle across the ±π wrap. It returns null after 5 consecutive nulls and holds the last value before that, so the window does not flicker.

- [ ] **Step 1: Write failing tests:**
  - `pinch`: a ratio sequence `0.5@0, 0.2@0, 0.2@250` gives progress ≈0.5 and not fired. `0.2@500` fires once. `0.2@700` does not fire again. `0.3@800` stays closed (hysteresis). `0.4@900` opens, then `0.2@1000 … 0.2@1500` fires again. `null` resets progress to 0.
  - `geometry`: tips `(0.3,0.5)` and `(0.7,0.5)` with aspect 1 give `cx 0.5`, `w 0.4`, `h≈0.3`, `angle 0`. Swapped order gives the same result. Tips `(0.3,0.4)` and `(0.7,0.6)` give angle > 0. Tips 0.01 apart give `w === windowMinW`. One hand at `(0.5,0.2)` gives `w 0.3`, `cy ≈ 0.2 + h/2`.
  - `smoothing`: a jump from cx 0 to 1 gives 0.35 after one step. Angle 3.1 → -3.1 stays near ±π (not 0). Four nulls hold the value, the fifth returns null.
- [ ] **Step 2:** Run `npm test` and confirm FAIL.
- [ ] **Step 3:** Implement the three modules.
- [ ] **Step 4:** Run `npm test` and confirm PASS.
- [ ] **Step 5: Commit** `feat: add pinch detector, window geometry and smoothing`.

---

### Task 4: MediaPipe setup and the hand-tracking hook

Use the installed skills `mediapipe-wasm-setup`, `mediapipe-wasm-init`, `mediapipe-camera-input`, `mediapipe-hand-tracking`, and `wasm-nextjs-patterns`.

**Files:**
- Create: `scripts/fetch-model.mjs`, `lib/tracking/landmarker.ts`, `lib/tracking/useHandTracking.ts`
- Modify: `package.json` (dependency, `postinstall`)
- Test: `tests/e2e/booth.spec.ts`

**Interfaces:**
- `initHandLandmarker(): Promise<HandLandmarker>` uses `FilesetResolver.forVisionTasks('/mediapipe/wasm')`, model `/models/hand_landmarker.task`, `runningMode 'VIDEO'`, `numHands 2`, delegate `'GPU'`, and on error retries once with `'CPU'`. It is a module-level singleton promise so it loads once per page.
- `useHandTracking(videoRef): { status: 'loading'|'ready'|'no-camera'|'error'; handsRef: MutableRefObject<{ tips: Pt[]; ratios: number[] }> }`. It starts the camera (`facingMode 'user'`, ideal 1280×720) and runs `detectForVideo` in a `requestAnimationFrame` loop. Each frame it writes the mirrored index tips (landmark 8) and `pinchRatio` per hand into the ref, without React state per frame. It sets `document.body.dataset.tracking = status` for tests. It cleans up the stream and rAF on unmount.

- [ ] **Step 1:** `npm i @mediapipe/tasks-vision@^1.3.0`. Add `"postinstall": "mkdir -p public/mediapipe && cp -r node_modules/@mediapipe/tasks-vision/wasm public/mediapipe/ && node scripts/fetch-model.mjs"`. `fetch-model.mjs` downloads `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task` to `public/models/` only if the file is missing. Run `npm install` and confirm both paths exist.
- [ ] **Step 2: Write the failing e2e tests:**
  - `tracking becomes ready with fake camera`: open a temporary dev page `/dev/tracking` that mounts a `<video>` and the hook, then expect `body[data-tracking="ready"]` within 20 s.
  - `no camera shows message` (Review Focus 1): use a context with camera permission denied (`permissions: []`, no fake-ui flag for this test), then expect `body[data-tracking="no-camera"]` and the text "Kamera tidak bisa diakses".
- [ ] **Step 3:** Run `npm run e2e` and confirm FAIL.
- [ ] **Step 4:** Implement `landmarker.ts`, `useHandTracking.ts`, and `app/dev/tracking/page.tsx` (client, `dynamic` with `ssr:false`), which draws the tips as dots for manual checking.
- [ ] **Step 5:** Run `npm run e2e` and confirm PASS. Manual check: run `npm run dev`, open `/dev/tracking`, and confirm dots follow your fingertips at a smooth frame rate.
- [ ] **Step 6: Commit** `feat: self-hosted MediaPipe hand tracking hook`.

---

### Task 5: Shoot screen with retro window, pinch indicator, countdown and capture

**Files:**
- Create: `lib/strip/drawWindow.ts`, `components/booth/ShootScreen.tsx`, `components/booth/Bezel.tsx`, `components/booth/DigitalClock.tsx`, `lib/shotSequence.ts`
- Test: `tests/unit/shotSequence.test.ts`, `tests/e2e/booth.spec.ts`

**Interfaces:**
- Consumes: `useHandTracking`, `createPinchDetector`, `windowFromTwoHands`, `windowFromOneHand`, `createSmoother`, `CONFIG`, `BRAND`.
- `runShotSequence(opts: { shots: number; countdownSec: number; onTick(n: number): void; onShot(index: number): void; sleep?: (ms:number)=>Promise<void> }): Promise<void>` runs, per shot, onTick(3), onTick(2), onTick(1) at 1 s intervals, then onShot(i).
- `drawRetroWindow(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, rect: WindowRect, title: string, mirrored: boolean): void` draws a rotated window. Content is the video region under the rect, pixelated: draw it into an offscreen canvas at 1/8 resolution, scale up with `imageSmoothingEnabled=false`, and quantize to a small palette. Then it draws a VT323 title bar in Vermilion with Soft Ivory text `title` and `_ □ ×` buttons, plus a 2 px silver bevel border.
- `<ShootScreen name sessionId running onStart() onShot(shot: Shot) />` behaves as follows:
  - It renders the mirrored video inside `<Bezel>` and an overlay canvas that draws the smoothed window each frame. The title is `${fileSafeName(name)}_favourite_person.jpeg`.
  - It shows a pinch progress ring at the pinching fingertip in Vermilion, the hint "Cubit & tahan untuk mulai 🤏", and slots 1/2/3.
  - Pinch `fired` or the Space key calls `onStart()`, but only when `!running`.
  - When `running` becomes true it calls `runShotSequence`. The countdown appears as large `DigitalClock` digits. Each shot plays a white flash and captures a mirrored video frame plus the current window drawn onto a canvas at full video resolution, then calls `onShot({ dataUrl: canvas.toDataURL('image/jpeg', 0.9) })`.
  - The logo sits on the bezel (static UI layer), never on the canvas.

- [ ] **Step 1: Write the failing unit test** `shotSequence.test.ts`: with a fake `sleep` that records ms, shots=3 and countdownSec=3 produce the event order `[t3,t2,t1,s0,t3,t2,t1,s1,t3,t2,t1,s2]` and nine sleeps of 1000.
- [ ] **Step 2: Write the failing e2e test** `space runs three shots` (Review Focus 3): on `/dev/shoot` (dev page mounting ShootScreen with a local reducer), press Space and expect 3 filled slots `[data-slot-filled]` within 15 s. Press Space again mid-sequence and still expect exactly 3 shots.
- [ ] **Step 3:** Run tests and confirm FAIL.
- [ ] **Step 4:** Implement the modules and components. Design the Bezel with the `frontend-design` and `ui-ux-pro-max` skills: brushed-silver kiosk housing (CSS gradients and noise), screws and vents, a subtle scanline overlay on the video area only, Obsidian screen, Vermilion accents.
- [ ] **Step 5:** Run tests and confirm PASS. Manual check in `/dev/shoot`: two hands hold the window by its sides and it tilts, one hand makes it hang, the pinch ring fills and starts the sequence, and the window appears in captured shots.
- [ ] **Step 6: Commit** `feat: shoot screen with hand-held retro window and pinch trigger`.

---

### Task 6: Strip layout and composition

**Files:**
- Create: `lib/strip/layout.ts`, `lib/strip/compose.ts`
- Test: `tests/unit/layout.test.ts`, `tests/e2e/booth.spec.ts`

**Interfaces:**
- `stripLayout(): { width: 1200; height: 3600; photos: Rect[3]; taskbar: Rect; logo: Rect; titleBars: Rect[3] }` where `Rect = {x,y,w,h}`. Photos are 4:3, stacked with equal gutters, each with a title bar above it. The taskbar is at the bottom and holds the logo (height ≥ 48 px in strip pixels), name, and date.
- `composeStrip(shots: Shot[], name: string, date: Date): Promise<Blob>` draws an Obsidian background, the 3 photos (object-fit cover), VT323 title bars `${fileSafeName(name)}_0{n}.jpeg`, and a taskbar with the white logo, the name in Open Sauce, and the date as `DD.MM.YYYY` in VT323. It exports `image/jpeg` at 0.85.

- [ ] **Step 1: Write the failing test** `layout.test.ts`: all rects lie inside 1200×3600, photos don't overlap, every photo has `w/h === 4/3` (±0.01), there are 3 title bars each directly above its photo, and the taskbar is at the bottom. The logo rect has `h ≥ 48`, lies inside the taskbar, and has ≥ 16 px clearance from the other taskbar contents.
- [ ] **Step 2: Write the failing e2e test** `compose produces jpeg under 1MB`: on `/dev/strip`, compose from 3 fake-camera frames and expect the blob type `image/jpeg` and size < 1_000_000. Save a screenshot for visual review.
- [ ] **Step 3:** Run tests and confirm FAIL.
- [ ] **Step 4:** Implement `layout.ts` and `compose.ts`. Wait for `document.fonts.ready` before drawing text. Load the logo with `new Image()`.
- [ ] **Step 5:** Run tests and confirm PASS. Review the screenshot against §3, §4.3 and §4.4.
- [ ] **Step 6: Commit** `feat: compose branded 3-photo strip`.

---

### Task 7: Upload API with booth key, client upload with retry

**Files:**
- Create: `app/api/upload/route.ts`, `lib/upload/boothKey.ts`, `lib/upload/uploadStrip.ts`, `lib/blob/findStrip.ts`
- Test: `tests/unit/uploadRoute.test.ts`, `tests/unit/uploadStrip.test.ts`

**Interfaces:**
- Route `POST /api/upload` uses `handleUpload` from `@vercel/blob/client`. In `onBeforeGenerateToken(pathname, clientPayload)` it parses `clientPayload` JSON `{ key }` and throws unless `key === process.env.BOOTH_KEY`, and throws unless `pathname` matches `^strips/[A-Za-z0-9_-]{12}\.jpg$`. It returns `{ allowedContentTypes: ['image/jpeg'], maximumSizeInBytes: CONFIG.maxUploadBytes, addRandomSuffix: false }`. Extract the validation into an exported pure function `validateUploadRequest(pathname: string, clientPayload: string | null, boothKey: string | undefined): void` for testing.
- `getBoothKey(): string | null` and `captureBoothKeyFromUrl(): void` read `?key=` and store it in `localStorage['booth-key']` (inside try/catch), then remove it from the URL with `history.replaceState`.
- `newStripId(): string` returns 12 URL-safe random characters from `crypto.getRandomValues`.
- `uploadWithRetry(blob: Blob, id: string, deps?: { upload?: typeof upload; sleep?; now? }): Promise<{ url: string }>` calls `upload('strips/'+id+'.jpg', blob, { access:'public', handleUploadUrl:'/api/upload', clientPayload: JSON.stringify({ key: getBoothKey() }) })`. It makes up to `CONFIG.uploadRetries` attempts with backoff 1 s and 3 s, stays within `uploadBudgetMs`, and throws `UploadFailedError` after that.
- `findStripUrl(id: string): Promise<string | null>` (server) validates the id format, then `list({ prefix: 'strips/'+id+'.jpg', limit: 1 })` and returns the first url or null.

- [ ] **Step 1: Write failing tests:**
  - `validateUploadRequest`: a wrong key throws, a missing BOOTH_KEY env throws, a bad pathname `strips/../x.jpg` throws, and a valid one passes.
  - `uploadWithRetry`: fail, fail, ok resolves with the url after 2 sleeps. Three failures throw `UploadFailedError`. The total fake time is ≤ 10 000 ms.
  - `newStripId` matches `/^[A-Za-z0-9_-]{12}$/` and 100 calls are unique.
- [ ] **Step 2:** Run `npm test` and confirm FAIL.
- [ ] **Step 3:** `npm i @vercel/blob@^2.9.0` and implement the modules.
- [ ] **Step 4:** Run `npm test` and confirm PASS.
- [ ] **Step 5: Commit** `feat: booth-key protected Blob upload with retry`.

---

### Task 8: Offline queue, auto-download, tray indicator

**Files:**
- Create: `lib/upload/offlineQueue.ts`, `components/booth/TrayIndicator.tsx`
- Test: `tests/unit/offlineQueue.test.ts`

**Interfaces:**
- `enqueue(item: { id: string; name: string; blob: Blob; createdAt: number }): Promise<void>` stores the item in idb-keyval under `queue:${id}`.
- `queueSize(): Promise<number>`.
- `flushQueue(upload = uploadWithRetry): Promise<{ uploaded: number; remaining: number }>` uploads items oldest first, deletes each on success, and stops at the first failure.
- `startQueueWorker(onChange: (size: number) => void): () => void` calls `flushQueue` on the `online` event and every 60 s, and returns a cleanup function.
- `downloadLocally(blob: Blob, name: string, date: Date): void` triggers an `<a download>` named `${fileSafeName(name)}_YYYYMMDD-HHMMSS.jpg`.
- `<TrayIndicator size={number} />` renders nothing when 0. Otherwise it shows a small retro tray icon with the count in a bezel corner.

- [ ] **Step 1: Write failing tests** with `fake-indexeddb/auto`: enqueue 2, `queueSize` returns 2. Flush with an uploader that fails on the second item returns `{uploaded:1, remaining:1}`. Flush again with an OK uploader returns `{uploaded:1, remaining:0}`. The filename helper produces `raff_20261205-143005.jpg` for `Raff` at 2026-12-05 14:30:05.
- [ ] **Step 2:** Run `npm test` and confirm FAIL.
- [ ] **Step 3:** `npm i idb-keyval@^6.3.0` and implement.
- [ ] **Step 4:** Run `npm test` and confirm PASS.
- [ ] **Step 5: Commit** `feat: offline strip queue with background flush`.

---

### Task 9: Name screen, QR screen, and full booth loop

**Files:**
- Create: `components/booth/Booth.tsx`, `components/booth/NameScreen.tsx`, `components/booth/QrScreen.tsx`, `lib/deadline.ts`
- Modify: `app/page.tsx` (render `Booth` via `dynamic(..., { ssr:false })`)
- Delete: the `app/dev/*` pages from Tasks 4–6 (tests move to `/`)
- Test: `tests/unit/deadline.test.ts`, `tests/e2e/booth.spec.ts`

**Interfaces:**
- `secondsLeft(deadline: number, now: number): number` returns `max(0, ceil((deadline-now)/1000))`.
- `Booth` holds `useReducer(reducer, initialState)`. On mount it calls `captureBoothKeyFromUrl()` and `startQueueWorker`, and starts camera and model loading at once so they are ready before the Shoot screen.
- On `uploading` it runs `composeStrip`, then `uploadWithRetry`, then dispatches `UPLOAD_OK` with `pageUrl = location.origin + '/p/' + id`. On `UploadFailedError` it runs `enqueue`, then `downloadLocally`, then dispatches `UPLOAD_OFFLINE`. Every dispatch carries the sessionId captured when the upload started.
- While uploading, the screen shows "Menyimpan…" with a Windows-style progress bar.
- `NameScreen`: large logo, Instrument Serif heading, input labelled "Nama kamu" (autofocus, `maxLength=20`), and a start button. Enter submits. Empty input shows inline validation.
- `QrScreen`: strip preview, a QR (`qrcode` `toDataURL(pageUrl)`, dark `#111114`, light `#F2F1EB`, ≥ 280 px), a `DigitalClock` countdown driven by `secondsLeft(deadline, Date.now())` and re-rendered every 250 ms, and a "Selesai" button. FINISH is dispatched when it reaches 0. In offline mode it shows the exact offline message with the name instead of the QR.

- [ ] **Step 1: Write failing tests:**
  - `deadline.test.ts` (Review Focus 5): `secondsLeft(61000, 1000) === 60`, `secondsLeft(61000, 60500) === 1`, `secondsLeft(61000, 90000) === 0`.
  - e2e `full loop online`: mock `/api/upload` and the Blob PUT with `page.route` to succeed. Type "Raff", press Enter, press Space, then expect a QR `img[alt="QR"]` within 25 s and the clock showing `60` or `59`. Click "Selesai" and expect the name input empty and focused.
  - e2e `offline mode`: make `/api/upload` return 500 and expect the offline message containing "Raff" within 25 s, plus a download event with a filename matching `/^raff_\d{8}-\d{6}\.jpg$/`.
  - e2e `timer returns to name`: use `page.clock` to fast-forward 61 s on the QR screen and expect the name screen.
- [ ] **Step 2:** Run tests and confirm FAIL.
- [ ] **Step 3:** `npm i qrcode@^1.5.4 && npm i -D @types/qrcode` and implement. Design the screens with `frontend-design`, `ui-ux-pro-max` and `motion-design` (a CRT power-on transition between screens), following §4.
- [ ] **Step 4:** Run `npm test && npm run e2e` and confirm PASS.
- [ ] **Step 5:** Run the `web-design-guidelines` skill on `components/booth/*` and fix what it finds (focus states, contrast with brand colors, reduced motion).
- [ ] **Step 6: Commit** `feat: complete booth loop with QR and offline mode`.

---

### Task 10: Download page and 7-day cleanup

**Files:**
- Create: `app/p/[id]/page.tsx`, `app/api/cleanup/route.ts`, `vercel.json`
- Test: `tests/unit/cleanup.test.ts`, `tests/e2e/download.spec.ts`

**Interfaces:**
- `/p/[id]`: a server component that calls `findStripUrl(id)`. If found it renders, mobile first, on Obsidian: a white logo (≥ 24 px, clear space), an Instrument Serif heading, the strip image, and a full-width Vermilion "Download" button (`<a href={url + '?download=1'} download>`). If not found it shows "Foto sudah kedaluwarsa". The page is `dynamic = 'force-dynamic'`, with `robots: noindex`.
- `selectExpired(blobs: { url: string; uploadedAt: Date }[], now: Date, days = CONFIG.retentionDays): string[]` returns the urls older than `days`.
- `GET /api/cleanup` returns 401 unless `Authorization === 'Bearer ' + process.env.CRON_SECRET`. Otherwise it pages through `list({ prefix: 'strips/' })`, calls `del(selectExpired(...))`, and returns `{ deleted: n }`.
- `vercel.json`: `{ "crons": [{ "path": "/api/cleanup", "schedule": "0 3 * * *" }] }`.

- [ ] **Step 1: Write failing tests:** `selectExpired` keeps a blob 6 days 23 h old and selects one 7 days 1 h old. e2e: `/p/AAAAAAAAAAAA` with no blob shows "Foto sudah kedaluwarsa" at viewport 390×844 with no horizontal scroll.
- [ ] **Step 2:** Run tests and confirm FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run tests and confirm PASS.
- [ ] **Step 5: Commit** `feat: mobile download page and 7-day blob cleanup`.

---

### Task 11: Deploy to Vercel and verify end to end

Use the installed `deploy-to-vercel` skill and the `engineering:deploy-checklist` skill.

- [ ] **Step 1:** Run `npm run build`. Expected: success with no SSR errors from MediaPipe.
- [ ] **Step 2:** The user creates or links the Vercel project, creates a Blob store (which sets `BLOB_READ_WRITE_TOKEN`), and sets `BOOTH_KEY` and `CRON_SECRET`. Deploy a preview.
- [ ] **Step 3:** Open `https://<preview>/?key=<BOOTH_KEY>` on the laptop and run a real session: name, pinch, 3 shots, QR. Scan with a phone (iPhone Safari and Android Chrome) and confirm the strip downloads.
- [ ] **Step 4:** Turn Wi-Fi off mid-session and confirm the offline screen and the local download. Turn it back on and confirm the tray count drops to 0 and the strip exists in Blob.
- [ ] **Step 5:** Run `curl -H "Authorization: Bearer $CRON_SECRET" https://<preview>/api/cleanup` and expect `{"deleted":0}`. Without the header expect 401.
- [ ] **Step 6:** Deploy to production after user confirmation.
