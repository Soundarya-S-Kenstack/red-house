import { useCallback, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import Modal from "../common/Modal";
import SearchPanel from "./SearchPanel";
import { useUiStore } from "../../store/useUiStore";

/**
 * The property search as a popup, styled like the login sheet. Mounted once
 * in App; opened through useUiStore.openSearch(tab, query).
 */
export default function SearchModal() {
  const open = useUiStore((s) => s.searchOpen);
  const tab = useUiStore((s) => s.searchTab);
  const query = useUiStore((s) => s.searchQuery);
  const close = useUiStore((s) => s.closeSearch);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // On /search the popup *is* the page, so dismissing it goes home.
  const dismiss = useCallback(() => {
    close();
    if (pathname === "/search") navigate("/", { replace: true });
  }, [close, navigate, pathname]);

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
      open={open}
      onClose={onEscapeOrBackdrop}
      size="xl"
      bare
      labelledBy="search-title"
      backdropClassName={pathname === "/search" ? "bg-white" : undefined}
    >
      <div ref={dialogRef} className="flex min-h-full flex-col">
        <div className="sticky top-0 z-30 flex items-start justify-between gap-3 border-b border-line bg-white px-4 py-4 sm:px-6">
          <div>
            <h3 id="search-title" className="text-lg font-extrabold tracking-tight text-ink sm:text-xl">
              Find your property
            </h3>
            <p className="mt-0.5 text-xs text-ink-secondary sm:text-sm">
              Search verified listings across every district of Tamil Nadu.
            </p>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close"
            className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-secondary transition hover:bg-surface-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Bottom padding leaves room for the location dropdowns to open
            without being cut off by the dialog edge. */}
        <div className="pb-6 md:pb-28">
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
      </div>
    </Modal>
  );
}
