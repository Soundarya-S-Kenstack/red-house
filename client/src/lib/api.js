const CONFIGURED_API_URL = import.meta.env.VITE_API_URL || "http://localhost/cholanproperties/server/public/api";

/**
 * In dev the API is configured as http://localhost/…, but a phone or tablet
 * opening the `vite --host` Network URL (http://192.168.x.x:5173) would then
 * call *its own* localhost and get nothing. When the configured API points at
 * loopback and the page was served from another host, reuse the page's host.
 * Production's absolute https URL is never rewritten.
 */
function resolveApiUrl(configured) {
  try {
    const url = new URL(configured);
    const loopback = ["localhost", "127.0.0.1", "[::1]"];
    const pageHost = window.location.hostname;
    if (loopback.includes(url.hostname) && pageHost && !loopback.includes(pageHost) && pageHost !== "::1") {
      url.hostname = pageHost;
      return url.toString().replace(/\/$/, "");
    }
  } catch {
    // Malformed env value: fall through and use it verbatim.
  }
  return configured;
}

const BASE_URL = resolveApiUrl(CONFIGURED_API_URL);

export class ApiError extends Error {
  constructor(message, status, errors) {
    // The API answers a failed validation with a generic "Validation failed"
    // plus a per-field `errors` map. Call sites almost universally show only
    // `e.message`, so the poster was told *that* something was wrong but never
    // *what* — folding the field messages in makes every existing toast useful
    // without touching all 29 call sites.
    super(ApiError.expand(message, errors));
    this.status = status;
    this.errors = errors || null;
    this.baseMessage = message;
  }

  /** Flattens `{field: [msg, ...]}` into the human-readable message. */
  static expand(message, errors) {
    if (!errors || typeof errors !== "object") return message;
    const details = Object.values(errors).flat().filter(Boolean);
    if (!details.length) return message;
    // A single field failing reads better on its own than prefixed with the
    // generic headline ("businessName is required" beats "Validation failed:
    // businessName is required").
    return details.length === 1 ? details[0] : `${message}: ${details.join(" • ")}`;
  }
}

// Token accessors are injected by useAuthStore to avoid a circular import
// (this module has no dependency on the store; the store wires itself in).
let getAccessToken = () => null;
let setAccessToken = () => {};
let onUnauthorized = () => {};

export function bindAuth({ getToken, setToken, onLogout }) {
  if (getToken) getAccessToken = getToken;
  if (setToken) setAccessToken = setToken;
  if (onLogout) onUnauthorized = onLogout;
}

async function parseResponse(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

// De-duplicates concurrent refreshes. Several dashboard calls firing at once
// would each 401 and each POST /auth/refresh; with rotating refresh tokens the
// first rotation invalidates the rest, so the others fail spuriously and the
// user sees partial data. All callers now await the same in-flight promise.
let refreshInFlight = null;

async function refreshAccessToken() {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) return null;
      const json = await parseResponse(res);
      const token = json?.data?.access_token;
      if (token) setAccessToken(token, json.data.user);
      return token;
    } catch {
      return null; // network failure — treated the same as a rejected refresh
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

/**
 * Cache-busting version for the public master lists.
 *
 * The server lets browsers reuse /master/* and /hero-images for 5 minutes,
 * which keeps page loads fast. The catch is that an admin edit stayed
 * invisible for those 5 minutes: the list reloaded after saving came straight
 * back from the HTTP cache. Every successful admin write to that data bumps
 * this version, and master reads carry it as `_v`, so the next read is a new
 * URL (one real fetch) that is then cached like any other. Persisted so the
 * bump survives a reload within the max-age window.
 */
const MASTER_VERSION_KEY = "cholan.masterVersion";
const MASTER_READ = /^\/(master\/|hero-images$)/;
const MASTER_WRITE = /^\/admin\/(master\/|hero-images)/;

let masterVersion = (() => {
  try { return localStorage.getItem(MASTER_VERSION_KEY) || ""; } catch { return ""; }
})();
const versionListeners = new Set();

export const getMasterVersion = () => masterVersion;
export function onMasterVersionChange(fn) {
  versionListeners.add(fn);
  return () => versionListeners.delete(fn);
}

function bumpMasterVersion() {
  masterVersion = String(Date.now());
  try { localStorage.setItem(MASTER_VERSION_KEY, masterVersion); } catch { /* per-tab only */ }
  versionListeners.forEach((fn) => fn(masterVersion));
}

async function request(path, { method = "GET", body, auth = true, query, headers: extraHeaders, keepalive = false, _retried = false } = {}) {
  const url = new URL(`${BASE_URL}${path}`);
  if (method === "GET" && masterVersion && MASTER_READ.test(path)) {
    url.searchParams.set("_v", masterVersion);
  }
  if (query) {
    Object.entries(query).forEach(([k, v]) => {
      if (v === null || v === undefined || v === "") return;
      url.searchParams.set(k, Array.isArray(v) ? v.join(",") : String(v));
    });
  }

  const headers = { ...extraHeaders };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth) {
    const token = getAccessToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(url.toString(), {
      method,
      headers,
      credentials: "include",
      keepalive, // lets the request finish after the page is closed
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    // fetch rejects with a bare TypeError when the network is down or the host
    // is unreachable. Normalise it to ApiError (status 0) so every call site
    // can handle a single error type instead of two.
    throw new ApiError("Can't reach the server. Check your connection.", 0, null);
  }

  if (res.status === 401 && auth && !_retried) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return request(path, { method, body, auth, query, headers: extraHeaders, keepalive, _retried: true });
    }
    // Refresh failed — the session is genuinely over. Only signal expiry if we
    // actually had a token, so a 401 on an anonymous call isn't reported as
    // "your session expired".
    onUnauthorized({ expired: Boolean(getAccessToken()) });
  }

  const json = await parseResponse(res);

  if (!res.ok || !json?.success) {
    const message = json?.message || `Request failed (${res.status})`;
    throw new ApiError(message, res.status, json?.errors);
  }

  if (method !== "GET" && MASTER_WRITE.test(path)) bumpMasterVersion();

  return json.data;
}

