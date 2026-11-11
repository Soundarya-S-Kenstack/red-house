import { useMemo, useState } from "react";
import { Calculator } from "lucide-react";
import Input from "../../components/common/Input";
import { calculateEmi, formatINR } from "../../lib/format";

export default function AgentEmiCalculator() {
  const [principal, setPrincipal] = useState("5000000");
  const [rate, setRate] = useState("8.5");
  const [years, setYears] = useState("20");

  const emi = useMemo(() => {
    const p = Number(principal) || 0;
    const r = Number(rate) || 0;
    const y = Number(years) || 0;
    return calculateEmi(p, r, y);
  }, [principal, rate, years]);

  const totalPayment = emi * (Number(years) || 0) * 12;
  const totalInterest = totalPayment - (Number(principal) || 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-ink">EMI Calculator</h1>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <div className="rounded-2xl border border-line bg-white p-5 space-y-4">
          <Input label="Loan Amount (₹)" type="number" value={principal} onChange={(e) => setPrincipal(e.target.value)} />
          <Input label="Interest Rate (% p.a.)" type="number" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} />
          <Input label="Tenure (Years)" type="number" value={years} onChange={(e) => setYears(e.target.value)} />
        </div>

        <div className="rounded-2xl border border-line bg-white p-5 flex flex-col items-center justify-center gap-4 text-center">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Calculator className="w-7 h-7" />
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-ink-muted">Monthly EMI</div>
            <div className="text-3xl font-extrabold text-ink mt-1">{formatINR(emi)}</div>
          </div>
          <div className="grid grid-cols-2 gap-4 w-full pt-4 border-t border-line">
            <div>
              <div className="text-xs font-semibold text-ink-muted">Total Interest</div>
              <div className="text-sm font-extrabold text-ink mt-0.5">{formatINR(totalInterest)}</div>
            </div>
            <div>
              <div className="text-xs font-semibold text-ink-muted">Total Payment</div>
              <div className="text-sm font-extrabold text-ink mt-0.5">{formatINR(totalPayment)}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
