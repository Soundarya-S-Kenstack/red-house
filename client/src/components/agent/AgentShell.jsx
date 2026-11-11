import { useEffect, useState } from "react";
import { NavLink, Outlet, Link, useNavigate, useLocation } from "react-router-dom";
import { api } from "../../lib/api";
import {
  MessageSquare, BarChart3, Settings,
  Shield, LogOut, Menu, ChevronDown, ArrowLeft, UserCircle,
  Building2, LayoutGrid, Boxes, Wrench, Calculator, Compass,
  Home as HomeIcon
} from "lucide-react";
import { useAuthStore } from "../../store/useAuthStore";
import { useAuth } from "../../hooks/useAuth";
import { useClickOutside } from "../../hooks/useClickOutside";
import { cn } from "../../lib/cn";
import Avatar from "../common/Avatar";
import MobileNav from "../layout/MobileNav";

const NAV = [
  { to: "/agent",                       end: true, label: "Dashboard",  icon: HomeIcon },
  { to: "/agent/listings/properties",   label: "Properties",  icon: Building2 },
  { to: "/agent/listings/projects",     label: "Projects",    icon: LayoutGrid },
  { to: "/agent/listings/products",     label: "Products",    icon: Boxes },
  { to: "/agent/listings/services",     label: "Services",    icon: Wrench },
  { to: "/agent/enquiries",             label: "Enquiries",   icon: MessageSquare, badgeKey: "enquiries" },
  { to: "/agent/report",                label: "Report",      icon: BarChart3 },
  { to: "/agent/emi-calculator",        label: "EMI Calculator", icon: Calculator },
  { to: "/agent/compass",               label: "Compass",     icon: Compass },
  { to: "/agent/settings",              label: "Settings",    icon: Settings },
];

function NavItem({ item, onNavigate, badge }) {
  const { pathname } = useLocation();
  const Icon = item.icon;
  const hasChildren = Array.isArray(item.children) && item.children.length > 0;
  const isChildActive = hasChildren && item.children.some((c) => pathname.startsWith(c.to));
  const [open, setOpen] = useState(isChildActive);

  useEffect(() => { if (isChildActive) setOpen(true); }, [isChildActive]);

  if (!hasChildren) {
    return (
      <NavLink
        to={item.to}
        end={item.end}
        onClick={onNavigate}
        className={({ isActive }) => cn(
          "group flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-150",
          isActive
            ? "bg-blue-50 text-blue-600 shadow-sm"
            : "text-ink-secondary hover:bg-slate-50 hover:text-ink"
        )}
      >
        <Icon className="w-[18px] h-[18px] shrink-0" />
        <span className="flex-1">{item.label}</span>
        {badge != null && badge > 0 && (
          <span className="min-w-[22px] h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center bg-blue-100 text-blue-600">
            {badge}
          </span>
        )}
      </NavLink>
    );
  }

  const parentActive = pathname === item.to || isChildActive;
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-150",
          parentActive
            ? "bg-blue-50 text-blue-600"
            : "text-ink-secondary hover:bg-slate-50 hover:text-ink"
        )}
        aria-expanded={open}
      >
        <Icon className="w-[18px] h-[18px] shrink-0" />
        <span className="flex-1 text-left">{item.label}</span>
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
                    ? "bg-blue-600 text-white hover:text-white"
                    : "text-ink-secondary hover:text-ink hover:bg-blue-50"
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

function BrandBlock() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="w-11 h-11 rounded-xl bg-white/15 backdrop-blur border border-white/25 flex items-center justify-center shrink-0">
        <HomeIcon className="w-5 h-5 text-white" />
      </div>
      <div className="leading-tight">
        <div className="font-extrabold text-white text-[16px] tracking-tight">Red House Properties</div>
        <div className="text-[10px] text-white/75 font-bold">Channel Partner Panel</div>
      </div>
    </div>
  );
}

