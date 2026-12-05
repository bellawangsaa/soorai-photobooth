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
  return (
    <Image
      src="/brand/btv-logo-white.png"
      alt="Beyond The Visual by Soorai"
      width={w}
      height={h}
      priority
      style={{
        height: h,
        width: w,
        // Turns the white PNG into a solid near-Obsidian (#111114) silhouette.
        filter: variant === 'black' ? 'brightness(0) invert(0.07)' : undefined,
      }}
    />
  );
}
