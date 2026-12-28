import { useEffect, useState } from "react";
import { NavLink, Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import {
  Shield, LogOut, LayoutGrid, ChevronDown, ArrowLeft, UserCircle, Home as HomeIcon,
} from "lucide-react";
import { partnerMenu } from "../../lib/partnerMenu";
import { useAuthStore } from "../../store/useAuthStore";
import { useAuth } from "../../hooks/useAuth";
import { useClickOutside } from "../../hooks/useClickOutside";
import { cn } from "../../lib/cn";
import Avatar from "../common/Avatar";
import MobileNav from "../layout/MobileNav";
import AgentListingFormModal from "./AgentListingFormModal";
import { useUiStore } from "../../store/useUiStore";

const navItemClass = "group flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-150";

function NavItem({ item }) {
  const Icon = item.icon;
  const openAgentPost = useUiStore((s) => s.openAgentPost);
  const label = (
    <>
      <Icon className="w-[18px] h-[18px] shrink-0" />
      <span className="flex-1 leading-tight">
        {item.label}
        {item.ta && <span lang="ta" className="block text-[11px] font-medium opacity-75">{item.ta}</span>}
      </span>
    </>
  );
  // "Posting" opens the listing-type chooser modal rather than a page.
  if (item.key === "post") {
    return (
      <button type="button" onClick={openAgentPost} className={cn(navItemClass, "w-full text-left text-ink-secondary hover:bg-slate-50 hover:text-ink")}>
        {label}
      </button>
    );
  }
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) => cn(
        navItemClass,
        isActive
          ? "bg-blue-50 text-blue-600 shadow-sm"
          : "text-ink-secondary hover:bg-slate-50 hover:text-ink"
      )}
    >
      {label}
    </NavLink>
  );
}

function BrandBlock() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="hidden sm:flex w-11 h-11 rounded-xl bg-white/15 backdrop-blur border border-white/25 items-center justify-center shrink-0">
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
  useEffect(() => {
    api.get("/agents/me")
      .then((data) => setAgentProfile(data))
      .catch(() => {});
  }, []);

  const postOpen = useUiStore((s) => s.agentPostOpen);
  const closePost = useUiStore((s) => s.closeAgentPost);
  const toast = useUiStore((s) => s.showToast);
  const { pathname } = useLocation();
  const onTiles = pathname.startsWith("/agent/offerings");
  // Project / JV / PG / Product / Service cards navigate to their own post
  // pages — fold the modal away whenever the route changes.
  useEffect(() => { closePost(); }, [pathname, closePost]);

  // Same eight options as the partner home tiles, and nothing else.
  const nav = partnerMenu(agentProfile?.id);

  return (
    <div className={cn("agent-scope min-h-screen", pathname === "/agent/shorts" ? "bg-white" : "bg-slate-50")}>
      {/* TOP BAR — solid blue */}
      <header className="sticky top-0 z-40 bg-blue-600 shadow-sm">
        <div className="flex items-center justify-between gap-3 h-16 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            {/* Mobile only: a labelled way back to the partner tiles. Hidden on
                the tiles page itself, where it would lead nowhere. */}
            {!onTiles && (
              <button
                onClick={() => navigate("/agent/offerings")}
                className="lg:hidden flex h-9 items-center gap-1.5 rounded-lg bg-white/15 px-2.5 text-xs font-bold text-white ring-1 ring-white/25 transition hover:bg-white/25 active:scale-95"
                aria-label="Open partner menu"
              >
                <LayoutGrid className="h-4 w-4" /> Menu
              </button>
            )}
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
              {nav.map((it) => (
                <NavItem key={it.key} item={it} />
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

      <AgentListingFormModal
        open={postOpen}
        kind="property"
        onClose={closePost}
        onDone={() => {
          closePost();
          toast("Property published!", "success");
          navigate("/agent/listings");
        }}
      />

    </div>
  );
}

