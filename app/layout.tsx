import type { Metadata, Viewport } from 'next';
import { Instrument_Serif, VT323 } from 'next/font/google';
import localFont from 'next/font/local';
import './globals.css';

const serif = Instrument_Serif({
  weight: '400',
  style: ['normal', 'italic'],
  subsets: ['latin'],
  variable: '--font-serif',
  display: 'swap',
});

const retro = VT323({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-retro',
  display: 'swap',
});

// Open Sauce Sans (OFL). Upstream ships TTF/OTF only, no woff2.
const sans = localFont({
  src: [
    { path: '../public/fonts/OpenSauceSans-Light.ttf', weight: '300', style: 'normal' },
    { path: '../public/fonts/OpenSauceSans-Regular.ttf', weight: '400', style: 'normal' },
    { path: '../public/fonts/OpenSauceSans-SemiBold.ttf', weight: '600', style: 'normal' },
    { path: '../public/fonts/OpenSauceSans-ExtraBold.ttf', weight: '800', style: 'normal' },
  ],
  variable: '--font-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Beyond The Visual Photobooth',
  description: 'Hand-tracking photobooth by Soorai',
};

export const viewport: Viewport = {
  themeColor: '#111114',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${serif.variable} ${sans.variable} ${retro.variable}`}>
      <body>{children}</body>
    </html>
  );
}
