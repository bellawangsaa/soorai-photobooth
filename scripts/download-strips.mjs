#!/usr/bin/env node
// Download every strip in the Blob store to a local folder.
//
//   vercel link                         (once, pick the soorai-photobooth project)
//   vercel env pull .env.local          (gets BLOB_READ_WRITE_TOKEN)
//   npm run download-strips             (-> downloads/strips/)
//   npm run download-strips -- --log strip-log.json
//
// With --log (the booth's name log, exported per docs/operator.md) files are
// named <date>_<guest-name>_<id>.jpg instead of <date>_<id>.jpg.
// Files already in the folder are skipped, so it is safe to re-run.
import { list } from '@vercel/blob';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ID_RE = /^strips\/([A-Za-z0-9_-]{12})\.jpg$/;

/** Filesystem-safe guest name: letters/digits/dash only, max 40 chars. */
export function safeName(name) {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/** Map strip id -> guest name from the booth log (array of {name, id, at, status}). */
export function namesFromLog(entries) {
  const names = new Map();
  if (!Array.isArray(entries)) return names;
  for (const e of entries) {
    if (e && typeof e.id === 'string' && typeof e.name === 'string') names.set(e.id, e.name);
  }
  return names;
}

/** Local filename for a blob, or null if the pathname is not a strip. */
export function fileNameFor(pathname, uploadedAt, names) {
  const m = ID_RE.exec(pathname);
  if (!m) return null;
  const id = m[1];
  const date = new Date(uploadedAt).toISOString().slice(0, 10);
  const name = names.has(id) ? safeName(names.get(id)) : '';
  return name ? `${date}_${name}_${id}.jpg` : `${date}_${id}.jpg`;
}

function parseArgs(argv) {
  const args = { out: 'downloads/strips', log: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') args.out = argv[++i];
    else if (argv[i] === '--log') args.log = argv[++i];
  }
  return args;
}

async function main() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    console.error('BLOB_READ_WRITE_TOKEN tidak ditemukan.');
    console.error('Jalankan dulu: vercel link  lalu  vercel env pull .env.local');
    process.exit(1);
  }
  const { out, log } = parseArgs(process.argv.slice(2));
  const names = log ? namesFromLog(JSON.parse(await readFile(log, 'utf8'))) : new Map();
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
    .map((b) => ({ url: b.url, file: fileNameFor(b.pathname, b.uploadedAt, names) }))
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
