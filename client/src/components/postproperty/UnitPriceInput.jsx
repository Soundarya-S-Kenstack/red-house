import Input from "../common/Input";
import Select from "../common/Select";
import { bilingualLabel } from "../../lib/bilingual";
import { usePriceUnits } from "../../hooks/useMasterData";

/**
 * A project's single unit price: one amount per area unit ("₹ 1,50,000 per
 * Cent"). Units come from the master Price Units list, narrowed to the
 * per-area ones — lump-sum, Lakh/Crore and per-month don't describe a rate.
 */
export default function UnitPriceInput({ amount, unit, onAmount, onUnit }) {
  const units = usePriceUnits().filter((u) => /^per_/.test(u.code) && u.code !== "per_month");
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input
        label="Unit Price (₹)"
        type="number"
        min={0}
        inputMode="decimal"
        value={amount}
        onChange={(e) => onAmount(e.target.value)}
        placeholder="e.g. 150000"
      />
      <Select
        label="Per"
        value={unit}
        onChange={(e) => onUnit(e.target.value)}
        options={units.length
          ? units.map((u) => ({ value: u.code, label: bilingualLabel(u) }))
          : [{ value: "per_sqft", label: "Per Sq. Ft." }]}
      />
    </div>
  );
}
