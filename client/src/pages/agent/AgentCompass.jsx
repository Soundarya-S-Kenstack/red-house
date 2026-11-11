import { useState } from "react";
import CompassPicker from "../../components/common/CompassPicker";

export default function AgentCompass() {
  const [facing, setFacing] = useState("");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-ink">Compass</h1>
      </div>

      <div className="rounded-2xl border border-line bg-white p-5 max-w-xl">
        <CompassPicker value={facing} onChange={setFacing} />
      </div>
    </div>
  );
}
