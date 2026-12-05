import { NextResponse } from 'next/server';
import { list, del } from '@vercel/blob';
import { selectExpired } from '@/lib/blob/selectExpired';

// Vercel Cron calls this daily with `Authorization: Bearer $CRON_SECRET`.
export async function GET(request: Request): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const now = new Date();
  const expired: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: 'strips/', cursor });
    expired.push(...selectExpired(page.blobs, now));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  if (expired.length > 0) await del(expired);
  return NextResponse.json({ deleted: expired.length });
}
