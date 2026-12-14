#!/usr/bin/env node
// Download every strip in the Blob store to a local folder.
//
//   vercel link                         (once, pick the soorai-photobooth project)
//   vercel env pull .env.local          (gets BLOB_READ_WRITE_TOKEN)
//   npm run download-strips             (-> downloads/strips/<date>_<id>.jpg)
//
// A guest's 6-char strip code is the start of <id>. Files already in the folder
// are skipped, so it is safe to re-run.
import { list } from '@vercel/blob';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ID_RE = /^strips\/([A-Za-z0-9_-]{12})\.jpg$/;

/** Local filename for a blob, or null if the pathname is not a strip. */
export function fileNameFor(pathname, uploadedAt) {
  const m = ID_RE.exec(pathname);
  if (!m) return null;
  const date = new Date(uploadedAt).toISOString().slice(0, 10);
  return `${date}_${m[1]}.jpg`;
}

function parseArgs(argv) {
  const args = { out: 'downloads/strips' };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') args.out = argv[++i];
  }
  return args;
}

async function main() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    console.error('BLOB_READ_WRITE_TOKEN tidak ditemukan.');
    console.error('Jalankan dulu: vercel link  lalu  vercel env pull .env.local');
    process.exit(1);
  }
  const { out } = parseArgs(process.argv.slice(2));
  await mkdir(out, { recursive: true });

  const blobs = [];
  let cursor;
  do {
    const page = await list({ prefix: 'strips/', cursor, limit: 1000 });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  let downloaded = 0;
  let skipped = 0;
  let failed = 0;
  const queue = blobs
    .map((b) => ({ url: b.url, file: fileNameFor(b.pathname, b.uploadedAt) }))
    .filter((b) => b.file);

  async function worker() {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const dest = path.join(out, job.file);
      if (existsSync(dest)) {
        skipped++;
        continue;
      }
      try {
        const res = await fetch(job.url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        await writeFile(dest, Buffer.from(await res.arrayBuffer()));
        downloaded++;
        process.stdout.write(`\r${downloaded} terunduh…`);
      } catch (err) {
        failed++;
        console.error(`\nGagal: ${job.file} (${err.message})`);
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));

  console.log(`\nSelesai. ${blobs.length} foto di Blob: ${downloaded} baru, ${skipped} sudah ada, ${failed} gagal.`);
  console.log(`Folder: ${path.resolve(out)}`);
  if (failed) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
