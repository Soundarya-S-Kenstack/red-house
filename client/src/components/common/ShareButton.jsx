import { useEffect, useRef, useState } from "react";
import { AtSign, Copy, Globe, Mail, MessageCircle, MessageSquare, Send, Share2 } from "lucide-react";
import Button from "./Button";
import { useUiStore } from "../../store/useUiStore";

/**
 * Share a listing through the device's own share sheet (every installed app
 * and contact), with the full overview text and photos. Browsers without a
 * share sheet (e.g. Firefox on a computer) get a menu of common targets
 * carrying the same text.
 */
export default function ShareButton({ title, text, files = [], url, size = "sm", className = "" }) {
  const toast = useUiStore((s) => s.showToast);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const share = async () => {
    if (navigator.share) {
      // Photos (with the details poster) where the browser can share files;
      // some targets drop files, so the text always goes with them.
      const withFiles = files.length && navigator.canShare?.({ files });
      try {
        await navigator.share(withFiles ? { title, text, files } : { title, text });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
        if (withFiles) {
          try { await navigator.share({ title, text }); return; } catch (e) { if (e?.name === "AbortError") return; }
        }
      }
    }
    setOpen((v) => !v);
  };

  const full = url && !text?.includes(url) ? `${text}\n\n${url}` : text;
  const enc = encodeURIComponent(full);
  const encUrl = encodeURIComponent(url || "");
  const targets = [
    { label: "WhatsApp", icon: MessageCircle, href: `https://wa.me/?text=${enc}` },
    { label: "Telegram", icon: Send, href: `https://t.me/share/url?url=${encUrl}&text=${encodeURIComponent(text)}` },
    { label: "Email", icon: Mail, href: `mailto:?subject=${encodeURIComponent(title || "")}&body=${enc}` },
    { label: "SMS", icon: MessageSquare, href: `sms:?&body=${enc}` },
    url && { label: "Facebook", icon: Globe, href: `https://www.facebook.com/sharer/sharer.php?u=${encUrl}` },
    { label: "X (Twitter)", icon: AtSign, href: `https://twitter.com/intent/tweet?text=${encodeURIComponent((title || text).slice(0, 200))}${url ? `&url=${encUrl}` : ""}` },
    url && { label: "LinkedIn", icon: Globe, href: `https://www.linkedin.com/sharing/share-offsite/?url=${encUrl}` },
  ].filter(Boolean);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(full);
      toast("Details copied", "success");
    } catch {
      toast("Couldn't copy", "danger");
    }
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative inline-block">
      <Button
        variant="outline"
        size={size}
        className={className}
        leftIcon={<Share2 className="h-4 w-4" />}
        onClick={share}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        Share
      </Button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-2 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
          {targets.map(({ label, icon: Icon, href }) => (
            <a
              key={label}
              role="menuitem"
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-sm text-ink hover:bg-surface-muted"
            >
              <Icon className="h-4 w-4 text-ink-secondary" /> {label}
            </a>
          ))}
          <button
            type="button"
            role="menuitem"
            onClick={copy}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-ink hover:bg-surface-muted"
          >
            <Copy className="h-4 w-4 text-ink-secondary" /> Copy details
          </button>
        </div>
      )}
    </div>
  );
}
