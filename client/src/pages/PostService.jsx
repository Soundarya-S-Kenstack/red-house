import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import Button from "../components/common/Button";
import { CompactHeader, SubmitBar } from "../components/postproperty/CompactFormLayout";
import CustomerContactField from "../components/postproperty/CustomerContactField";
import { CUSTOMER_PHONE_INVALID, isMobile } from "../hooks/useAccountContact";
import ServiceFormFields from "../components/postproperty/ServiceFormFields";
import { emptyServiceForm, serviceProblems, buildServicePayload } from "../lib/serviceForm";
import { useUiStore } from "../store/useUiStore";
import { useScrollToTop } from "../hooks/useScrollToTop";
import { useCatalogStore } from "../store/useCatalogStore";
import { useAuth } from "../hooks/useAuth";
import { api, ApiError } from "../lib/api";

/**
 * Service posting — single compact page. The field body is shared with the
 * super-admin listing modal (ServiceFormFields) so both surfaces stay in sync.
 */
export default function PostService() {
  const [f, setF] = useState(emptyServiceForm);
  const [customerPhone, setCustomerPhone] = useState(""); // Super Admin only
  const [submitting, setSubmitting] = useState(false);
  const [published, setPublished] = useState(false);
  const [touched, setTouched] = useState(false);
  const toast = useUiStore((s) => s.showToast);
  const invalidate = useCatalogStore((s) => s.invalidate);
  const { user, isAgent } = useAuth();
  const navigate = useNavigate();

  // Business details come from the signed-in account rather than being retyped:
  // agents get their registered agency name and contact details from
  // /agents/me, and everyone else falls back to their own account details.
  // Only blank fields are filled, so anything already typed is never
  // overwritten — and each field stays editable afterwards.
  useEffect(() => {
    const prefill = (patch) =>
      setF((s) => {
        const next = { ...s };
        for (const [k, v] of Object.entries(patch)) {
          if (v && !next[k]) next[k] = v;
        }
        return next;
      });

    if (!isAgent) {
      if (user) {
        prefill({
          businessName: user.name || "",
          contactPhone: user.phone || "",
          contactEmail: user.email || "",
        });
      }
      return;
    }

    let alive = true;
    api.get("/agents/me")
      .then((data) => {
        if (!alive) return;
        prefill({
          // `name` is the agency name where one is registered, falling back to
          // the account holder's own name — exactly what a business name is.
          businessName: data.name || data.agency || user?.name || "",
          contactPhone: data.phone || user?.phone || "",
          contactEmail: data.email || user?.email || "",
        });
      })
      // Not-yet-registered agents 404 here; the account-level fallback still
      // gives them something better than an empty form.
      .catch(() => {
        if (!alive || !user) return;
        prefill({
          businessName: user.name || "",
          contactPhone: user.phone || "",
          contactEmail: user.email || "",
        });
      });
    return () => { alive = false; };
  }, [isAgent, user]);

  // Publishing swaps the form for the confirmation card, from a submit bar
  // at the very bottom of a long single-page form.
  useScrollToTop(published);

  const reset = () => { setF(emptyServiceForm); setCustomerPhone(""); setPublished(false); setTouched(false); };

  const submit = async () => {
    setTouched(true);
    const errs = serviceProblems(f);
    if (customerPhone && !isMobile(customerPhone)) errs.unshift(CUSTOMER_PHONE_INVALID);
    if (errs.length) {
      toast(errs[0], "danger");
      return;
    }

    setSubmitting(true);
    try {
      await api.post("/services", { ...buildServicePayload(f), ...(customerPhone && { contactPhone: customerPhone }) });
      // Services publish immediately (no admin approval), so the new listing
      // must show up on /services right away — drop the cached list rather
      // than leaving the poster to wonder where their service went.
      invalidate("services");
      setPublished(true);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not submit listing", "danger");
    } finally {
      setSubmitting(false);
    }
  };

  if (published) {
    return (
      <div className="min-h-screen bg-slate-50">
        <CompactHeader title="Service Listed" onBack={() => navigate("/services")} />
        <div className="mx-auto max-w-2xl px-4 py-10">
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" strokeWidth={2.5} />
            </div>
            {/* Services go live immediately (no admin approval), so "Submitted
                for review" would promise an approval step that never happens. */}
            <h3 className="mt-5 text-xl font-extrabold text-slate-900">Service listed!</h3>
            <p className="mt-2 text-sm text-slate-600">
              Your service is live and visible to customers across Tamil Nadu.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3 flex-wrap">
              <Button onClick={reset} variant="outline">List another</Button>
              <Link to="/services" className="btn-primary btn-md">Browse services →</Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <CompactHeader
        title="Upload Service"
        subtitle="List your service — free"
        onBack={() => navigate(-1)}
      />

      <div className="mx-auto max-w-2xl px-4 py-4 space-y-3.5">
        <CustomerContactField value={customerPhone} onChange={setCustomerPhone} />
        <ServiceFormFields f={f} setF={setF} showErr={touched} />
      </div>

      <SubmitBar
        onSubmit={submit}
        onCancel={() => navigate(-1)}
        submitting={submitting}
        submitLabel="Submit Service"
      />
    </div>
  );
}
