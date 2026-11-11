import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, Download, ExternalLink, QrCode, Share2 } from "lucide-react";
import { api } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import { agentProfileUrl } from "../../lib/agentProfile";

const QR_OPTIONS = { errorCorrectionLevel: "M", margin: 1, color: { dark: "#0F172A", light: "#FFFFFF" } };

/**
 * A printable card: name on top, the QR code, and a scan prompt, so the
 * downloaded image makes sense on its own (visiting card, WhatsApp status,
 * a print-out at a site office).
 */
async function renderQrCard(url, name) {
  const W = 640, PAD = 48, QR = W - PAD * 2;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = QR + 260;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#0F172A";
  ctx.textAlign = "center";
  ctx.font = "bold 34px system-ui, sans-serif";
  ctx.fillText(name || "Red House Channel Partner", W / 2, 72, W - PAD * 2);
  ctx.fillStyle = "#DC2626";
  ctx.font = "600 20px system-ui, sans-serif";
  ctx.fillText("Channel Partner · Red House", W / 2, 106);

  const qr = document.createElement("canvas");
  await QRCode.toCanvas(qr, url, { ...QR_OPTIONS, width: QR });
  ctx.drawImage(qr, PAD, 132, QR, QR);

  ctx.fillStyle = "#334155";
  ctx.font = "600 22px system-ui, sans-serif";
  ctx.fillText("Scan to view my properties", W / 2, 132 + QR + 48);
  ctx.fillStyle = "#64748B";
  ctx.font = "18px system-ui, sans-serif";
  ctx.fillText(url.replace(/^https?:\/\//, ""), W / 2, 132 + QR + 82, W - PAD * 2);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

const ACTION = "h-9 px-3 rounded-lg border border-line text-xs font-bold text-ink-secondary hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 disabled:opacity-50";

/**
 * QR code for an agent's public profile with Download / Share QR (and, on the
 * agent's own dashboard, Copy link / View profile). Clients scan it to open
 * the agent's Red House profile with all their listings.
 */
export function ProfileQrPanel({ agent, showLinkActions = true, className }) {
  const toast = useUiStore((s) => s.showToast);
  const [qr, setQr] = useState(null);
  const [card, setCard] = useState(null);

  const url = agent ? agentProfileUrl(agent) : null;

  useEffect(() => {
    if (!url) return undefined;
    let cancelled = false;
    QRCode.toDataURL(url, { ...QR_OPTIONS, width: 360 }).then((d) => { if (!cancelled) setQr(d); }).catch(() => {});
    // The share/download image is built ahead of time so Share can start
    // straight from the tap (Safari rejects a share that runs after an await).
    renderQrCard(url, agent?.name).then((blob) => { if (!cancelled) setCard(blob); }).catch(() => {});
    return () => { cancelled = true; };
  }, [url, agent?.name]);

  const fileName = `redhouse-profile-qr-${agent?.id ?? ""}.png`;

  const download = () => {
    if (!card) return;
    const href = URL.createObjectURL(card);
    const a = Object.assign(document.createElement("a"), { href, download: fileName });
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  };

  // Where files can be shared (phones, Chrome/Edge on Windows) the QR image
  // itself is shared; elsewhere WhatsApp opens with the link.
  const share = async () => {
    const text = `View ${agent.name}'s properties on Red House:\n${url}`;
    const files = card ? [new File([card], fileName, { type: "image/png" })] : [];
    if (files.length && navigator.canShare?.({ files })) {
      try {
        await navigator.share({ title: agent.name, text, files });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast("Profile link copied", "success");
    } catch {
      toast("Couldn't copy the link", "danger");
    }
  };

  return (
    <div className={className || "flex flex-col items-center gap-4"}>
      <div className="w-44 h-44 shrink-0 rounded-xl border border-line p-2 bg-white">
        {qr ? <img src={qr} alt={`QR code for ${agent?.name || "this"} Red House profile`} className="w-full h-full" /> : <div className="w-full h-full skeleton rounded-lg" />}
      </div>
      <div className="w-full grid grid-cols-2 gap-2">
        <button type="button" className={ACTION} onClick={download} disabled={!card}>
          <Download className="w-3.5 h-3.5" /> Download
        </button>
        <button type="button" className={ACTION} onClick={share} disabled={!url}>
          <Share2 className="w-3.5 h-3.5" /> Share QR
        </button>
        {showLinkActions && (
          <>
            <button type="button" className={ACTION} onClick={copy} disabled={!url}>
              <Copy className="w-3.5 h-3.5" /> Copy link
            </button>
            <a href={url || undefined} target="_blank" rel="noopener noreferrer" className={ACTION} aria-disabled={!url}>
              <ExternalLink className="w-3.5 h-3.5" /> View profile
            </a>
          </>
        )}
      </div>
    </div>
  );
}

/** Dashboard card: the signed-in agent's own profile QR code. */
export default function AgentProfileQr() {
  const [agent, setAgent] = useState(undefined);

  useEffect(() => {
    api.get("/agents/me").then(setAgent).catch(() => setAgent(null));
  }, []);

  if (agent === null) return null; // no agent profile, so nothing to link to

  return (
    <div className="bg-white border border-line rounded-2xl p-5">
      <div className="flex items-center gap-2 mb-1">
        <QrCode className="w-4 h-4 text-brand" />
        <h2 className="text-[15px] font-bold text-ink">My Profile QR Code</h2>
      </div>
      <p className="text-xs text-ink-secondary mb-4">
        Clients scan this to open your Red House profile and see all your listings.
      </p>
      <ProfileQrPanel agent={agent} className="flex flex-col sm:flex-row xl:flex-col items-center gap-4" />
    </div>
  );
}
