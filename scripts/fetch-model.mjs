import { existsSync, mkdirSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';

const URL_ = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const DEST = 'public/models/hand_landmarker.task';
const TMP = `${DEST}.part`;

if (existsSync(DEST)) {
  console.log(`[fetch-model] ${DEST} exists, skipping`);
  process.exit(0);
}

try {
  mkdirSync(dirname(DEST), { recursive: true });
  const res = await fetch(URL_);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1_000_000) throw new Error(`unexpectedly small download (${buf.length} bytes)`);
  writeFileSync(TMP, buf);
  renameSync(TMP, DEST);
  console.log(`[fetch-model] saved ${DEST} (${buf.length} bytes)`);
} catch (err) {
  rmSync(TMP, { force: true });
  console.error(`[fetch-model] FAILED to download hand_landmarker.task from ${URL_}: ${err.message}`);
  console.error('[fetch-model] Download it manually into public/models/ and re-run.');
  process.exit(1);
}
