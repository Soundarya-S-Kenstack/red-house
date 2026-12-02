import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import Container from "../components/common/Container";
import Button from "../components/common/Button";
import PgWizard from "../components/postproperty/PgWizard";
import ExpiryNotice from "../components/postproperty/ExpiryNotice";
import { useScrollToTop } from "../hooks/useScrollToTop";

export default function PostPg() {
  const nav = useNavigate();
  const [created, setCreated] = useState(null);
  useScrollToTop(Boolean(created));

  return (
    <Container className="py-8">
      {created ? (
        <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-xl">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 shadow-inner">
            <CheckCircle2 className="h-10 w-10" strokeWidth={2.5} />
          </div>
          <h3 className="mt-6 text-2xl font-extrabold text-slate-900 sm:text-3xl">PG / Hostel published!</h3>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Your PG / Hostel is live and visible to tenants across Tamil Nadu.
          </p>
          <ExpiryNotice expiresAt={created?.expiresAt} className="mt-6 text-left" />
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Button onClick={() => setCreated(null)} leftIcon={<ArrowLeft className="h-4 w-4" />} variant="outline">
              Post another
            </Button>
            {created?.slug
              ? <Link to={`/property/${created.slug}`} className="btn-primary btn-md">View listing →</Link>
              : <Link to="/pg" className="btn-primary btn-md">View all PGs →</Link>}
          </div>
        </div>
      ) : (
        <>
          <div className="mb-6">
            <h1 className="text-3xl font-extrabold text-slate-900">Post a PG / Hostel</h1>
            <p className="mt-1 text-sm text-slate-500">
              Add your PG or hostel, the sharing options with their rent, and amenities.
            </p>
          </div>
          <PgWizard onDone={(listing) => setCreated(listing || {})} onBack={() => nav("/")} />
        </>
      )}
    </Container>
  );
}
