import { Link } from "react-router-dom";
import { Eye, Heart, MoreHorizontal } from "lucide-react";
import Badge from "../common/Badge";
import { cn } from "../../lib/cn";
import { NO_DOWNLOAD, compactCount, shortName } from "../../lib/shorts";

// Live is the normal state, so only the others are marked.
const STATUS = {
  pending: ["warning", "Waiting for approval"],
  rejected: ["danger", "Not approved"],
  archived: ["neutral", "Hidden"],
  removed: ["danger", "Removed by Red House"],
};

export const SHORT_GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5";

/** One video card in a profile's SHORT_GRID. The options button shows only with `onMenu`. */
export default function ShortTile({ short, onMenu }) {
  const { poster, url, source } = short.video;
  const [tone, label] = STATUS[short.status] || [];
  const cover = cn("h-full w-full object-cover transition-transform duration-300 group-hover:scale-105", label && "opacity-60");
  return (
    <li className="group relative aspect-[9/16] overflow-hidden rounded-2xl bg-neutral-900 shadow-card">
      <Link to={`/shorts/${short.id}`} aria-label={`Watch ${shortName(short)}`} className="block h-full text-white hover:text-white">
        {poster && <img src={poster} alt="" loading="lazy" className={cover} />}
        {/* No cover was saved: show a frame of the video itself. */}
        {!poster && source === "uploaded" && <video src={`${url}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} {...NO_DOWNLOAD} className={cover} />}
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pb-3 pt-12">
          <span className="line-clamp-2 text-sm font-semibold leading-snug">{shortName(short)}</span>
          <span className="mt-1 flex items-center gap-3 text-xs text-white/90">
            <span className="flex items-center gap-1"><Eye className="h-3.5 w-3.5" aria-label="Views" />{compactCount(short.counts.views)}</span>
            <span className="flex items-center gap-1"><Heart className="h-3.5 w-3.5" aria-label="Likes" />{compactCount(short.counts.likes)}</span>
          </span>
        </span>
      </Link>
      {label && <Badge tone={tone} className="pointer-events-none absolute left-2 top-2 max-w-[65%]">{label}</Badge>}
      {onMenu && <button
        type="button" onClick={onMenu} aria-label={`Options for ${shortName(short)}`} aria-haspopup="dialog"
        className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/60"
      >
        <MoreHorizontal className="h-5 w-5" />
      </button>}
    </li>
  );
}
