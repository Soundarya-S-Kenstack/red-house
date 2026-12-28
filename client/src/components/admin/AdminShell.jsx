import { useEffect, useState } from "react";
import { NavLink, Outlet, Link, useNavigate, useLocation } from "react-router-dom";
import {
  LayoutDashboard, ClipboardCheck, BadgeCheck, MessageSquare,
  Database, BarChart3, Settings, Shield, LogOut, Menu, X,
  ArrowLeft, ChevronDown, Search, UserCircle, SlidersHorizontal,
  Building2, LayoutGrid, Boxes, Wrench, Megaphone, MessageCircle,
  Image as ImageIcon, BedDouble, Handshake, PlusCircle, Clapperboard
} from "lucide-react";
import { POST_LINKS } from "../../lib/format";
import logo from "../../assets/logo.webp";
import { useAuthStore } from "../../store/useAuthStore";
import { useAuth } from "../../hooks/useAuth";
import { useClickOutside } from "../../hooks/useClickOutside";
import { adminApi } from "../../lib/adminApi";
import NotificationBell from "./NotificationBell";
import Toast from "../common/Toast";
import Avatar from "../common/Avatar";
import { cn } from "../../lib/cn";

/** Grouped navigation. Each item lists the permissions that reveal it. */
const NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      { to: "/admin", end: true, label: "Dashboard", icon: LayoutDashboard, perms: ["analytics.view"] },
    ],
  },
  {
    label: "Manage",
    items: [
      {
        to: "/admin/listings",
        label: "Listings",
        icon: ClipboardCheck,
        perms: ["listings.view"],
        children: [
          { to: "/admin/listings/properties", label: "Properties", icon: Building2 },
          { to: "/admin/listings/projects",   label: "Projects",   icon: LayoutGrid },
          { to: "/admin/listings/pg",         label: "PG / Hostels", icon: BedDouble },
          { to: "/admin/listings/jv",         label: "Joint Ventures", icon: Handshake },
          { to: "/admin/listings/products",   label: "Products",   icon: Boxes },
          { to: "/admin/listings/services",   label: "Services",   icon: Wrench },
        ],
      },
      {
        to: "/admin/post",
        label: "Post New",
        icon: PlusCircle,
        perms: ["listings.approve"],
        children: POST_LINKS.map((l) => ({ ...l, icon: PlusCircle })),
      },
      { to: "/admin/enquiries", label: "Leads", icon: MessageSquare, perms: ["listings.view", "analytics.view"] },
      { to: "/admin/agents", label: "Channel Partners", icon: BadgeCheck, perms: ["agents.view"] },
      { to: "/admin/advertisements", label: "Advertisements", icon: Megaphone, perms: ["settings.manage"] },
      { to: "/admin/shorts", label: "Shorts", icon: Clapperboard, perms: ["listings.approve"] },
      { to: "/admin/whatsapp", label: "WhatsApp Gateway", icon: MessageCircle, perms: ["settings.manage"] },
    ],
  },
  {
    label: "System",
    items: [
      { to: "/admin/master", label: "Master Data", icon: Database, perms: ["master.manage"] },
      { to: "/admin/hero-banner", label: "Hero Banner Image", icon: ImageIcon, perms: ["settings.manage"] },
      { to: "/admin/reports", label: "Reports", icon: BarChart3, perms: ["analytics.view"] },
      { to: "/admin/settings", label: "Settings", icon: Settings, perms: ["settings.manage", "master.manage"] },
    ],
  },
];

