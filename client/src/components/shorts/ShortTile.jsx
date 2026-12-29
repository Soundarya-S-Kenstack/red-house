import { Link } from "react-router-dom";
import { Heart, MoreHorizontal, Play } from "lucide-react";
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

export const SHORT_GRID = "grid grid-cols-3 gap-0.5 sm:gap-1 lg:grid-cols-4";

/**
 * One video in a profile's SHORT_GRID, laid out like a reels grid: the cover and
 * its view count, with likes on hover. The options button shows only with `onMenu`.
 */
export default function ShortTile({ short, onMenu, className }) {
  const { poster, url, source } = short.video;
  const [tone, label] = STATUS[short.status] || [];
  const cover = cn("h-full w-full object-cover", label && "opacity-60");
  return (
    <li className={cn("group relative aspect-[9/16] overflow-hidden bg-neutral-900", className)}>
      <Link to={`/shorts/${short.id}`} aria-label={`Watch ${shortName(short)}`} className="block h-full text-white hover:text-white">
        {poster && <img src={poster} alt="" loading="lazy" className={cover} />}
        {/* No cover was saved: show a frame of the video itself. */}
        {!poster && source === "uploaded" && <video src={`${url}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} {...NO_DOWNLOAD} className={cover} />}
        <span className="absolute inset-0 hidden items-center justify-center gap-1.5 bg-black/30 text-base font-bold group-focus-within:flex group-hover:flex">
          <Heart className="h-5 w-5 fill-current" aria-label="Likes" />{compactCount(short.counts.likes)}
        </span>
        <span className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-1.5 bg-gradient-to-t from-black/60 to-transparent px-2 pb-2 pt-10">
          {label && <Badge tone={tone}>{label}</Badge>}
          <span className="flex items-center gap-1 text-xs font-semibold sm:text-sm">
            <Play className="h-4 w-4" aria-label="Views" />{compactCount(short.counts.views)}
          </span>
        </span>
      </Link>
      {onMenu && <button
        type="button" onClick={onMenu} aria-label={`Options for ${shortName(short)}`} aria-haspopup="dialog"
        className="absolute right-1 top-1 flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/60"
      >
        <MoreHorizontal className="h-5 w-5" />
      </button>}
    </li>
  );
}
