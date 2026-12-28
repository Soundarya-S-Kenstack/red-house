import { BadgeCheck, MapPin } from "lucide-react";
import Avatar from "../common/Avatar";
import { compactCount } from "../../lib/shorts";

/**
 * Business-card header, on a partner's own Shorts page and on their public
 * profile. `stats` is [[label, number, icon], ...] (number null while
 * unknown); `children` are the action buttons.
 */
export default function PartnerProfileHeader({ name, avatar, verified, stats, subtitle, specialization, bio, place, children }) {
  return (
    <header className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
      <div className="flex flex-col gap-5 p-4 sm:p-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
        <div className="flex min-w-0 items-center gap-4 sm:gap-6">
          <Avatar src={avatar} alt="" className="h-20 w-20 rounded-2xl border border-line sm:h-28 sm:w-28 [&_img]:rounded-none" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-brand">Channel Partner</p>
            <h1 className="flex items-center gap-1.5 text-xl font-bold leading-tight text-ink sm:text-3xl">
              <span className="line-clamp-2 break-words">{name}</span>
              {verified && <BadgeCheck className="h-5 w-5 shrink-0 fill-brand text-white sm:h-6 sm:w-6" aria-label="Verified" />}
            </h1>
            {subtitle && <p className="text-sm font-medium text-ink">{subtitle}</p>}
            {specialization && <p className="mt-0.5 text-sm text-ink-secondary">{specialization}</p>}
            {place && <p className="mt-1 flex items-center gap-1 text-sm text-ink-secondary"><MapPin className="h-3.5 w-3.5 shrink-0" />{place}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 lg:max-w-md lg:shrink-0 lg:justify-end">{children}</div>
      </div>

      {bio && <p className="max-w-3xl whitespace-pre-line break-words px-4 pb-5 text-sm text-ink-secondary sm:px-6">{bio}</p>}

      <dl className="grid grid-cols-3 divide-x divide-line border-t border-line bg-surface-muted">
        {stats.map(([label, value, Icon]) => (
          <div key={label} className="flex items-center justify-center gap-3 px-2 py-3 sm:justify-start sm:px-6 sm:py-4">
            <span className="hidden h-10 w-10 items-center justify-center rounded-xl bg-brand/10 text-brand sm:flex"><Icon className="h-5 w-5" /></span>
            <div className="flex flex-col-reverse text-center sm:text-left">
              <dt className="text-xs text-ink-secondary sm:text-sm">{label}</dt>
              <dd className="text-lg font-bold leading-tight text-ink sm:text-xl">{value == null ? "–" : compactCount(value)}</dd>
            </div>
          </div>
        ))}
      </dl>
    </header>
  );
}
