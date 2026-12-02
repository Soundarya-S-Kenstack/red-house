import AgentProfileQr from "../../components/agent/AgentProfileQr";

/** The partner's profile QR code on its own page (mobile home grid tile). */
export default function AgentQr() {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-ink">
        QR Code <span lang="ta" className="text-lg font-bold text-ink-muted">QR கோட்</span>
      </h1>
      <div className="max-w-md">
        <AgentProfileQr />
      </div>
    </div>
  );
}
