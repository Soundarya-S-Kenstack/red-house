import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, User, Building2, Phone, Mail, Sparkles, ShieldAlert, ArrowRight } from "lucide-react";
import { api } from "../../lib/api";
import { useAuth } from "../../hooks/useAuth";
import Avatar from "../common/Avatar";
import Input from "../common/Input";
import Select from "../common/Select";
import { cn } from "../../lib/cn";
import { SPECIALIZATION_OPTIONS } from "../../lib/bilingual";

/**
 * Posted-by / Contact step.
 * Every listing must be attached to a real, contactable person. We prefill
 * from the logged-in user + agent profile so the form is one confirm-and-go
 * step, not a data-entry chore. Non-agents pick a role (Owner / Builder) and
 * a contact number, while verified agents get a compact profile summary.
 *
 * The parent form's `agent` object holds:
 *   postedBy: "owner" | "builder" | "agent"
 *   name, phone, email, agencyName?, specialization?, licenseNo?, reraId?
 */
export default function AgentDetailsStep({ value, onChange }) {
  const { user, isAgent } = useAuth();
  const [profile, setProfile] = useState(undefined);
  const set = (k, v) => onChange({ ...value, [k]: v });

  useEffect(() => {
    if (!isAgent) { setProfile(null); return; }
    api.get("/agents/me")
      .then((data) => {
        setProfile(data);
        onChange({
          ...value,
          postedBy: "agent",
          name: value.name || data.name || user?.name || "",
          phone: value.phone || data.phone || user?.phone || "",
          email: value.email || data.email || user?.email || "",
          agencyName: value.agencyName || data.agency || "",
          specialization: value.specialization || data.specialization || "Residential",
          licenseNo: value.licenseNo || data.licenseNo || "",
          reraId: value.reraId || data.reraId || "",
        });
      })
      .catch(() => setProfile(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAgent]);

  // Prefill for buyer/owner postings.
  useEffect(() => {
    if (isAgent) return;
    if (!value.name && user?.name) set("name", user.name);
    if (!value.phone && user?.phone) set("phone", user.phone);
    if (!value.email && user?.email) set("email", user.email);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  return (
    <div className="space-y-5">
      {/* Agent profile card (verified agents only) */}
      {isAgent && profile && (
        <div className="rounded-2xl border border-agent bg-agent-light/40 p-4 flex items-start gap-3">
          <Avatar src={profile.avatar} alt={profile.name} className="w-12 h-12 ring-2 ring-white" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-ink">{profile.name}</span>
              {profile.verified && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-agent-dark bg-white px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                  <BadgeCheck className="w-3 h-3" /> Verified
                </span>
              )}
            </div>
            <div className="text-xs text-ink-secondary mt-0.5">
              {profile.agency || "—"} · {profile.specialization} · {profile.listings || 0} listings
            </div>
            <Link to="/agent/settings" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-agent-dark hover:underline">
              Update profile <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      )}

      {/* Posted-by picker (non-agent only) */}
      {!isAgent && (
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2">You are posting as</div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { v: "owner",   icon: User,       label: "Owner",   hint: "I'm the owner" },
              { v: "builder", icon: Building2,  label: "Builder", hint: "New project / development" },
              { v: "agent",   icon: Sparkles,   label: "Channel Partner",   hint: "I'll register as a channel partner" },
            ].map((o) => {
              const Icon = o.icon;
              const active = value.postedBy === o.v;
              return (
                <button
                  key={o.v}
                  type="button"
                  onClick={() => set("postedBy", o.v)}
                  className={cn(
                    "flex flex-col items-start gap-1 p-3 rounded-xl border-2 text-left transition",
                    active ? "border-brand bg-brand-light shadow-sm" : "border-line bg-white hover:border-brand-light"
                  )}
                >
                  <Icon className={cn("w-4 h-4", active ? "text-brand-dark" : "text-ink-muted")} />
                  <span className={cn("text-sm font-bold", active ? "text-brand-dark" : "text-ink")}>{o.label}</span>
                  <span className="text-[11px] text-ink-muted leading-tight">{o.hint}</span>
                </button>
              );
            })}
          </div>
          {value.postedBy === "agent" && (
            <div className="mt-3 rounded-lg bg-agent-light/50 border border-agent/30 p-3 flex items-start gap-2 text-xs text-agent-dark">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                You'll need to complete a quick channel partner registration before your listing goes live.
                <Link to="/become-agent" target="_blank" className="ml-1 font-bold underline">Register now →</Link>
              </span>
            </div>
          )}
        </div>
      )}

      {/* Contact info */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Full name"
          value={value.name || ""}
          onChange={(e) => set("name", e.target.value)}
          placeholder="Your name"
          prefix={<User className="w-4 h-4 text-ink-muted" />}
        />
        <Input
          label="Phone (Contact number)"
          value={value.phone || ""}
          onChange={(e) => set("phone", e.target.value.replace(/\D/g, "").slice(0, 10))}
          placeholder="10-digit mobile"
          prefix={<Phone className="w-4 h-4 text-ink-muted" />}
        />
      </div>
      <Input
        label="Email"
        type="email"
        value={value.email || ""}
        onChange={(e) => set("email", e.target.value)}
        placeholder="you@email.com"
        prefix={<Mail className="w-4 h-4 text-ink-muted" />}
      />

      {/* Agent/Builder-specific fields */}
      {(value.postedBy === "agent" || value.postedBy === "builder" || isAgent) && (
        <div className="grid gap-3 sm:grid-cols-2 pt-2 border-t border-line">
          <Input
            label="Agency / Firm name"
            value={value.agencyName || ""}
            onChange={(e) => set("agencyName", e.target.value)}
            placeholder="e.g. Red House Realtors"
            prefix={<Building2 className="w-4 h-4 text-ink-muted" />}
          />
          <Select
            label="Specialization"
            value={value.specialization || "Residential"}
            onChange={(e) => set("specialization", e.target.value)}
            options={SPECIALIZATION_OPTIONS}
          />
          <Input
            label="License / Broker ID (optional)"
            value={value.licenseNo || ""}
            onChange={(e) => set("licenseNo", e.target.value)}
            placeholder="e.g. BRK-12345"
          />
          <Input
            label="RERA ID (optional)"
            value={value.reraId || ""}
            onChange={(e) => set("reraId", e.target.value)}
            placeholder="e.g. TN/29/…"
          />
        </div>
      )}

      <label className="flex items-start gap-2 text-sm text-ink-secondary pt-2 border-t border-line">
        <input
          type="checkbox"
          checked={value.contactConsent || false}
          onChange={(e) => set("contactConsent", e.target.checked)}
          className="mt-0.5 rounded border-line"
        />
        <span>
          I confirm the details above are accurate and consent to being contacted by buyers and
          Red House regarding this listing.
        </span>
      </label>
    </div>
  );
}
