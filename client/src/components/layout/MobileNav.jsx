import { Link, NavLink, useLocation } from "react-router-dom";
import { ChevronRight, Heart, Home, Layers, LogIn, Search, User } from "lucide-react";
import Drawer from "../common/Drawer";
import Logo from "./Logo";
import { primaryNav, bottomTabs } from "../../config/site";
import { useUiStore } from "../../store/useUiStore";
import { useAuthStore } from "../../store/useAuthStore";
import { cn } from "../../lib/cn";

const iconMap = { Home, Search, Heart, Layers, User };

export default function MobileNav() {
  const open = useUiStore((s) => s.mobileNavOpen);
  const close = useUiStore((s) => s.closeMobileNav);
  const openLogin = useUiStore((s) => s.openLogin);
  const openSearch = useUiStore((s) => s.openSearch);
  const searchOpen = useUiStore((s) => s.searchOpen);
  const isAuthed = useAuthStore((s) => s.isAuthed);
  const location = useLocation();

  return (
    <>
      <Drawer open={open} onClose={close} side="left" title={<Logo />}>
        <div className="space-y-7">
          {/* Looks like a search field but opens the search popup, with its
              tabs, location pickers and filters. */}
          <button
            type="button"
            onClick={() => { close(); openSearch(); }}
            className="flex h-11 w-full items-center gap-2.5 rounded-xl border border-line bg-surface-muted px-3.5 text-sm text-ink-muted transition-colors hover:border-brand hover:bg-white"
          >
            <Search className="h-4 w-4 shrink-0 text-brand" />
            <span>Search properties, projects, PG…</span>
          </button>

          {/* Grouped by section rather than flattened into one long list, so the
              mobile drawer mirrors the structure of the desktop mega-menus. */}
          {primaryNav.map((group) => (
            <div key={group.label}>
              <div className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">{group.label}</div>
              <ul className="space-y-0.5">
                {(group.children || [{ label: group.label, to: group.to }]).map((c) => (
                  <li key={c.label}>
                    <Link
                      to={c.to || "#"}
                      onClick={close}
                      className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                    >
                      <span>{c.label}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <Link to="/post-property" onClick={close} className="btn-accent btn-md w-full justify-center">Post Property — FREE</Link>

          {/* The header Login button is desktop-only (lg+), so below 1024px a
              signed-out visitor had no way to sign in short of hitting a gated
              page. Signed-in users get the avatar menu in the bar instead. */}
          {!isAuthed && (
            <button
              type="button"
              onClick={() => { close(); openLogin(); }}
              className="btn-outline btn-md w-full justify-center gap-1.5"
            >
              <LogIn className="h-4 w-4" /> Login
            </button>
          )}
        </div>
      </Drawer>

      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-line shadow-pop">
        <ul className="grid grid-cols-5">
          {bottomTabs.map((t) => {
            const Icon = iconMap[t.icon] || Home;
            // Search is a popup, not a page: the tab opens it in place.
            if (t.to === "/search") {
              return (
                <li key={t.label}>
                  <button
                    type="button"
                    onClick={() => openSearch()}
                    className={cn("flex w-full flex-col items-center gap-0.5 py-2 text-[11px]", searchOpen ? "text-brand" : "text-ink-secondary")}
                  >
                    <Icon className="w-5 h-5" />
                    {t.label}
                  </button>
                </li>
              );
            }
            const active = location.pathname === t.to || (t.to !== "/" && location.pathname.startsWith(t.to));
            return (
              <li key={t.label}>
                <NavLink to={t.to} className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px]", active ? "text-brand" : "text-ink-secondary")}>
                  <Icon className="w-5 h-5" />
                  {t.label}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
