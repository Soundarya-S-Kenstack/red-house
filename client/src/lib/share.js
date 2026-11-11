/**
 * Share the current page, falling back to the clipboard.
 *
 * The four hand-rolled copies of this all did `await navigator.share?.({...})`
 * inside a try/catch. When the API is unsupported the optional call returns
 * `undefined`, `await undefined` resolves, and the catch never fires — so on
 * desktop browsers the share button silently did nothing. Feature-detect
 * instead, and treat a user-cancelled share as a no-op rather than an error.
 */
export async function shareLink({ title, url = window.location.href, toast } = {}) {
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return true;
    } catch (err) {
      // The user dismissed the share sheet — not a failure worth reporting.
      if (err?.name === "AbortError") return false;
    }
  }

  try {
    await navigator.clipboard.writeText(url);
    toast?.("Link copied", "success");
    return true;
  } catch {
    toast?.("Couldn't copy the link", "danger");
    return false;
  }
}