function NavItem({ item, onNavigate }) {
  const { pathname } = useLocation();
  const Icon = item.icon;
  const hasChildren = Array.isArray(item.children) && item.children.length > 0;
  const isChildActive = hasChildren && item.children.some((c) => pathname.startsWith(c.to));
  const [open, setOpen] = useState(isChildActive);

  useEffect(() => {
    if (isChildActive) setOpen(true);
  }, [isChildActive]);

  if (!hasChildren) {
    return (
      <NavLink
        to={item.to}
        end={item.end}
        onClick={onNavigate}
        className={({ isActive }) => cn(
          "group flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-150",
          isActive
            ? "bg-[#0B6A47] text-white shadow-sm hover:text-white"
            : "text-ink-secondary hover:bg-[#ECFDF5]"
        )}
      >
        <Icon className="w-[18px] h-[18px] shrink-0" />
        <span className="flex-1">{item.label}</span>
        {item.badge != null && (
          <span className="min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center bg-[#059669] text-white">
            {item.badge}
          </span>
        )}
      </NavLink>
    );
  }

  // Item with children → collapsible dropdown.
  const parentActive = pathname === item.to || isChildActive;
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-150",
          parentActive
            ? "bg-[#ECFDF5] text-[#0B6A47]"
            : "text-ink-secondary hover:bg-[#ECFDF5]"
        )}
        aria-expanded={open}
      >
        <Icon className="w-[18px] h-[18px] shrink-0" />
        <span className="flex-1 text-left">{item.label}</span>
        {item.badge != null && (
          <span className="min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center bg-[#059669] text-white">
            {item.badge}
          </span>
        )}
        <ChevronDown className={cn("w-4 h-4 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="mt-1 ml-3 pl-3 border-l border-line flex flex-col gap-0.5">
          {item.children.map((child) => {
            const CIcon = child.icon;
            return (
              <NavLink
                key={child.to}
                to={child.to}
                onClick={onNavigate}
                className={({ isActive }) => cn(
                  "flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors",
                  isActive
                    ? "bg-[#0B6A47] text-white hover:text-white"
                    : "text-ink-secondary hover:text-ink-secondary hover:bg-[#ECFDF5]"
                )}
              >
                {CIcon && <CIcon className="w-4 h-4 shrink-0" />}
                <span className="flex-1">{child.label}</span>
              </NavLink>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SidebarNav({ groups, onNavigate }) {
  return (
    <nav className="flex flex-col gap-5">
      {groups.map((group) => (
        <div key={group.label}>
          <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-[#8492A8]">{group.label}</p>
          <div className="flex flex-col gap-1">
            {group.items.map((it) => (
              <NavItem key={it.to} item={it} onNavigate={onNavigate} />
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}

function SidebarBrand() {
  return (
    <div className="flex items-center gap-3">
      <img
        src={logo}
        alt="Red House"
        className="w-22 h-12 object-contain shrink-0"
      />
      {/* <div className="leading-tight">
        <div className="font-extrabold text-ink text-[15px] tracking-tight">Red House</div>
        <div className="text-[10px] text-[#8492A8] font-bold">Real Estate Admin</div>
      </div> */}
    </div>
  );
}

function UserMenu({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  const initial = (user?.name || "C")[0].toUpperCase();

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2.5 rounded-lg pl-1 pr-2 py-1 hover:bg-surface-muted transition">
        <Avatar src={user?.avatar} alt={user?.name} className="w-9 h-9 shadow-sm" />
        <span className="text-right leading-tight hidden sm:block">
          <span className="block text-xs font-bold text-ink">{user?.name || "Red House Super Admin"}</span>
          <span className="block text-[10px] text-ink-muted font-bold capitalize">{user?.role?.replace("_", " ") || "Super Admin"}</span>
        </span>
        <ChevronDown className={cn("w-3.5 h-3.5 text-ink-muted transition", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-56 rounded-xl border border-line bg-white shadow-pop overflow-hidden z-50">
          <div className="px-4 py-3 border-b border-line">
            <div className="text-sm font-semibold text-ink truncate">{user?.name}</div>
            <div className="text-xs text-ink-muted truncate">{user?.email}</div>
          </div>
          <div className="py-1">
            <Link to="/admin/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-ink-secondary hover:bg-surface-muted">
              <UserCircle className="w-4 h-4" /> Account & settings
            </Link>
            <Link to="/" className="flex items-center gap-2 px-4 py-2 text-sm text-ink-secondary hover:bg-surface-muted">
              <ArrowLeft className="w-4 h-4" /> Back to site
            </Link>
          </div>
          <div className="border-t border-line py-1">
            <button onClick={onLogout} className="w-full flex items-center gap-2 px-4 py-2 text-sm text-danger hover:bg-red-50">
              <LogOut className="w-4 h-4" /> Logout
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminShell() {
  const { user, hasAny } = useAuth();
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [counts, setCounts] = useState({});

  useEffect(() => {
    if (!hasAny("analytics.view", "listings.view")) return;
    adminApi.dashboard()
      // Listings carry no badge: they publish immediately, so there is no
      // pending queue for the sidebar to count down.
      .then((s) => setCounts({
        "/admin/enquiries": s.enquiries?.new || 0,
      }))
      .catch(() => {});
  }, [hasAny]);

  // Attach live count badges (only when > 0) to the nav items.
  const badgeFor = (to) => (counts[to] > 0 ? counts[to] : null);

  const groups = NAV_GROUPS
    .map((g) => ({
      ...g,
      items: g.items
        .filter((it) => hasAny(...it.perms))
        .map((it) => ({ ...it, badge: badgeFor(it.to) })),
    }))
    .filter((g) => g.items.length > 0);

  const doLogout = () => { logout(); navigate("/admin/login", { replace: true }); };

  const onSearch = (e) => {
    e.preventDefault();
    const q = query.trim();
    if (q) navigate(`/admin/listings?q=${encodeURIComponent(q)}`);
  };

  return (
    <div className="admin-scope min-h-screen bg-surface-muted">
      <div className="lg:grid lg:grid-cols-[240px_1fr]">
        {/* Sidebar (desktop) */}
        <aside className="hidden lg:flex flex-col bg-white border-r border-line min-h-screen sticky top-0 max-h-screen">
          <div className="px-5 py-4 border-b border-line">
            <SidebarBrand />
          </div>
          <div className="px-3 py-4 flex-1 overflow-y-auto no-scrollbar">
            <SidebarNav groups={groups} />
          </div>
          <div className="px-3 pt-3 pb-4 border-t border-line space-y-3">
            
            <button onClick={doLogout} className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold text-danger hover:bg-red-50 transition-colors">
              <LogOut className="w-[18px] h-[18px]" /> Logout
            </button>
          </div>
        </aside>

        {/* Main column */}
        <div className="min-w-0">
          {/* Topbar */}
          <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-line">
            <div className="flex items-center gap-3 px-4 sm:px-6 h-14 sm:h-16">
              <button className="lg:hidden h-9 w-9 flex items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-muted shrink-0" onClick={() => setMobileOpen(true)} aria-label="Open menu">
                <Menu className="w-5 h-5" />
              </button>

              {/* Compact brand on mobile (where the sidebar is hidden) */}
              <span className="lg:hidden flex items-center gap-2 font-bold text-ink text-sm">
                <span className="w-7 h-7 rounded-lg bg-admin flex items-center justify-center">
                  <Shield className="w-4 h-4 text-white" />
                </span>
                <span className="hidden xs:inline">Admin</span>
              </span>

              {/* Top search bar from reference */}
              <form onSubmit={onSearch} className="relative flex-1 max-w-md hidden sm:block">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search listings, users, agents…"
                  className="w-full pl-9 pr-10 h-10 rounded-lg border border-line bg-surface-muted focus:bg-white focus:border-admin focus:ring-admin text-sm font-medium"
                />
                <button type="button" className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink">
                  <SlidersHorizontal className="w-4 h-4" />
                </button>
              </form>

              <div className="flex items-center gap-1 ml-auto">
                <NotificationBell />
                <div className="w-px h-6 bg-line mx-1" />
                <UserMenu user={user} onLogout={doLogout} />
              </div>
            </div>
          </header>

          <main className="px-4 py-5 sm:px-6 sm:py-6 lg:px-8 max-w-[1440px] mx-auto">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="absolute left-0 top-0 bottom-0 w-72 bg-white flex flex-col animate-fade-up">
            <div className="p-5 border-b border-line flex items-center justify-between">
              <SidebarBrand />
              <button onClick={() => setMobileOpen(false)} aria-label="Close" className="text-ink-muted hover:text-ink"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-3 flex-1 overflow-y-auto no-scrollbar">
              <SidebarNav groups={groups} onNavigate={() => setMobileOpen(false)} />
            </div>
            <div className="p-3 border-t border-line">
              <button onClick={doLogout} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-danger hover:bg-red-50">
                <LogOut className="w-[18px] h-[18px]" /> Logout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* /admin is a sibling route to <App>, so it does not inherit App's
          Toast. Without this mount every admin toast — approve, reject,
          suspend, verify, and all their errors — was silently discarded. */}
      <Toast />
    </div>
  );
}
