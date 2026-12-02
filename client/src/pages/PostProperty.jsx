import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, ArrowLeft, Building2, Home, LayoutGrid, Sparkles, ShieldCheck } from "lucide-react";
import Container from "../components/common/Container";
import Button from "../components/common/Button";
import { useUiStore } from "../store/useUiStore";
import IntentChooser from "../components/postproperty/IntentChooser";
import SellRentWizard from "../components/postproperty/SellRentWizard";
import WantedWizard from "../components/postproperty/WantedWizard";
import ExpiryNotice from "../components/postproperty/ExpiryNotice";
import { useScrollToTop } from "../hooks/useScrollToTop";
import bgImg from "../assets/bg.webp";

const HERO_STATS = [
  { icon: Building2, label: "Verified listings", value: "15k+" },
  { icon: Home,      label: "TN districts",       value: "38"  },
  { icon: LayoutGrid, label: "Free posting",      value: "₹0"  },
];

const WHY_ITEMS = [
  { title: "Reach real buyers",       body: "Your listing is shown to thousands of Tamil Nadu buyers actively searching." },
  { title: "Verified profile boost",  body: "Complete KYC to unlock a Verified badge and higher search ranking." },
  { title: "Track leads in one place", body: "Enquiries land in your dashboard with call and WhatsApp shortcuts." },
];

export default function PostProperty() {
  const [intent, setIntent] = useState(null);
  const [published, setPublished] = useState(false);
  const [createdListing, setCreatedListing] = useState(null);
  const toast = useUiStore((s) => s.showToast);

  // Choosing an intent, publishing, and going back all swap the whole view.
  // The button that does it sits well below the fold, so land the new view at
  // its own heading rather than mid-page.
  useScrollToTop(`${intent ?? "none"}:${published}`);

  const reset = () => { setIntent(null); setPublished(false); setCreatedListing(null); };

  const handleDone = (created) => {
    toast(intent === "wanted" ? "Requirement published!" : "Property published!", "success");
    setCreatedListing(created || null);
    setPublished(true);
  };

  return (
    <div className="bg-slate-50/60 min-h-screen">
      {/* ── HERO BANNER WITH BG.PNG IMAGE ────────────────────────────────── */}
      {intent === null && !published ? (
        <div
          className="relative overflow-hidden bg-cover bg-center bg-no-repeat text-white shadow-lg"
          style={{ backgroundImage: `url(${bgImg})` }}
        >
          {/* Lighter overlay so the bg image shines through vividly while text remains legible */}
          <div className="absolute inset-0 bg-slate-950/35 pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/70 via-slate-950/30 to-transparent pointer-events-none" />

          <Container className="relative py-14 lg:py-20">
            <div className="max-w-3xl space-y-4">
              <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest bg-blue-600/90 text-white backdrop-blur-md px-3.5 py-1.5 rounded-full border border-blue-400/30 shadow-md">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" /> Post for FREE · Tamil Nadu only
              </span>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight text-white drop-shadow-md">
                Post your property in minutes
              </h1>
              <p className="text-slate-200 text-base sm:text-lg max-w-2xl font-medium leading-relaxed drop-shadow-sm">
                Reach genuine buyers, tenants, and investors across all 38 districts of Tamil Nadu. Verified profiles & zero brokerage options.
              </p>
              <div className="pt-4 flex flex-wrap gap-4">
                {HERO_STATS.map((s) => {
                  const Icon = s.icon;
                  return (
                    <div key={s.label} className="flex items-center gap-3.5 rounded-2xl bg-slate-950/60 backdrop-blur-md border border-white/25 px-4 py-3 shadow-lg">
                      <div className="p-2 rounded-xl bg-blue-600/80 text-white">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="leading-tight">
                        <div className="text-lg font-black text-white tabular-nums">{s.value}</div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">{s.label}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </Container>
        </div>
      ) : !published ? (
        /* ── COMPACT WORKSPACE HEADER (When Intent IS Selected) ─────────── */
        <div className="border-b border-slate-200 bg-white shadow-sm sticky top-[74px] z-30">
          <Container className="py-3.5 flex items-center justify-between gap-4">
            <button
              onClick={reset}
              className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-blue-600 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Change Intent</span>
            </button>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200/80">
                <Sparkles className="w-3.5 h-3.5" />
                {intent === "sell" ? "For Sale (Buy)" : intent === "rent" ? "For Rent" : "Wanted (Requirement)"}
              </span>
            </div>
            <div className="hidden sm:flex items-center gap-2 text-xs font-semibold text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>100% Verified & Secure</span>
            </div>
          </Container>
        </div>
      ) : null}

      {/* ── MAIN CONTENT AREA ────────────────────────────────────────────── */}
      <Container className={intent !== null ? "py-6 sm:py-8" : "py-10"}>
        {published ? (
          <PublishedCard intent={intent} onReset={reset} listing={createdListing} />
        ) : intent === null ? (
          <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
            <div className="space-y-6">
              <div>
                <span className="text-xs font-bold uppercase tracking-widest text-blue-600">Step 1 of 2</span>
                <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold text-slate-900">What would you like to post?</h2>
                <p className="text-sm text-slate-600 mt-1">Select your goal to customize the listing fields for maximum buyer reach.</p>
              </div>
              <IntentChooser onSelect={setIntent} />
            </div>

            <aside className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-4">Why post on Red House?</h3>
                <ul className="space-y-4">
                  {WHY_ITEMS.map((w) => (
                    <li key={w.title} className="flex items-start gap-3">
                      <div className="p-1 rounded-lg bg-emerald-50 text-emerald-600 mt-0.5 shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-slate-900">{w.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">{w.body}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/80 via-white to-blue-50/50 p-6 shadow-sm">
                <div className="flex items-center gap-2 text-indigo-900">
                  <Sparkles className="w-4.5 h-4.5 text-indigo-600" />
                  <span className="text-xs font-bold uppercase tracking-widest">Are you a Channel Partner?</span>
                </div>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Join our channel partner network to feature unlimited listings and receive direct customer leads.
                </p>
                <Link to="/become-agent" className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-indigo-600 hover:text-indigo-800 hover:underline">
                  Register as Channel Partner →
                </Link>
              </div>
            </aside>
          </div>
        ) : intent === "wanted" ? (
          <WantedWizard onDone={handleDone} onBack={reset} />
        ) : (
          <SellRentWizard mode={intent} onDone={handleDone} onBack={reset} />
        )}
      </Container>
    </div>
  );
}

function PublishedCard({ intent, onReset, listing }) {
  return (
    <div className="max-w-xl mx-auto rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-xl">
      <div className="w-20 h-20 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
        <CheckCircle2 className="w-10 h-10" strokeWidth={2.5} />
      </div>
      <h3 className="mt-6 text-2xl sm:text-3xl font-extrabold text-slate-900">
        {intent === "wanted" ? "Requirement published!" : "Property published!"}
      </h3>
      <p className="mt-3 text-sm text-slate-600 leading-relaxed">
        {intent === "wanted"
          ? "Your requirement is live. Owners and channel partners matching your criteria will reach out to you directly."
          : `Your listing is live and visible to ${intent === "rent" ? "tenants" : "buyers"} across Tamil Nadu.`}
      </p>

      <ExpiryNotice expiresAt={listing?.expiresAt} className="mt-6 text-left" />

      <div className="mt-8 flex items-center justify-center gap-4 flex-wrap">
        <Button onClick={onReset} leftIcon={<ArrowLeft className="w-4 h-4" />} variant="outline">Post another</Button>
        <Link to="/" className="btn-primary btn-md">Back to home →</Link>
      </div>
    </div>
  );
}
