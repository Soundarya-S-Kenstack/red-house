import { Link, NavLink } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ChevronDown, Headphones, Menu, LogIn, LayoutDashboard, Sparkles, Shield, LogOut, UserCircle, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { primaryNav } from "../../config/site";
import { useUiStore } from "../../store/useUiStore";
import { useAuth } from "../../hooks/useAuth";
import { useAuthStore } from "../../store/useAuthStore";
import { useClickOutside } from "../../hooks/useClickOutside";
import { cn } from "../../lib/cn";
import { api } from "../../lib/api";
import logo from "../../assets/logo.webp";
import Avatar from "../common/Avatar";

function UserAvatarMenu({ user, isAgent, canAccessAdmin, onLogout, className }) {
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  const [agentProfile, setAgentProfile] = useState(null);

  useEffect(() => {
    if (isAgent) {
      api.get("/agents/me")
        .then((data) => setAgentProfile(data))
        .catch(() => {});
    }
  }, [isAgent]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const displayName = agentProfile?.agency || agentProfile?.name || user?.agencyName || user?.agency || user?.name;
  const avatarSrc = agentProfile?.avatar || user?.avatar;

  const itemCls =
    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-150";

  // Role-aware dashboard link — avoids confusing the user with multiple
  // panel links.  Super admins go to /admin, agents to /agent, everyone
  // else to their user dashboard.
  const dashboardLabel = canAccessAdmin
    ? "Super Admin Dashboard"
    : isAgent
      ? "Channel Partner Dashboard"
      : "My Dashboard";
  const dashboardTo = canAccessAdmin
    ? "/admin"
    : isAgent
      ? "/agent/offerings"
      : "/";
  const DashIcon = canAccessAdmin ? Shield : isAgent ? Sparkles : LayoutDashboard;
  const dashItemStyle = canAccessAdmin
    ? "font-semibold text-admin-dark hover:bg-admin-light/60"
    : isAgent
      ? "font-semibold text-agent-dark hover:bg-agent-light/60"
      : "text-ink-secondary hover:bg-surface-muted hover:text-ink";

  return (
    <div className={cn("relative", className)} ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="Account menu"
        className="flex items-center gap-2 rounded-full border border-line bg-white py-1 pl-1 pr-2.5 shadow-sm transition hover:border-brand hover:bg-brand-light"
      >
        <Avatar src={avatarSrc} alt={displayName} className="h-8 w-8" />
        <ChevronDown className={cn("h-3.5 w-3.5 text-ink-muted transition-transform duration-200", open && "rotate-180")} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-line bg-white shadow-[0_16px_40px_-12px_rgba(15,23,42,0.22)]"
          >
            <div className="border-b border-line bg-surface-muted/60 px-4 py-3">
              <div className="truncate text-sm font-bold text-ink">{displayName}</div>
              <div className="truncate text-xs text-ink-muted">{user?.email || user?.phone || agentProfile?.phone || "—"}</div>
            </div>

            <div className="space-y-0.5 p-1.5">
              {(canAccessAdmin || isAgent) && (
                <Link to={dashboardTo} onClick={() => setOpen(false)} className={cn(itemCls, dashItemStyle)}>
                  <DashIcon className="h-4 w-4 shrink-0" /> {dashboardLabel}
                </Link>
              )}
              <Link to="/post-property" onClick={() => setOpen(false)} className={cn(itemCls, "text-ink-secondary hover:bg-surface-muted hover:text-ink")}>
                <UserCircle className="h-4 w-4 shrink-0" /> Post a Property
              </Link>
            </div>

            <div className="border-t border-line p-1.5">
              <button onClick={onLogout} className={cn(itemCls, "w-full text-danger hover:bg-red-50")}>
                <LogOut className="h-4 w-4 shrink-0" /> Logout
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function Navbar() {
  const [openMenu, setOpenMenu] = useState(null);
  const [scrolled, setScrolled] = useState(false);
  const openMobileNav = useUiStore((s) => s.openMobileNav);
  const openLogin = useUiStore((s) => s.openLogin);
  const { user, isAuthed, isAgent, canAccessAdmin } = useAuth();
  const logout = useAuthStore((s) => s.logout);
  const navRef = useClickOutside(() => setOpenMenu(null));
  const closeTimer = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Escape closes any open menu — previously there was no keyboard exit at all.
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && setOpenMenu(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  // A short close delay stops the menu vanishing while the pointer crosses the
  // gap between the trigger and the panel.
  const openNow = (label) => { clearTimeout(closeTimer.current); setOpenMenu(label); };
  const closeSoon = () => { clearTimeout(closeTimer.current); closeTimer.current = setTimeout(() => setOpenMenu(null), 140); };

  return (
    <header
      className={cn(
        "sticky top-0 z-40 w-full text-ink transition-colors duration-300",
        scrolled
          ? "bg-white/95 backdrop-blur shadow-[0_1px_0_rgba(15,23,42,.06)]"
          : "bg-transparent"
      )}
    >
      <div className="relative flex h-[74px] w-full items-center justify-between gap-8 px-6 sm:px-8 lg:px-12">
        <div className="flex shrink-0 items-center gap-6">
          <Link to="/" className="flex items-center hover:opacity-90">
            <img src={logo} alt="Red House" className="h-9 w-auto object-contain" />
          </Link>
        </div>

        <nav ref={navRef} className="hidden min-w-0 flex-1 items-center justify-end gap-7 lg:flex">
          {primaryNav.map((item) => {
            const isOpen = openMenu === item.label;
            return (
              <div
                key={item.label}
                className="relative"
                onMouseEnter={() => item.children && openNow(item.label)}
                onMouseLeave={() => item.children && closeSoon()}
              >
                {item.to ? (
                  <NavLink
                    to={item.to}
                    className={({ isActive }) => cn(
                      "relative flex h-10 items-center gap-1 whitespace-nowrap text-[15px] font-semibold transition-colors",
                      item.badge ? "text-brand" : isActive ? "text-brand" : "text-ink hover:text-brand"
                    )}
                  >
                    {item.label}
                    {item.badge && <span className="absolute -top-1 right-0 translate-x-1/2 -translate-y-1/2 rounded-sm bg-danger px-1 py-[1px] text-[9px] font-bold uppercase text-white leading-none">{item.badge}</span>}
                  </NavLink>
                ) : (
                  // A real button with onClick: the menu was previously
                  // hover-only, making the whole primary nav unreachable by
                  // keyboard and unusable on touch devices.
                  <button
                    onClick={() => setOpenMenu(isOpen ? null : item.label)}
                    onFocus={() => openNow(item.label)}
                    aria-expanded={isOpen}
                    aria-haspopup="true"
                    className={cn(
                      "flex h-10 items-center gap-1 whitespace-nowrap text-[15px] font-semibold transition-colors",
                      isOpen ? "text-brand" : "text-ink hover:text-brand"
                    )}
                  >
                    {item.label}
                    <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-200", isOpen && "rotate-180")} />
                  </button>
                )}

                <AnimatePresence>
                  {item.children && isOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16, ease: "easeOut" }}
                      className="absolute left-1/2 top-full z-40 -translate-x-1/2 pt-3"
                    >
                      <div
                        className="relative w-64 overflow-hidden rounded-2xl border border-brand/20 shadow-[0_16px_40px_-12px_rgba(15,23,42,0.22)] ring-1 ring-black/[0.02]"
                        style={{
                          backgroundImage:
                            "radial-gradient(circle at 20% 0%, rgba(59,130,246,0.18) 0, transparent 45%), radial-gradient(circle at 100% 100%, rgba(236,72,153,0.16) 0, transparent 45%), linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)",
                        }}
                      >
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 opacity-[0.06]"
                          style={{
                            backgroundImage:
                              "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40'><path d='M0 20h40M20 0v40' stroke='%230f172a' stroke-width='0.5'/></svg>\")",
                          }}
                        />
                        <div className="relative p-2">
                          {item.children.map((c) => (
                            <Link
                              key={c.label}
                              to={c.to}
                              onClick={() => setOpenMenu(null)}
                              className="group/link flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-white/70 hover:text-brand-dark backdrop-blur-sm"
                            >
                              <span>{c.label}</span>
                              <ArrowRight className="h-3.5 w-3.5 shrink-0 -translate-x-1 opacity-0 transition-all duration-150 group-hover/link:translate-x-0 group-hover/link:opacity-100" />
                            </Link>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center justify-end gap-3">
          <div className="hidden shrink-0 items-center gap-3 lg:flex">
            <Link to="/post-property" className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-5 text-[15px] font-semibold text-white shadow-sm hover:bg-brand-dark hover:text-white">
              Post property
            </Link>

            <button aria-label="Support" className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-light text-brand hover:bg-brand hover:text-white transition">
              <Headphones className="h-4 w-4" />
            </button>

            {isAuthed ? (
              <UserAvatarMenu
                user={user}
                isAgent={isAgent}
                canAccessAdmin={canAccessAdmin}
                onLogout={logout}
              />
            ) : (
              <button
                onClick={() => openLogin()}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg  px-4 text-[15px] bg-white font-semibold text-brand hover:bg-brand hover:text-white transition"
              >
                <LogIn className="w-4 h-4" /> Login
              </button>
            )}
          </div>

          {/* Posting is the primary conversion action, so on mobile it gets a
              visible button in the bar rather than only living inside the
              drawer. Compact label keeps it clear of the logo on small phones. */}
          <Link
            to="/post-property"
            aria-label="Post property"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-brand px-3 text-sm font-semibold text-white shadow-sm hover:bg-brand-dark hover:text-white lg:hidden"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden xs:inline">Post</span>
          </Link>

          {isAuthed && (
            <UserAvatarMenu
              user={user}
              isAgent={isAgent}
              canAccessAdmin={canAccessAdmin}
              onLogout={logout}
              className="lg:hidden"
            />
          )}

          <button className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-ink hover:bg-surface-muted lg:hidden" onClick={openMobileNav} aria-label="Menu">
            <Menu className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
