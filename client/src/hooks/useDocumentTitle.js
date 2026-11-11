import { useEffect } from "react";
import { useMatches } from "react-router-dom";
import { site } from "../config/site";

const DEFAULT_TITLE = `${site.name} — Real Estate across Tamil Nadu`;

export const formatTitle = (title) => (title ? `${title} | ${site.name}` : DEFAULT_TITLE);

/**
 * Sets document.title while the calling component is mounted. Pass a falsy
 * value (e.g. while a listing is still loading) to leave the route-level
 * title from <RouteTitle /> in place.
 */
export function useDocumentTitle(title) {
  useEffect(() => {
    if (title) document.title = formatTitle(title);
  }, [title]);
}

/**
 * Applies the deepest route `handle.title`. Every tab used to read the same
 * "Red House — Real Estate across Tamil Nadu", so browser history, bookmarks
 * and search results couldn't tell pages apart.
 *
 * Routes marked `handle.dynamicTitle` (listing details) are skipped: the page
 * names itself via useDocumentTitle, and since child effects run before this
 * parent's, setting a title here would clobber it.
 */
export function RouteTitle() {
  const matches = useMatches();
  const handle = [...matches].reverse().find((m) => m.handle)?.handle;
  const dynamic = !!handle?.dynamicTitle;
  const title = handle?.title;
  useEffect(() => {
    if (!dynamic) document.title = formatTitle(title);
  }, [dynamic, title]);
  return null;
}
