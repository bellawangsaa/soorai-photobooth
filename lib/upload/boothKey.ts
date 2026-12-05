const STORAGE_KEY = 'booth-key';

export function getBoothKey(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Reads ?key= into localStorage, then removes it from the visible URL. */
export function captureBoothKeyFromUrl(): void {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  const key = params.get('key');
  if (!key) return;
  try {
    localStorage.setItem(STORAGE_KEY, key);
  } catch {
    // storage unavailable (e.g. Safari private mode): still strip the key from the URL
  }
  params.delete('key');
  const qs = params.toString();
  window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash);
}
