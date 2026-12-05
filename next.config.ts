import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // @vercel/blob 2.9.0 reads its internal retry count only from process.env.VERCEL_BLOB_RETRIES
  // (default 10, with exponential backoff that ignores abort). The booth runs its own
  // bounded 3-attempt retry (lib/upload/uploadStrip.ts), so the library must not retry.
  // Inlined at build time into every bundle that reads it.
  env: { VERCEL_BLOB_RETRIES: '0' },
};

export default nextConfig;