function UserMenu({ user, agent, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));

  const companyName = agent?.agency || agent?.agencyName || user?.agencyName || agent?.name || user?.name || "Channel Partner";
  const avatarSrc = agent?.avatar || user?.avatar;

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-3 rounded-lg pl-1.5 pr-2 py-1 hover:bg-white/10 transition">
        <Avatar src={avatarSrc} alt={companyName} className="w-10 h-10 ring-2 ring-white/30" />
        <span className="text-left leading-tight hidden sm:block">
          <span className="block text-[13px] font-bold text-white">{companyName}</span>
          <span className="block text-[11px] text-white/80 font-medium">Premium Channel Partner</span>
        </span>
        <ChevronDown className={cn("w-4 h-4 text-white/80 transition", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-60 rounded-xl border border-line bg-white shadow-pop overflow-hidden z-50">
          <div className="px-4 py-3 border-b border-line">
            <div className="text-sm font-semibold text-ink truncate">{companyName}</div>
            <div className="text-xs text-ink-muted truncate">{user?.phone || user?.email || agent?.phone || "—"}</div>
          </div>
          <div className="py-1">
            <Link to="/agent/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-ink-secondary hover:bg-surface-muted">
              <UserCircle className="w-4 h-4" /> Account settings
            </Link>
            <Link to="/" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-ink-secondary hover:bg-surface-muted">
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

export default function AgentShell() {
  const { user, isSuperAdmin } = useAuth();
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();

  const doLogout = () => { logout(); navigate("/", { replace: true }); };

  const [agentProfile, setAgentProfile] = useState(null);
  const [badges, setBadges] = useState({ enquiries: 0 });
  useEffect(() => {
    api.get("/agents/me")
      .then((data) => setAgentProfile(data))
      .catch(() => {});

    // Count only new (unread) enquiries — matches the "action needed" cue.
    api.get("/enquiries/mine", { status: "new" })
      .then((res) => setBadges({ enquiries: res?.data?.length || 0 }))
      .catch(() => {});
  }, []);

  return (
    <div className="agent-scope min-h-screen bg-slate-50">
      {/* TOP BAR — solid blue */}
      <header className="sticky top-0 z-40 bg-blue-600 shadow-sm">
        <div className="flex items-center justify-between gap-3 h-16 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/agent/offerings")}
              className="lg:hidden h-9 w-9 flex items-center justify-center rounded-lg text-white hover:bg-white/10"
              aria-label="What are you offering?"
            >
              <Menu className="w-5 h-5" />
            </button>
            <BrandBlock />
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <UserMenu user={user} agent={agentProfile} onLogout={doLogout} />
          </div>
        </div>
      </header>

      <div className="lg:grid lg:grid-cols-[260px_1fr]">
        {/* SIDEBAR (desktop) */}
        <aside className="hidden lg:flex flex-col bg-white border-r border-line min-h-[calc(100vh-64px)] sticky top-16 max-h-[calc(100vh-64px)]">
          <div className="px-4 py-5 flex-1 overflow-y-auto no-scrollbar space-y-6">
            <nav className="flex flex-col gap-1">
              {NAV.map((it) => (
                <NavItem key={it.to} item={it} badge={badges[it.badgeKey]} />
              ))}
            </nav>

            {isSuperAdmin && (
              <Link to="/admin" className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-bold text-admin-dark hover:bg-admin-light transition">
                <Shield className="w-[18px] h-[18px]" /> Super Admin
              </Link>
            )}
          </div>
          <div className="px-4 py-4 border-t border-line">
            <button
              onClick={doLogout}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold text-danger hover:bg-red-50 transition-colors"
            >
              <LogOut className="w-[18px] h-[18px]" /> Logout
            </button>
          </div>
        </aside>

        {/* MAIN */}
        {/* pb-28 on mobile clears the fixed bottom nav (MobileNav is lg:hidden),
            which otherwise sits directly over whatever ends the page — the
            Delete account button being the worst case. */}
        <main className="p-4 pb-28 sm:p-6 sm:pb-28 lg:p-8 max-w-[1440px] mx-auto w-full">
          <Outlet />
          <MobileNav />
        </main>
      </div>

    </div>
  );
}

