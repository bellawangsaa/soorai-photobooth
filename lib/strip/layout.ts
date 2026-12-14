export type Rect = { x: number; y: number; w: number; h: number };

export type StripLayout = {
  width: 1200;
  height: 3600;
  photos: Rect[];
  titleBars: Rect[];
  taskbar: Rect;
  logo: Rect;
  code: Rect;
  date: Rect;
};

const W = 1200;
const H = 3600;
const MARGIN = 40;
const PHOTO_W = W - MARGIN * 2; // 1120
const PHOTO_H = (PHOTO_W * 3) / 4; // 840, exactly 4:3
const TITLE_H = 72;
const TOP = 80;
const GUTTER = 100;
const TASKBAR_GAP = 80;
const BOTTOM = 60;
const PAD = 40; // taskbar inner padding
/** The thin Vermilion rule drawn across the top of the footer (lib/strip/compose.ts). */
export const TASKBAR_STRIPE = { inset: 0, h: 4 } as const;
const LOGO_CLEAR = 42; // stripe -> logo clear space (~ logo cap height)
const LOGO_TOP = TASKBAR_STRIPE.inset + TASKBAR_STRIPE.h + LOGO_CLEAR; // 46
const LOGO_H = 120; // >= 48 px: brand minimum for the strip
const LOGO_W = Math.round((LOGO_H * 2050) / 522);

/** Fixed geometry of the 1200x3600 strip. All values are strip pixels. */
export function stripLayout(): StripLayout {
  const photos: Rect[] = [];
  const titleBars: Rect[] = [];
  let y = TOP;
  for (let i = 0; i < 3; i++) {
    titleBars.push({ x: MARGIN, y, w: PHOTO_W, h: TITLE_H });
    photos.push({ x: MARGIN, y: y + TITLE_H, w: PHOTO_W, h: PHOTO_H });
    y += TITLE_H + PHOTO_H + GUTTER;
  }
  const taskY = y - GUTTER + TASKBAR_GAP;
  const taskbar: Rect = { x: MARGIN, y: taskY, w: PHOTO_W, h: H - BOTTOM - taskY };
  const logo: Rect = { x: taskbar.x + PAD, y: taskbar.y + LOGO_TOP, w: LOGO_W, h: LOGO_H };
  // Strip code and date sit below the logo with >= 40 px clearance (16 px minimum).
  const rowY = logo.y + logo.h + PAD;
  const rowH = taskbar.y + taskbar.h - PAD - rowY;
  const code: Rect = { x: taskbar.x + PAD, y: rowY, w: 620, h: rowH };
  const date: Rect = { x: code.x + code.w + PAD, y: rowY, w: taskbar.x + taskbar.w - PAD - (code.x + code.w + PAD), h: rowH };
  return { width: W, height: H, photos, titleBars, taskbar, logo, code, date };
}
