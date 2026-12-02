import { Building2, FileSignature, Handshake, KeyRound, Search, Tag } from "lucide-react";
import { cn } from "../../lib/cn";
import { listingPurpose } from "../../lib/format";

const STYLES = {
  sell: { icon: Tag, cls: "bg-red-600 text-white ring-red-700/20" },
  rent: { icon: KeyRound, cls: "bg-blue-600 text-white ring-blue-700/20" },
  lease: { icon: FileSignature, cls: "bg-violet-600 text-white ring-violet-700/20" },
  wanted: { icon: Search, cls: "bg-amber-500 text-white ring-amber-600/30" },
  project: { icon: Building2, cls: "bg-teal-600 text-white ring-teal-700/20" },
  jv: { icon: Handshake, cls: "bg-emerald-700 text-white ring-emerald-800/20" },
};

/**
 * The Sell / Rent / Lease / Wanted / Project tag. One component for the card
 * photo overlay and the details header so the purpose reads identically
 * everywhere. `size="lg"` is the details-page variant.
 */
export default function ListingPurposeTag({ listing, size = "sm", className }) {
  const purpose = listingPurpose(listing);
  const { icon: Icon, cls } = STYLES[purpose.kind] || STYLES.sell;
  const lg = size === "lg";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-extrabold uppercase tracking-wider shadow-md ring-1",
        lg ? "px-3 py-1.5 text-xs" : "px-2.5 py-1 text-[11px]",
        cls,
        className
      )}
    >
      <Icon className={lg ? "h-3.5 w-3.5" : "h-3 w-3"} strokeWidth={2.75} aria-hidden="true" />
      {purpose.label}
      {purpose.detail && (
        <span className="rounded-full bg-white/25 px-1.5 py-px text-[10px] font-bold normal-case tracking-normal">
          {purpose.detail}
        </span>
      )}
    </span>
  );
}
