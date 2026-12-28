// Last-known API data kept across reloads, so a refresh renders immediately
// from the previous visit while the fresh copy loads in the background
// (stale-while-revalidate). Storage can be unavailable or full — private
// windows, blocked site data, quota — so every access is best-effort.
const PREFIX = "cholan.cache.v1.";

export function readPersisted(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

export function writePersisted(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Quota exceeded or storage blocked: the in-memory copy still works.
  }
}

export function removePersisted(key) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // Storage blocked: nothing was kept either.
  }
}
