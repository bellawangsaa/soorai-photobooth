/** Source rectangle of a centred `object-fit: cover` crop. */
export type Crop = { sx: number; sy: number; sw: number; sh: number };

/** The part of a srcW x srcH frame that a box of aspect dstAspect shows with object-fit: cover. */
export function coverCrop(srcW: number, srcH: number, dstAspect: number): Crop {
  const srcAspect = srcW / srcH;
  if (!(dstAspect > 0) || Math.abs(srcAspect - dstAspect) < 1e-6) return { sx: 0, sy: 0, sw: srcW, sh: srcH };
  if (srcAspect > dstAspect) {
    const sw = Math.round(srcH * dstAspect);
    return { sx: Math.round((srcW - sw) / 2), sy: 0, sw, sh: srcH };
  }
  const sh = Math.round(srcW / dstAspect);
  return { sx: 0, sy: Math.round((srcH - sh) / 2), sw: srcW, sh };
}

/** 16x9 solid Obsidian PNG: the last-resort shot when even a canvas cannot be made. */
export const PLACEHOLDER_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAJCAIAAAC0SDtlAAAAE0lEQVR42mMQFBQhCTGMahgUGgArPx5ho/NLewAAAABJRU5ErkJggg==';

/**
 * Never lets a failed capture stop the sequence: falls back to a placeholder frame,
 * then to a constant image. Throws nothing.
 */
export function captureOrPlaceholder(
  capture: () => string,
  placeholder: () => string,
  onError: (err: unknown) => void,
): string {
  try {
    const url = capture();
    if (url) return url;
    throw new Error('capture returned an empty data URL');
  } catch (err) {
    onError(err);
  }
  try {
    const url = placeholder();
    if (url) return url;
  } catch {
    // fall through to the constant
  }
  return PLACEHOLDER_DATA_URL;
}
