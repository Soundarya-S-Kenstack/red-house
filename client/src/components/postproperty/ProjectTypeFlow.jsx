import { useState } from "react";
import { Building, LayoutGrid } from "lucide-react";
import ApartmentWizard from "./ApartmentWizard";
import { cn } from "../../lib/cn";

const TYPES = [
  { value: "layout", label: "Layout", ta: "மனைப் பிரிவு", hint: "Plots / sites with a unit price", icon: LayoutGrid },
  { value: "apartment", label: "Apartment", ta: "அபார்ட்மெண்ட்", hint: "Towers with 1–4 BHK & penthouse units", icon: Building },
];

/**
 * One "Post Project" flow for both project types. A Layout uses the plots /
 * sites form (`renderLayout`, so each surface keeps its own layout wizard);
 * an Apartment uses the tower-by-tower ApartmentWizard. Both stay mounted and
 * the inactive one is only hidden, so switching type never loses what was
 * already typed.
 */
export default function ProjectTypeFlow({ initialType = "layout", renderLayout, onDone, onBack }) {
  const [type, setType] = useState(initialType === "apartment" ? "apartment" : "layout");

  return (
    <div className="space-y-4">
      <div className="mx-auto max-w-4xl">
        <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Project type *</div>
        <div role="radiogroup" aria-label="Project type" className="grid grid-cols-2 gap-3">
          {TYPES.map((t) => {
            const active = type === t.value;
            const Icon = t.icon;
            return (
              <button key={t.value} type="button" role="radio" aria-checked={active} onClick={() => setType(t.value)}
                className={cn(
                  "flex items-start gap-3 rounded-2xl border-2 p-3 sm:p-4 text-left transition",
                  active ? "border-blue-600 bg-blue-50" : "border-slate-200 bg-white hover:border-blue-300"
                )}>
                <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                  active ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600")}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block font-extrabold text-slate-900">
                    {t.label} <span lang="ta" className="text-xs font-semibold text-slate-500">{t.ta}</span>
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">{t.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div hidden={type !== "layout"}>{renderLayout({ onDone, onBack })}</div>
      <div hidden={type !== "apartment"}><ApartmentWizard onDone={onDone} onBack={onBack} /></div>
    </div>
  );
}
