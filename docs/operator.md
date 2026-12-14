# Booth operator notes

## Before the event (kiosk laptop, Chrome on macOS)

1. **Open the booth with the key once:** `https://<booth-domain>/?key=<BOOTH_KEY>`.
   The key is stored in this Chrome profile and removed from the address bar.
   If a small **KEY ✗** marker shows in the top-left corner of the bezel, the key is
   missing (opened without `?key=`, profile reset, Guest/Incognito window) or the
   server rejected it (BOOTH_KEY rotated). Fix it by opening `/?key=` again.
   Guests never see a different message: their strips go to the offline queue and Downloads.
2. **Allow automatic downloads for the booth site** in the kiosk Chrome profile:
   `chrome://settings/content/automaticDownloads` → add the booth origin under "Allowed".
   Without this Chrome silently holds every offline download after the first one.
3. **Turn off "Ask where to save each file before downloading"**
   (`chrome://settings/downloads`), or a Save dialog will pop over the fullscreen booth.
4. **Rehearse two offline sessions in a row:** turn Wi-Fi off, take two strips in a row, and
   check that both JPEGs are in `~/Downloads`
   (`strip_<YYYYMMDD>-<HHMMSS>_<code>.jpg`). Turn Wi-Fi back on and watch the tray count drop to 0.

## Finding a guest's photo after an outage

Guests don't enter a name. Each strip has a 6-character **code**: it is printed on the
strip (bottom left, `#aB3dE5`), shown on the offline screen ("…minta fotomu ke panitia
dengan kode aB3dE5"), and is the start of the strip id. Codes are case-sensitive.

Every saved strip is recorded in a log that the upload queue never deletes
(localStorage key `booth-strip-log`, newest 500 entries): strip id, ISO time,
and `uploaded` or `queued`. A queued strip gets a second `uploaded` entry once the
background flush sends it.

Open DevTools on the booth tab (⌥⌘I) → Console, and paste:

```js
console.table(JSON.parse(localStorage.getItem('booth-strip-log') ?? '[]'))
```

To find one guest by the code they show you (e.g. `aB3dE5`):

```js
JSON.parse(localStorage.getItem('booth-strip-log') ?? '[]').filter((e) => e.id.startsWith('aB3dE5'))
```

- Uploaded strips: the guest's download page is `https://<booth-domain>/p/<id>` (kept until deleted manually in the Vercel Blob dashboard; there is no automatic cleanup).
- Queued strips: the file is in `~/Downloads` as `strip_<date>-<time>_<code>.jpg`, and will upload by itself when the
  internet is back.

## Download every strip at once

On any laptop with this repo, Node 22+, and the Vercel CLI logged in to the
account that owns the project:

```bash
npm install
vercel link                 # once: choose the soorai-photobooth project
vercel env pull .env.local  # fetches BLOB_READ_WRITE_TOKEN
npm run download-strips     # -> downloads/strips/<date>_<id>.jpg
```

Re-running only fetches new strips. The file name starts with the upload date and ends with
the strip id, so a guest's code (`aB3dE5`) finds their file: `ls downloads/strips | grep _aB3dE5`.
