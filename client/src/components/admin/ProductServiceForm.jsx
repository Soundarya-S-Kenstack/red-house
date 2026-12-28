import { useState } from "react";
import Button from "../common/Button";
import ProductFormFields from "../postproperty/ProductFormFields";
import ServiceFormFields from "../postproperty/ServiceFormFields";
import {
  emptyProductForm, seedProductForm, productProblems, buildProductPayload,
} from "../../lib/productForm";
import {
  emptyServiceForm, seedServiceForm, serviceProblems, buildServicePayload,
} from "../../lib/serviceForm";
import { adminApi } from "../../lib/adminApi";
import { useUiStore } from "../../store/useUiStore";
import CustomerContactField from "../postproperty/CustomerContactField";
import { CUSTOMER_PHONE_INVALID, isMobile, listingPhone, useAccountContact } from "../../hooks/useAccountContact";

/**
 * Super-admin product / service editor. Renders the exact same compact field
 * set as the public /post-product and /post-service pages, so an admin sees
 * every column a poster can fill — images, features and pricing plans
 * included, none of which the old sectioned form could edit.
 *
 * Status and Featured are deliberately absent: the create endpoint hardcodes
 * the initial status and neither update endpoint accepts these fields, so the
 * old selects silently did nothing. Both are changed from the listings table
 * via the dedicated approve / reject / feature actions instead.
 */
export default function ProductServiceForm({ kind, existing = null, onDone, onCancel }) {
  const isService = kind === "service";
  const isEdit = !!existing;
  const toast = useUiStore((s) => s.showToast);

  const [f, setF] = useState(() => {
    if (!existing) return isService ? emptyServiceForm : emptyProductForm;
    return isService ? seedServiceForm(existing) : seedProductForm(existing);
  });
  const [saving, setSaving] = useState(false);
  const [customerPhone, setCustomerPhone] = useState(existing?.contactPhone || "");
  // Used when no customer number is typed.
  useAccountContact(isService && !isEdit, ({ phone, email }) =>
    setF((s) => ({ ...s, contactPhone: s.contactPhone || phone, contactEmail: s.contactEmail || email })));
  const [touched, setTouched] = useState(false);

  const submit = async () => {
    setTouched(true);
    const errs = isService ? serviceProblems(f) : productProblems(f);
    if (customerPhone && !isMobile(customerPhone)) errs.unshift(CUSTOMER_PHONE_INVALID);
    if (errs.length) {
      toast(errs[0], "danger");
      return;
    }

    setSaving(true);
    try {
      const payload = isService
        ? { ...buildServicePayload(f), contactPhone: listingPhone({ ...f, customerPhone }, existing) || undefined }
        : { ...buildProductPayload(f), contactPhone: customerPhone || null };
      if (isEdit) await adminApi.updateListing(kind, existing.id, payload);
      else await adminApi.createListing(kind, payload);
      toast(`${isService ? "Service" : "Product"} ${isEdit ? "updated" : "created"}`, "success");
      onDone?.();
    } catch (e) {
      toast(e?.message || "Save failed", "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3.5">
      <CustomerContactField value={customerPhone} onChange={setCustomerPhone} />
      {isService
        ? <ServiceFormFields f={f} setF={setF} showErr={touched} />
        : <ProductFormFields f={f} setF={setF} showErr={touched} />}

      <div className="flex justify-end gap-2 pt-1">
        <Button variant="outline" size="sm" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button size="sm" onClick={submit} loading={saving}>
          {isEdit ? "Save changes" : "Create"}
        </Button>
      </div>
    </div>
  );
}
