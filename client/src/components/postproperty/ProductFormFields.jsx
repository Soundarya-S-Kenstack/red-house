import { FileText, Image as ImageIcon, IndianRupee, ListChecks, Package } from "lucide-react";
import Input from "../common/Input";
import Select from "../common/Select";
import Chip from "../common/Chip";
import CategoryPicker from "./CategoryPicker";
import ImageUploader from "./ImageUploader";
import { Section, Row, RepeatList, Field } from "./CompactFormLayout";
import { formatINR } from "../../lib/format";
import { MAX_TITLE, productTitleError } from "../../lib/productForm";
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
            error={showErr && !(Number(f.price) > 0) ? "Price is required" : undefined}
          />
          <Input
            label="Discount Price (₹)"
            type="number"
            value={f.discountPrice}
            onChange={(e) => set("discountPrice", e.target.value)}
            error={
              f.discountPrice && Number(f.discountPrice) > Number(f.price)
                ? "Higher than price"
                : undefined
            }
          />
        </Row>
        {Number(f.price) > 0 && (
          <p className="text-sm font-extrabold text-brand bg-brand-light px-3 py-1.5 rounded-lg inline-block">
            {formatINR(Number(f.price))}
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
