// Server-only: uses BLOB_READ_WRITE_TOKEN. Never import from client code.
import 'server-only';
import { list } from '@vercel/blob';

const ID_RE = /^[A-Za-z0-9_-]{12}$/;

export async function findStripUrl(id: string): Promise<string | null> {
  if (!ID_RE.test(id)) return null;
  const pathname = `strips/${id}.jpg`;
  const { blobs } = await list({ prefix: pathname, limit: 1 });
  // prefix match could hit a longer name; require the exact pathname.
  return blobs.find((b) => b.pathname === pathname)?.url ?? null;
}
