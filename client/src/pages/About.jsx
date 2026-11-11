import Container from "../components/common/Container";
import { Award, HeartHandshake, MapPinned, ShieldCheck } from "lucide-react";

const stats = [
  { k: "80K+", v: "Verified listings" },
  { k: "38", v: "TN districts" },
  { k: "2,500+", v: "Local agents" },
  { k: "4.7★", v: "Customer rating" },
];

const values = [
  { icon: MapPinned, t: "Local-first", d: "Every listing tied to a Tamil Nadu neighborhood we know." },
  { icon: ShieldCheck, t: "RERA transparent", d: "We surface RERA IDs, verification status, and legal warnings upfront." },
  { icon: HeartHandshake, t: "Fair to owners", d: "No hidden brokerage. Sell/rent free with owner-verified badges." },
  { icon: Award, t: "Trusted channel partners", d: "Channel partners rated by real transactions, not paid rankings." },
];

export default function About() {
  return (
    <Container className="py-10 space-y-14">
      <section className="text-center max-w-3xl mx-auto">
        <h1 className="text-3xl md:text-4xl font-bold">Red House — Built for Tamil Nadu</h1>
        <p className="mt-4 text-ink-secondary">
          From Chennai's OMR skyline to the coastal calm of Kanyakumari, we're a real estate platform focused exclusively on Tamil Nadu. Every listing is curated, every agent is local, and every project we surface is checked against RERA.
        </p>
      </section>
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.v} className="card p-6 text-center">
            <div className="text-3xl font-extrabold text-brand-accent">{s.k}</div>
            <div className="text-sm text-ink-secondary mt-1">{s.v}</div>
          </div>
        ))}
      </section>
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {values.map((v) => {
          const Icon = v.icon;
          return (
            <div key={v.t} className="card p-6">
              <Icon className="w-6 h-6 text-brand" />
              <h3 className="mt-3 font-semibold">{v.t}</h3>
              <p className="mt-1 text-sm text-ink-secondary">{v.d}</p>
            </div>
          );
        })}
      </section>
      <section className="card p-8 bg-hero-gradient text-white">
        <h2 className="text-2xl font-bold">Our story</h2>
        <p className="mt-3 text-white/70 max-w-3xl">
          Named after the Chola dynasty that built enduring cities and temples across Tamil Nadu, Red House brings that same sense of place, permanence, and pride to modern real estate. We help you find a home that belongs — not just a house that fits.
        </p>
      </section>
    </Container>
  );
}
