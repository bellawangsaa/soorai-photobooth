export const CONFIG = {
  eventName: 'Beyond The Visual',
  // Per-event strip content (spec 3): change here, not in lib/strip/compose.ts.
  strip: { logoSrc: '/brand/btv-logo-white.png', jpegQuality: 0.85 },
  pinchHoldMs: 500,
  pinchClose: 0.25,
  pinchOpen: 0.35,
  countdownSec: 3,
  shots: 3,
  qrSeconds: 60,
  // Shoot screen with no sequence started for this long returns to Name (guest walked away).
  shootIdleSec: 60,
  uploadRetries: 3,
  uploadBudgetMs: 10000,
  // Whole save (upload + its retries) gives up after this and takes the offline path.
  // Also the hard cap for one queued strip during a background flush.
  saveDeadlineMs: 15000,
  // Only used by the manual /api/cleanup route; no cron is scheduled (photos are kept).
  retentionDays: 7,
  // Window geometry; widths are fractions of the video width.
  windowAspect: 4 / 3,
  windowMinW: 0.15,
  windowMaxW: 0.9,
  oneHandWindowW: 0.3,
  nameMax: 20,
  maxUploadBytes: 3_000_000,
} as const;