/** POSTs a form, reporting progress. Resolves for any HTTP status. */
function sendForm(url, form, { onProgress, signal, token, withCredentials = false }) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    signal?.addEventListener("abort", abort, { once: true });
    xhr.open("POST", url);
    xhr.withCredentials = withCredentials;
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText });
    xhr.onerror = () => reject(new ApiError("Can't reach the server. Check your connection.", 0, null));
    xhr.onabort = () => reject(signal?.reason ?? new DOMException("Upload cancelled", "AbortError"));
    xhr.onloadend = () => signal?.removeEventListener("abort", abort);
    xhr.send(form);
  });
}

/** Uploads straight to file storage with a form the API signed, without our sign-in token. */
async function uploadToStorage({ url, fields }, file, options) {
  const form = new FormData();
  Object.entries(fields).forEach(([name, value]) => form.append(name, value));
  form.append("file", file); // S3 ignores anything after the file
  const { status, text } = await sendForm(url, form, options);
  if (status >= 300) {
    console.warn("Storage refused the upload", status, text);
    throw new ApiError("The upload failed. Please try again.", status, null);
  }
}

/**
 * Upload with progress, which fetch() can't report. Retries once on an expired
 * token: compressing a video first can outlast one.
 */
async function uploadWithProgress(path, file, fieldName, { onProgress, signal }, retried = false) {
  const form = new FormData();
  form.append(fieldName, file);
  const { status, text } = await sendForm(`${BASE_URL}${path}`, form, { onProgress, signal, token: getAccessToken(), withCredentials: true });
  if (status === 401 && !retried) {
    if (await refreshAccessToken()) return uploadWithProgress(path, file, fieldName, { onProgress, signal }, true);
    onUnauthorized({ expired: Boolean(getAccessToken()) });
  }
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON: reported by status below */ }
  if (status >= 400 || !json?.success) {
    throw new ApiError(json?.message || `Upload failed (${status})`, status, json?.errors);
  }
  return json.data;
}

export const api = {
  uploadWithProgress,
  uploadToStorage,
  get: (path, query, opts = {}) => request(path, { method: "GET", query, ...opts }),
  post: (path, body, opts = {}) => request(path, { method: "POST", body, ...opts }),
  put: (path, body, opts = {}) => request(path, { method: "PUT", body, ...opts }),
  // `body` is optional — most deletes need none, but confirmation flows (e.g.
  // account closure) send the OTP alongside. Passing it also sets the JSON
  // content-type, which is what makes the server parse it as JSON.
  delete: (path, body, opts = {}) => request(path, { method: "DELETE", body, ...opts }),
  upload: async (path, file, fieldName = "image") => {
    const form = new FormData();
    form.append(fieldName, file);
    const token = getAccessToken();
    const res = await fetch(`${BASE_URL}${path}`, {
      method: "POST",
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    const json = await parseResponse(res);
    if (!res.ok || !json?.success) {
      throw new ApiError(json?.message || `Upload failed (${res.status})`, res.status, json?.errors);
    }
    if (MASTER_WRITE.test(path)) bumpMasterVersion();
    return json.data;
  },
};
