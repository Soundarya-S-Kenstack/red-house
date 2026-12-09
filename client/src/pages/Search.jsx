import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useUiStore } from "../store/useUiStore";
import { SEARCH_TABS } from "../lib/searchMeta";

/**
 * /search is a plain white page holding only the search popup (SearchModal);
 * App hides the navbar, footer and bottom bar here. Closing the popup here returns to "/" (SearchModal does
 * that); submitting a search goes to the results page as before.
 */
export default function Search() {
  const [params] = useSearchParams();
  const openSearch = useUiStore((s) => s.openSearch);
  const tab = SEARCH_TABS.includes(params.get("tab")) ? params.get("tab") : "buy";
  const q = params.get("q") || "";

  useEffect(() => {
    openSearch(tab, q);
  }, [openSearch, tab, q]);

  return <div className="min-h-screen bg-white" />;
}
