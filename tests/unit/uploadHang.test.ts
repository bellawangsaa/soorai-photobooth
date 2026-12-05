import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { upload as realBlobUpload } from '@vercel/blob/client';
import { uploadWithRetry, UploadFailedError, UploadAuthFailedError } from '@/lib/upload/uploadStrip';

// C1 regression: a server that accepts the token request and never answers
// (weak event Wi-Fi) must not hang the save. Uses the real @vercel/blob client.
const blob = new Blob(['x'], { type: 'image/jpeg' });
const BUDGET = 500;
const MARGIN = 1500;

let server: http.Server;
let base = '';
let hits = { hang: 0, unauthorized: 0 };
const open = new Set<http.ServerResponse>();

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url?.startsWith('/hang')) {
      hits.hang++;
      open.add(res); // accept, read nothing back, never answer
      return;
    }
    if (req.url?.startsWith('/unauthorized')) {
      hits.unauthorized++;
      res.writeHead(401, { 'content-type': 'application/json' }).end('{"error":"Unauthorized"}');
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  open.forEach((res) => res.destroy());
  server.closeAllConnections();
  await new Promise<void>((r) => server.close(() => r()));
});

async function settleTime(p: Promise<unknown>) {
  const t0 = Date.now();
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  return { err, ms: Date.now() - t0 };
}

describe('uploadWithRetry against a server that never answers', () => {
  it('settles with UploadFailedError within budget using the library upload() (token request ignores abortSignal)', async () => {
    hits = { hang: 0, unauthorized: 0 };
    const { err, ms } = await settleTime(
      uploadWithRetry(blob, 'abcDEF123_-x', {
        upload: realBlobUpload,
        budgetMs: BUDGET,
        handleUploadUrl: `${base}/hang`,
      }),
    );
    expect(err).toBeInstanceOf(UploadFailedError);
    expect(ms).toBeLessThan(BUDGET + MARGIN);
    expect(hits.hang).toBeGreaterThanOrEqual(1);
  });

  it('settles with UploadFailedError within budget on the default path', async () => {
    hits = { hang: 0, unauthorized: 0 };
    const { err, ms } = await settleTime(
      uploadWithRetry(blob, 'abcDEF123_-x', { budgetMs: BUDGET, handleUploadUrl: `${base}/hang` }),
    );
    expect(err).toBeInstanceOf(UploadFailedError);
    expect(ms).toBeLessThan(BUDGET + MARGIN);
  });
});

describe('uploadWithRetry with a rejected booth key', () => {
  it('treats 401 from the token route as final: UploadAuthFailedError, one request, no retries', async () => {
    hits = { hang: 0, unauthorized: 0 };
    const { err, ms } = await settleTime(
      uploadWithRetry(blob, 'abcDEF123_-x', { budgetMs: 10_000, handleUploadUrl: `${base}/unauthorized` }),
    );
    expect(err).toBeInstanceOf(UploadAuthFailedError);
    expect(err).toBeInstanceOf(UploadFailedError); // callers that only know the old class still go offline
    expect(hits.unauthorized).toBe(1);
    expect(ms).toBeLessThan(1000); // no 1 s / 3 s backoff
  });
});
