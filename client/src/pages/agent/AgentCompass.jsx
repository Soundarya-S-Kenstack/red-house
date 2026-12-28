import LiveCompass from "../../components/common/LiveCompass";

export default function AgentCompass() {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-ink">Compass</h1>
      <div className="max-w-xl rounded-2xl border border-line bg-white p-5 sm:p-8">
        <LiveCompass />
      </div>
    </div>
  );
}
