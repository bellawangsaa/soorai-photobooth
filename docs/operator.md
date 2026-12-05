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
4. **Rehearse two offline sessions in a row:** turn Wi-Fi off, take two strips with two
   different names, and check that both JPEGs are in `~/Downloads`
   (`<name>_<YYYYMMDD>-<HHMMSS>.jpg`). Turn Wi-Fi back on and watch the tray count drop to 0.

## Finding a guest's photo after an outage

Every saved strip is recorded in a log that the upload queue never deletes
(localStorage key `booth-strip-log`, newest 500 entries): name, strip id, ISO time,
and `uploaded` or `queued`. A queued strip gets a second `uploaded` entry once the
background flush sends it.

Open DevTools on the booth tab (⌥⌘I) → Console, and paste:

```js
console.table(JSON.parse(localStorage.getItem('booth-strip-log') ?? '[]'))
```

To find one guest:

```js
JSON.parse(localStorage.getItem('booth-strip-log') ?? '[]').filter((e) => /raff/i.test(e.name))
```

- Uploaded strips: the guest's download page is `https://<booth-domain>/p/<id>` (kept until deleted manually in the Vercel Blob dashboard; there is no automatic cleanup).
- Queued strips: the file is in `~/Downloads` as `<name>_<date>-<time>.jpg` (the time
  matches the `at` column, converted to local time), and will upload by itself when the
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

Re-running only fetches new strips. To put guest names in the filenames, export the
booth's name log first (on the booth laptop, DevTools → Console):

```js
copy(localStorage.getItem('booth-strip-log'))
```

Paste it into a file `strip-log.json` in the repo folder, then:

```bash
npm run download-strips -- --log strip-log.json   # -> <date>_<name>_<id>.jpg
```
