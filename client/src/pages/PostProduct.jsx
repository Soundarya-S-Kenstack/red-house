import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import Button from "../components/common/Button";
import { CompactHeader, SubmitBar } from "../components/postproperty/CompactFormLayout";
import CustomerContactField from "../components/postproperty/CustomerContactField";
import { CUSTOMER_PHONE_INVALID, isMobile } from "../hooks/useAccountContact";
import ProductFormFields from "../components/postproperty/ProductFormFields";
import { emptyProductForm, productProblems, buildProductPayload } from "../lib/productForm";
import { useUiStore } from "../store/useUiStore";
import { useScrollToTop } from "../hooks/useScrollToTop";
import { useCatalogStore } from "../store/useCatalogStore";
import { api, ApiError } from "../lib/api";

/**
 * Product posting — single compact page. The field body is shared with the
 * super-admin listing modal (ProductFormFields) so both surfaces stay in sync.
 */
export default function PostProduct() {
  const [f, setF] = useState(emptyProductForm);
  const [customerPhone, setCustomerPhone] = useState(""); // Super Admin only
  const [submitting, setSubmitting] = useState(false);
  const [published, setPublished] = useState(false);
  const [touched, setTouched] = useState(false);
  const toast = useUiStore((s) => s.showToast);
  const invalidate = useCatalogStore((s) => s.invalidate);
  const navigate = useNavigate();

  // Publishing swaps the form for the confirmation card, from a submit bar
  // at the very bottom of a long single-page form.
  useScrollToTop(published);

  const reset = () => { setF(emptyProductForm); setCustomerPhone(""); setPublished(false); setTouched(false); };

  const submit = async () => {
    setTouched(true);
    const errs = productProblems(f);
    if (customerPhone && !isMobile(customerPhone)) errs.unshift(CUSTOMER_PHONE_INVALID);
    if (errs.length) {
      toast(errs[0], "danger");
      return;
    }

    setSubmitting(true);
    try {
      await api.post("/products", { ...buildProductPayload(f), ...(customerPhone && { contactPhone: customerPhone }) });
      // Drop the cached list so /products shows the new listing immediately
      // instead of only after a full page reload.
      invalidate("products");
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
        <CompactHeader title="Product Listed" onBack={() => navigate("/products")} />
        <div className="mx-auto max-w-2xl px-4 py-10">
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" strokeWidth={2.5} />
            </div>
            {/* Products go live immediately (no admin approval), so
                "Submitted for review" would promise a step that never
                happens — same reasoning as PostService. */}
            <h3 className="mt-5 text-xl font-extrabold text-slate-900">Product listed!</h3>
            <p className="mt-2 text-sm text-slate-600">
              Your product is live and visible to buyers across Tamil Nadu.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3 flex-wrap">
              <Button onClick={reset} variant="outline">Post another</Button>
              <Link to="/products" className="btn-primary btn-md">Browse products →</Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <CompactHeader
        title="Upload Product"
        subtitle="Sell a product — free"
        onBack={() => navigate(-1)}
      />

      <div className="mx-auto max-w-2xl px-4 py-4 space-y-3.5">
        <CustomerContactField value={customerPhone} onChange={setCustomerPhone} />
        <ProductFormFields f={f} setF={setF} showErr={touched} />
      </div>

      <SubmitBar
        onSubmit={submit}
        onCancel={() => navigate(-1)}
        submitting={submitting}
        submitLabel="Submit Product"
      />
    </div>
  );
}
