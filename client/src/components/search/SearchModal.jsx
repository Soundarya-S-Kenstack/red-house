import { useCallback, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import Modal from "../common/Modal";
import SearchPanel from "./SearchPanel";
import logo from "../../assets/logo.webp";
import { useUiStore } from "../../store/useUiStore";

/**
 * The property search as a popup, styled like the login sheet, shown only on
 * /search — a plain white page (App hides the site chrome there). Mounted once
 * in App; pages/Search opens it with the ?tab= / ?q= from the URL.
 */
export default function SearchModal() {
  const open = useUiStore((s) => s.searchOpen);
  const tab = useUiStore((s) => s.searchTab);
  const query = useUiStore((s) => s.searchQuery);
  const close = useUiStore((s) => s.closeSearch);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const onSearchPage = pathname === "/search";

  // Leaving /search (browser back, a link) takes the popup with it.
  useEffect(() => {
    if (open && !onSearchPage) close();
  }, [open, onSearchPage, close]);

  // The popup *is* the page, so dismissing it goes back where the visitor
  // came from — or home when /search was opened directly.
  const dismiss = useCallback(() => {
    close();
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate("/", { replace: true });
  }, [close, navigate]);

  // While the phone-capture dialog sits on top, Escape belongs to it alone.
  const leadOpen = useRef(false);
  const setLeadOpen = useCallback((v) => { leadOpen.current = v; }, []);
  const dialogRef = useRef(null);

  const onEscapeOrBackdrop = useCallback(() => {
    if (leadOpen.current) return;
    // Escape inside an open picker closes that picker, not the whole popup.
    const openPicker = dialogRef.current?.querySelector('[aria-haspopup="listbox"][aria-expanded="true"]');
    if (openPicker) { openPicker.click(); return; }
    dismiss();
  }, [dismiss]);

  const onNavigate = useCallback((url) => {
    close();
    navigate(url);
  }, [close, navigate]);

  return (
    <Modal
      open={open && onSearchPage}
      onClose={onEscapeOrBackdrop}
      size="xl"
      // A floating card on phones too, like the login popup — not full screen.
      fullHeight={false}
      // Fixed height, no scroll area: the card is only as tall as the form,
      // and open dropdowns spill past its edge instead of scrolling it.
      scrollable={false}
      // Centred on screen; a dropdown without room below it opens upward
      // (see CategoryDropdown), so nothing runs off the bottom edge.
      panelClassName="ring-1 ring-line"
      bare
      labelledBy="search-title"
      backdropClassName="bg-white"
    >
      <div ref={dialogRef} className="flex flex-col">
        {/* Red header in the login popup's style: gradient with soft
            circles. Rounds and clips itself — the panel can't, as it stays
            overflow-visible for the dropdowns. */}
        <div className="relative overflow-hidden rounded-t-2xl bg-gradient-to-br from-red-600 via-red-700 to-red-900 px-5 py-3.5 text-white sm:px-6 sm:py-5">
          <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-white/10" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-24 right-28 h-40 w-40 rounded-full bg-rose-400/25" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-16 -left-10 h-36 w-36 rounded-full bg-white/[0.07]" aria-hidden="true" />

          <div className="relative flex items-start justify-between gap-3 pr-8">
            <div className="min-w-0">
              <img src={logo} alt="Red House" className="h-7 w-24 object-contain object-left brightness-0 invert sm:h-8 sm:w-28" />
              <h3 id="search-title" className="mt-1.5 text-base font-bold leading-snug text-white sm:text-lg">
                Find your property
              </h3>
              <p className="mt-0.5 hidden text-sm leading-relaxed text-white/80 sm:block">
                Search verified listings across every district of Tamil Nadu.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close"
            className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full text-white/90 transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Remount per opening so each search starts from the requested tab. */}
        {open && (
          <SearchPanel
            key={`${tab}:${query}`}
            initialTab={tab}
            initialQ={query}
            onNavigate={onNavigate}
            onLeadModalChange={setLeadOpen}
          />
        )}
      </div>
    </Modal>
  );
}
