import { Link, NavLink, useLocation } from "react-router-dom";
import { MotionConfig, motion } from "framer-motion";
import { ChevronRight, Clapperboard, Home, Layers, LogIn, Search, User } from "lucide-react";
import Drawer from "../common/Drawer";
import Logo from "./Logo";
import { primaryNav, bottomTabs } from "../../config/site";
import { useUiStore } from "../../store/useUiStore";
import { useAuthStore } from "../../store/useAuthStore";
import { cn } from "../../lib/cn";

const iconMap = { Home, Search, Clapperboard, Layers, User };

const spring = { type: "spring", stiffness: 420, damping: 32 };

/** The phone tab bar: a highlight slides to the open tab, whose icon fills in and pops. */
function BottomBar() {
  const { pathname } = useLocation();
  const current = bottomTabs.findIndex((t) => pathname === t.to || (t.to !== "/" && pathname.startsWith(t.to)));

  return (
    <MotionConfig reducedMotion="user">
      <nav aria-label="Main" className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-line shadow-pop">
        <ul className="relative grid grid-cols-5">
          <motion.li
            aria-hidden="true" className="pointer-events-none absolute left-0 top-1 flex w-1/5 justify-center"
            initial={false} animate={{ x: `${Math.max(current, 0) * 100}%`, opacity: current < 0 ? 0 : 1 }} transition={spring}
          >
            <span className="h-7 w-14 rounded-full bg-brand/10" />
          </motion.li>
          {bottomTabs.map((t, i) => {
            const Icon = iconMap[t.icon] || Home;
            const active = i === current;
            return (
              <li key={t.label} className="relative">
                <NavLink to={t.to} className="block select-none [-webkit-tap-highlight-color:transparent]">
                  <motion.span
                    whileTap={{ scale: 0.85 }} transition={spring}
                    className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px] transition-colors duration-200", active ? "font-semibold text-brand" : "text-ink-secondary")}
                  >
                    <motion.span initial={false} animate={{ scale: active ? [0.8, 1.2, 1] : 1 }} transition={{ duration: 0.35 }}>
                      <Icon className={cn("h-5 w-5 transition-[fill] duration-200", active ? "fill-brand/25" : "fill-transparent")} />
                    </motion.span>
                    {t.label}
                  </motion.span>
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </MotionConfig>
  );
}

export default function MobileNav() {
  const open = useUiStore((s) => s.mobileNavOpen);
  const close = useUiStore((s) => s.closeMobileNav);
  const openLogin = useUiStore((s) => s.openLogin);
  const isAuthed = useAuthStore((s) => s.isAuthed);

  return (
    <>
      <Drawer open={open} onClose={close} side="left" title={<Logo />}>
        <div className="space-y-7">
          {/* Looks like a search field but is a link to /search: the search
              popup, with its tabs, location pickers and filters. */}
          <Link
            to="/search"
            onClick={close}
            className="flex h-11 w-full items-center gap-2.5 rounded-xl border border-line bg-surface-muted px-3.5 text-sm text-ink-muted transition-colors hover:border-brand hover:bg-white"
          >
            <Search className="h-4 w-4 shrink-0 text-brand" />
            <span>Search properties, projects, PG…</span>
          </Link>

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

      <BottomBar />
    </>
  );
}
