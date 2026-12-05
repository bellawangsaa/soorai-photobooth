import Image from 'next/image';

const SRC_W = 2050;
const SRC_H = 522;
export const LOGO_MIN_HEIGHT = 24;

type LogoProps = {
  variant?: 'white' | 'black';
  height: number;
};

// Brand rules: never rotate, mirror, stretch or recolour beyond the approved
// black variant. Aspect ratio is locked to the source (2050x522).
export function Logo({ variant = 'white', height }: LogoProps) {
  const h = Math.max(LOGO_MIN_HEIGHT, height);
  const w = Math.round((h * SRC_W) / SRC_H);
  const alt = 'Beyond The Visual by Soorai';
  if (variant === 'black') {
    // Solid Obsidian silhouette: the PNG's alpha is used as a mask over a flat fill.
    const mask = 'url(/brand/btv-logo-white.png) center / 100% 100% no-repeat';
    return (
      <span
        role="img"
        aria-label={alt}
        style={{
          display: 'inline-block',
          height: h,
          width: w,
          backgroundColor: 'var(--obsidian)',
          mask,
          WebkitMask: mask,
        }}
      />
    );
  }
  return (
    <Image
      src="/brand/btv-logo-white.png"
      alt={alt}
      width={w}
      height={h}
      priority
      // Brand asset: serve the official PNG pixel-exact, never recompressed.
      unoptimized
      style={{
        height: h,
        width: w,
      }}
    />
  );
}
