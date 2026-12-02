import { useState } from "react";
import Modal from "../common/Modal";
import Input from "../common/Input";
import Button from "../common/Button";
import { api, ApiError } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";

const ENDPOINTS = {
  property: "/properties",
  project: "/projects",
  product: "/products",
  service: "/services",
};

/**
 * Lightweight "Update Listing" editor — covers the fields common to every
 * listing kind (title/business name, description, price) via the same PUT
 * endpoints the full posting wizards use. Editing sends Sell/Rent/Project
 * listings back to "pending" for re-approval (server-enforced).
 */
export default function QuickEditModal({ item, onClose, onSaved }) {
  const isService = item.listingKind === "service";
  const isProduct = item.listingKind === "product";
  // PG rent comes from its sharing options and a JV has no price at all, so
  // neither gets a single price box here.
  const hasPrice = !isService && !["pg", "jv"].includes(item.listingType);
  const [title, setTitle] = useState(isService ? item.businessName : item.title);
  const [description, setDescription] = useState(item.description || "");
  const [price, setPrice] = useState(isProduct ? item.price : item.priceMin || item.monthlyRent || "");
  const [busy, setBusy] = useState(false);
  const toast = useUiStore((s) => s.showToast);

  const save = async () => {
    setBusy(true);
    try {
      const payload = { description };
      if (isService) payload.businessName = title;
      else payload.title = title;

      if (!hasPrice && !isService) { /* price not editable here */ }
      else if (isProduct) payload.price = Number(price);
      else if (item.listingKind === "property" && item.listingType === "rent") payload.monthlyRent = Number(price);
      else if (item.listingKind !== "service") payload.price = Number(price);

      const updated = await api.put(`${ENDPOINTS[item.listingKind]}/${item.id}`, payload);
      toast("Listing updated", "success");
      onSaved({ ...updated, listingKind: item.listingKind });
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not update listing", "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Edit listing" size="sm">
      <div className="space-y-3">
        <Input label={isService ? "Business name" : "Title"} value={title} onChange={(e) => setTitle(e.target.value)} />
        {hasPrice && (
          <Input label="Price (₹)" type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
        )}
        <div>
          <label className="block text-sm font-medium mb-1">Description</label>
          <textarea
            className="w-full border border-line rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand min-h-[90px]"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <Button className="w-full" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button>
      </div>
    </Modal>
  );
}
