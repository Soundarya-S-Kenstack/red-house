import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Eye, Flag, Heart, MapPin, Pause, Phone, Play, Share2, Volume2, VolumeX } from "lucide-react";
import Avatar from "../common/Avatar";
import Logo from "../layout/Logo";
import { WhatsAppIcon } from "../layout/SocialIcons";
import { site } from "../../config/site";
import { api } from "../../lib/api";
import { cn } from "../../lib/cn";
import { listingContactLinks } from "../../lib/format";
import { shareLink } from "../../lib/share";
import { NO_DOWNLOAD, compactCount, shortName, shortPrice, trackView } from "../../lib/shorts";
import { useAuthStore } from "../../store/useAuthStore";
import { useUiStore } from "../../store/useUiStore";

const DOUBLE_TAP_MS = 280;
// Only the short's partner and Super Admins can open one that isn't public.
const NOT_LIVE = {
  pending: "Waiting for approval",
  rejected: "Not approved by Red House",
  archived: "Hidden",
  removed: "Removed by Red House",
};

/** A round button with a caption under it; a link when given `href`. */
function RailButton({ icon: Icon, label, caption, active, activeClass, disabled, href, ...rest }) {
  const Tag = href && !disabled ? "a" : "button"; // a link can't be disabled
  return (
    <Tag
      {...(Tag === "a" ? { href } : { type: "button", disabled })} aria-label={label} aria-pressed={active} {...rest}
      className="flex w-14 flex-col items-center gap-0.5 text-white drop-shadow hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/40 backdrop-blur transition active:scale-90">
        <Icon className={cn("h-5 w-5", active && activeClass)} />
      </span>
      {caption && <span className="text-[11px] font-semibold leading-tight">{caption}</span>}
    </Tag>
  );
}

/** The double-tap heart: pops in slanted, swings the other way, then drifts up and fades. */
function LikeBurst() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
      <motion.svg
        viewBox="0 0 24 24" className="h-32 w-32 drop-shadow-[0_8px_24px_rgba(192,38,211,0.55)]"
        initial={{ opacity: 0, scale: 0.2, rotate: -40, y: 0 }}
        animate={{ opacity: [0, 1, 1, 1, 0], scale: [0.2, 1.25, 1, 1, 1.15], rotate: [-40, 18, -14, -14, -24], y: [0, 0, 0, 0, -110] }}
        transition={{ duration: 1.1, times: [0, 0.22, 0.4, 0.65, 1], ease: "easeOut" }}
      >
        <defs>
          <linearGradient id="like-burst" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7C3AED" />
            <stop offset="55%" stopColor="#D946EF" />
            <stop offset="100%" stopColor="#FF4D9D" />
          </linearGradient>
        </defs>
        <path fill="url(#like-burst)" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </motion.svg>
    </div>
  );
}

/**
 * One short. The video element exists only while `mounted` (this slide and its
 * neighbours), so a long session doesn't pile up decoders; other slides show
 * just the cover image.
 */
