import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, MapPin, MessageCircle, Phone } from "lucide-react";
import Container from "../components/common/Container";
import Input from "../components/common/Input";
import LocationSelects from "../components/postproperty/LocationSelects";
import Button from "../components/common/Button";
import { site } from "../config/site";

const offices = [
  { city: "Coimbatore Office", address: site.address, phone: site.phone },
];

const telHref = `tel:${site.phone.replace(/\s/g, "")}`;

export default function Contact() {
  const [params] = useSearchParams();
  const subject = params.get("subject") || "";
  const [f, setF] = useState({
    name: "",
    email: "",
    phone: "",
    districtId: "",
    district: "",
    cityId: "",
    city: "",
    message: subject ? `${subject}\n\n` : "",
  });
  const [errors, setErrors] = useState({});
  const [sent, setSent] = useState(false);

  const set = (k, v) => {
    setF((s) => ({ ...s, [k]: v }));
    setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e)); // clear as the user corrects
  };

  // There is no general-enquiry endpoint: the `enquiries` table requires a
  // listing_id (property|project), so a site-wide contact form cannot post to
  // it. There is no public inbox either, so hand off to the team's WhatsApp
  // with the message prefilled rather than fake a success message.
  const submit = (e) => {
    e.preventDefault();
    const errs = {};
    if (!f.name.trim()) errs.name = "Required";
    if (f.email.trim() && !/^\S+@\S+\.\S+$/.test(f.email)) errs.email = "Enter valid email";
    if (!/^[6-9]\d{9}$/.test(f.phone)) errs.phone = "Enter 10-digit Indian phone";
    if (!f.message.trim()) errs.message = "Required";
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const body = [
      subject || "Website enquiry",
      "",
      `Name: ${f.name.trim()}`,
      f.email.trim() ? `Email: ${f.email.trim()}` : null,
      `Phone: +91 ${f.phone}`,
      f.district ? `Location: ${[f.city, f.district].filter(Boolean).join(", ")}` : null,
      "",
      f.message.trim(),
    ].filter((l) => l !== null).join("\n");

    window.open(`${site.socials.whatsapp}?text=${encodeURIComponent(body)}`, "_blank", "noopener");
    setSent(true);
  };

  return (
    <Container className="py-8">
      <h1 className="text-2xl font-bold">Get in Touch</h1>
      <p className="text-sm text-ink-secondary">Tamil Nadu team, ready to help you buy, sell, or rent.</p>
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-8">
        {sent ? (
          <div className="card p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-50 text-success">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-ink">Your message is ready to send</h2>
            <p className="mx-auto mt-1 max-w-sm text-sm text-ink-secondary">
              We've opened WhatsApp with your message prefilled. Send it and our
              team will reply within 24 hours. If nothing opened, message us on{" "}
              <a href={site.socials.whatsapp} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">WhatsApp</a> or
              call <a href={telHref} className="text-brand hover:underline">{site.phone}</a>.
            </p>
            <Button variant="outline" className="mt-5" onClick={() => setSent(false)}>
              Back to the form
            </Button>
          </div>
        ) : (
        <form onSubmit={submit} className="card p-6 space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Full name" value={f.name} onChange={(e) => set("name", e.target.value)} error={errors.name} />
            <Input label="Email (optional)" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} error={errors.email} />
            <Input label="Phone" prefix={<span className="text-sm text-ink-muted">+91</span>} value={f.phone} onChange={(e) => set("phone", e.target.value.replace(/\D/g,"").slice(0,10))} error={errors.phone} />
          </div>
          {/* District and city from the master location API, not a fixed list. */}
          <LocationSelects showArea={false} value={f} onChange={(patch) => setF((s) => ({ ...s, ...patch }))} />
          <div>
            <label htmlFor="contact-message" className="block text-sm font-medium mb-1">Message</label>
            <textarea id="contact-message" rows={5} value={f.message} onChange={(e) => set("message", e.target.value)} className="w-full border border-line rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand" />
            {errors.message && <p className="mt-1 text-xs text-danger">{errors.message}</p>}
          </div>
          <Button type="submit" className="w-full sm:w-auto">Send via WhatsApp</Button>
          <p className="text-xs text-ink-muted">
            This opens WhatsApp with the details prefilled. Prefer to talk? Call{" "}
            <a href={telHref} className="text-brand hover:underline">{site.phone}</a>.
          </p>
        </form>
        )}
        <div className="space-y-4">
          {offices.map((o) => (
            <div key={o.city} className="card p-5">
              <h3 className="font-semibold">{o.city}</h3>
              <div className="mt-2 text-sm text-ink-secondary space-y-1">
                <div className="flex items-start gap-2"><MapPin className="w-4 h-4 mt-0.5 shrink-0" /> {o.address}</div>
                <div className="flex items-center gap-2"><Phone className="w-4 h-4" /> <a href={telHref} className="hover:text-brand">{o.phone}</a></div>
                <div className="flex items-center gap-2"><MessageCircle className="w-4 h-4" /> <a href={site.socials.whatsapp} target="_blank" rel="noopener noreferrer" className="hover:text-brand">WhatsApp us</a></div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Container>
  );
}
