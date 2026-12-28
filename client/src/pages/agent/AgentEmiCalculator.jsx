import EmiCalculator from "../../components/common/EmiCalculator";

export default function AgentEmiCalculator() {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-ink">EMI Calculator</h1>
      <EmiCalculator amount={5000000} />
    </div>
  );
}