export default function ShortSlide({ short, active, mounted, preload, muted, onToggleMute, onLike, onShowLikes, onReport }) {
  const toast = useUiStore((s) => s.showToast);
  const video = useRef(null);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const bar = useRef(null);

  // Play while on screen; count the time actually played when leaving.
  useEffect(() => {
    const el = video.current;
    if (!active || !el) return undefined;
    let watched = 0;
    let last = null;
    let done = false;
    const tick = () => {
      const now = el.currentTime;
      if (last != null && now > last && now - last < 2) watched += (now - last) * 1000;
      if (last != null && now < last - 1) done = true; // looped
      last = now;
      if (bar.current && el.duration) bar.current.style.transform = `scaleX(${now / el.duration})`;
    };
    const report = () => trackView(short.id, watched, done);
    el.addEventListener("timeupdate", tick);
    document.addEventListener("visibilitychange", report);
    // Rejected when the browser wants a tap first: show the play button.
    el.play().catch((e) => { if (e.name === "NotAllowedError") setPaused(true); });
    return () => {
      el.removeEventListener("timeupdate", tick);
      document.removeEventListener("visibilitychange", report);
      el.pause();
      el.currentTime = 0;
      report();
    };
  }, [active, short.id]);

  const togglePlay = () => {
    const el = video.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => {});
    else el.pause();
  };

  // One tap plays or pauses, two like. The first tap has to wait to see whether
  // a second one follows. Two taps never unlike; the heart button does that.
  const notLive = NOT_LIVE[short.status];
  const isAuthed = useAuthStore((s) => s.isAuthed);
  const tapTimer = useRef(null);
  const [burst, setBurst] = useState(0); // counts double taps; each replays the heart
  useEffect(() => () => clearTimeout(tapTimer.current), []);
  const onTap = () => {
    if (notLive) { togglePlay(); return; }
    if (!tapTimer.current) {
      tapTimer.current = setTimeout(() => { tapTimer.current = null; togglePlay(); }, DOUBLE_TAP_MS);
      return;
    }
    clearTimeout(tapTimer.current);
    tapTimer.current = null;
    if (isAuthed) setBurst((n) => n + 1);
    if (!short.liked) onLike(); // asks guests to sign in
  };

  const share = async () => {
    const type = navigator.share ? "native" : "copy_link";
    const shared = await shareLink({ title: shortName(short), url: `${window.location.origin}/shorts/${short.id}`, toast });
    // Only a counter, so a failure isn't shown.
    if (shared) api.post(`/shorts/${short.id}/share`, { type }).catch(() => {});
  };

  const byRedHouse = !short.agent.id; // posted by a Super Admin, not a partner
  const contact = listingContactLinks({ title: short.title }, byRedHouse ? site.phone : short.agent.phone);
  const price = shortPrice(short.price);
  const { poster, url } = short.video;

  return (
    <div className="relative mx-auto h-full w-full overflow-hidden bg-neutral-900 sm:aspect-[9/16] sm:w-auto sm:rounded-2xl">
      {poster && <img src={poster} alt="" className="absolute inset-0 h-full w-full object-contain" />}
      {mounted && !failed && (
        <video
          ref={video} src={url} poster={poster || undefined} muted={muted} preload={preload}
          loop playsInline onClick={onTap}
          {...NO_DOWNLOAD}
          onPlay={() => setPaused(false)} onPause={() => active && setPaused(true)}
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full touch-manipulation object-contain"
        />
      )}
      {failed && <p className="absolute inset-x-20 top-1/2 text-center text-sm text-white">This video can&apos;t be played. Swipe to the next one.</p>}
      {active && paused && !failed && (
        <button type="button" onClick={onTap} aria-label="Play" className="touch-manipulation absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/50 p-5 text-white">
          <Play className="h-9 w-9 fill-white" />
        </button>
      )}

      {notLive && (
        <p className="absolute inset-x-4 top-28 z-10 mx-auto w-fit rounded-xl bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
          <strong className="block">{notLive}</strong>
          {short.reviewNote ? `Remarks: ${short.reviewNote}` : "Only you and Red House can see this. Sharing is off."}
        </p>
      )}
      {burst > 0 && (
        <LikeBurst key={burst} />
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

      <div className="absolute bottom-20 right-1.5 z-20 flex flex-col items-center gap-3 sm:bottom-6">
        <div className="flex flex-col items-center">
          <RailButton icon={Heart} label={short.liked ? "Unlike" : "Like"} caption={!short.counts.likes && "Like"} active={short.liked} activeClass="fill-red-500 text-red-500" onClick={onLike} disabled={Boolean(notLive)} />
          {short.counts.likes > 0 && (
            <button type="button" onClick={onShowLikes} disabled={Boolean(notLive)} aria-label={`${short.counts.likes} likes. See who liked this`} className="px-3 pb-1 pt-0.5 text-xs font-bold leading-tight text-white underline underline-offset-2 drop-shadow">
              {compactCount(short.counts.likes)}
            </button>
          )}
        </div>
        <RailButton icon={Share2} label="Share" caption="Share" onClick={share} disabled={Boolean(notLive)} />
        {contact.tel && <RailButton icon={Phone} label="Call" caption="Call" href={contact.tel} disabled={Boolean(notLive)} />}
        {contact.whatsapp && <RailButton icon={WhatsAppIcon} label="WhatsApp" caption="WhatsApp" href={contact.whatsapp} target="_blank" rel="noreferrer" disabled={Boolean(notLive)} />}
        <RailButton icon={Flag} label="Report" caption="Report" onClick={onReport} disabled={Boolean(notLive)} />
        <RailButton icon={muted ? VolumeX : Volume2} label={muted ? "Turn sound on" : "Mute"} caption="Sound" onClick={onToggleMute} />
      </div>

      <div className="absolute inset-x-0 bottom-0 z-10 p-4 pb-5 pr-[4.5rem] text-white">
        {byRedHouse ? <Logo mono className="mb-2" /> : (
          <Link to={`/agents/${short.agent.id}`} className="mb-2 inline-flex max-w-full items-center gap-2 text-white hover:text-white">
            <Avatar src={short.agent.avatar} alt="" className="h-9 w-9 ring-2 ring-white/60" />
            <span className="truncate text-sm font-semibold">{short.agent.name}</span>
          </Link>
        )}
        {short.title && <h2 className="line-clamp-2 text-base font-bold leading-snug text-white">{short.title}</h2>}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm">
          {price && <span className="font-bold">{price}</span>}
          {short.location && <span className="inline-flex items-center gap-1 text-white/90"><MapPin className="h-3.5 w-3.5" />{short.location}</span>}
          <span className="inline-flex items-center gap-1 text-white/75"><Eye className="h-3.5 w-3.5" />{compactCount(short.counts.views)}</span>
        </div>
        {short.caption && (
          <button
            type="button" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}
            className={cn("mt-1.5 block w-full whitespace-pre-line text-left text-sm text-white/90", expanded ? "max-h-40 overflow-y-auto" : "line-clamp-2")}
          >
            {short.caption}
          </button>
        )}
        {short.listing && (
          <Link to={`/${short.listing.kind === "project" ? "property" : short.listing.kind}/${short.listing.slug}`} className="mt-3 inline-block rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink hover:text-ink">
            View details
          </Link>
        )}
      </div>

      <div className="absolute inset-x-0 bottom-0 z-10 h-1 bg-white/25"><div ref={bar} className="h-full origin-left bg-red-600" style={{ transform: "scaleX(0)" }} /></div>
      {active && !paused && <button type="button" onClick={togglePlay} className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-20 focus:text-white"><Pause className="inline h-4 w-4" /> Pause</button>}
    </div>
  );
}
