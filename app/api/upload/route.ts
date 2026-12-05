import { NextResponse } from 'next/server';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import {
  validateUploadRequest,
  UploadAuthError,
  UploadRequestError,
  UploadConfigError,
  buildTokenOptions,
} from '@/lib/upload/validate';

export async function POST(request: Request): Promise<NextResponse> {
  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        validateUploadRequest(pathname, clientPayload, process.env.BOOTH_KEY);
        return buildTokenOptions();
      },
      // No onUploadCompleted (optional in @vercel/blob 2.9.0): without it no completion
      // callback is requested, so the booth key payload is never echoed back to us.
    });
    return NextResponse.json(json);
  } catch (e) {
    if (e instanceof UploadAuthError) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (e instanceof UploadConfigError) {
      console.error('upload route misconfigured', e);
      return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 });
    }
    if (e instanceof UploadRequestError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error('upload route error', e);
    return NextResponse.json({ error: 'Upload not available' }, { status: 400 });
  }
}
