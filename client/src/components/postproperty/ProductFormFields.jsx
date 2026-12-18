import { FileText, Image as ImageIcon, IndianRupee, ListChecks, Package, ShoppingBag } from "lucide-react";
import Input from "../common/Input";
import Select from "../common/Select";
import Chip from "../common/Chip";
import CategoryPicker from "./CategoryPicker";
import ImageUploader from "./ImageUploader";
import { Section, Row, RepeatList, Field } from "./CompactFormLayout";
import { formatINR } from "../../lib/format";
import { MAX_TITLE, MAX_ITEM_NAME, productTitleError, effectivePrice } from "../../lib/productForm";
import { useProductUnits } from "../../hooks/useMasterData";
import { bilingualLabel, tamilForValue } from "../../lib/bilingual";

/**
 * The product form body — every field, grouped into compact cards. Shared by
 * the public /post-product page and the super-admin listing modal so both
 * show an identical field set and layout.
 */
export default function ProductFormFields({ f, setF, showErr }) {
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const titleErr = productTitleError(f.title);
  // Units come from the `product_units` master table so an admin can add or
  // translate one without a code change. `products.unit` stores the English
  // name, so that — not `code` — is the option value and the Tamil lookup key.
  const productUnits = useProductUnits();
  const price = effectivePrice(f);

  const setItem = (i, patch) => setF((s) => ({ ...s, items: s.items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)) }));
  const addItem = () => setF((s) => ({ ...s, items: [...s.items, { name: "", price: "" }] }));
  const removeItem = (i) => setF((s) => ({ ...s, items: s.items.filter((_, idx) => idx !== i) }));

  return (
    <>
      <Section icon={Package} title="Product Details" tint="blue">
        <CategoryPicker
          endpoint="/master/product-categories"
          value={f}
          onChange={(patch) => setF((s) => ({ ...s, ...patch }))}
        />
        <Input
          label="Product Name *"
          value={f.title}
          onChange={(e) => set("title", e.target.value)}
          placeholder="e.g., Premium 3-Seater Fabric Sofa"
          maxLength={MAX_TITLE}
          error={showErr && !f.title.trim() ? "Product name is required" : titleErr || undefined}
        />
        <Row>
          <Input label="Brand" value={f.brand} onChange={(e) => set("brand", e.target.value)} placeholder="e.g., Godrej" />
          <Field label="Condition">
            <div className="flex gap-2 pt-0.5">
              <Chip active={f.condition === "New"} onClick={() => set("condition", "New")}>New</Chip>
              <Chip active={f.condition === "Used"} onClick={() => set("condition", "Used")}>Used</Chip>
            </div>
          </Field>
        </Row>
      </Section>

      <Section icon={IndianRupee} title="Pricing" tint="indigo">
        <Row>
          <Input
            label="Price (₹) *"
            type="number"
            value={f.price}
            onChange={(e) => set("price", e.target.value)}
            error={showErr && !(price > 0) ? "Price is required" : undefined}
            hint={!(Number(f.price) > 0) && price > 0 ? `Using lowest product price ${formatINR(price)}` : undefined}
          />
          <Input
            label="Discount Price (₹)"
            type="number"
            value={f.discountPrice}
            onChange={(e) => set("discountPrice", e.target.value)}
            error={
              f.discountPrice && Number(f.discountPrice) > price
                ? "Higher than price"
                : undefined
            }
          />
        </Row>
        {price > 0 && (
          <p className="text-sm font-extrabold text-brand bg-brand-light px-3 py-1.5 rounded-lg inline-block">
            {formatINR(price)}
          </p>
        )}
        <Select
          label="Unit"
          value={f.unit}
          onChange={(e) => set("unit", e.target.value)}
          options={(productUnits || []).map((u) => ({ value: u.name, label: bilingualLabel(u) }))}
          hint={tamilForValue(productUnits, f.unit, "name")}
          hintLang="ta"
        />
      </Section>

      {/* Several products in one listing, each with a name and price — the
          product counterpart of a service's pricing plans. */}
      <Section icon={ShoppingBag} title="Products" tint="amber">
        <p className="text-xs text-slate-500 -mt-1">
          Selling more than one product? Add each one with its own price.
        </p>
        <div className="space-y-3">
          {f.items.map((it, i) => {
            const missingName = showErr && !it.name.trim() && Number(it.price) > 0;
            return (
              <div key={i} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-700">
                    <span className="w-6 h-6 rounded-lg bg-amber-100 text-amber-700 text-xs font-extrabold flex items-center justify-center">{i + 1}</span>
                    Product {i + 1}
                  </span>
                  {f.items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(i)}
                      aria-label={`Remove product ${i + 1}`}
                      className="p-1.5 rounded-lg text-slate-400 transition hover:bg-white hover:text-danger"
                    >
                      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
                    </button>
                  )}
                </div>
                <Row>
                  <Input
                    placeholder="Product Name"
                    value={it.name}
                    maxLength={MAX_ITEM_NAME}
                    onChange={(e) => setItem(i, { name: e.target.value })}
                    error={missingName ? "Name is required" : undefined}
                  />
                  <Input placeholder="Price (₹)" type="number" value={it.price} onChange={(e) => setItem(i, { price: e.target.value })} />
                </Row>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          onClick={addItem}
          className="w-full h-10 rounded-lg border border-emerald-500/60 bg-emerald-50 text-sm font-bold text-emerald-700 transition hover:bg-emerald-100 inline-flex items-center justify-center gap-2"
        >
          <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M12 8v8M8 12h8" strokeLinecap="round" /></svg>
          Add Another Product
        </button>
      </Section>

      <Section icon={FileText} title="Description" tint="purple">
        <Field label="Description">
          <textarea
            value={f.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="Describe the product, its dimensions, and anything a buyer should know..."
            className="w-full min-h-[110px] rounded-lg border border-line-strong bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-muted outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/30"
          />
        </Field>
      </Section>

      <Section icon={ImageIcon} title="Product Images" tint="green">
        <ImageUploader
          images={f.images}
          onChange={(v) => set("images", v)}
          min={0}
          max={10}
          uploadPath="/uploads/product-image"
        />
      </Section>

      <Section icon={ListChecks} title="Specifications" tint="teal">
        <RepeatList
          items={f.features}
          onChange={(v) => set("features", v)}
          placeholder="e.g., Material: Solid Wood"
        />
      </Section>
    </>
  );
}
