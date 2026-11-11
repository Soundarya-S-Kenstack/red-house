import { useEffect, useState } from "react";
import Select from "../common/Select";
import { api } from "../../lib/api";
import { bilingualLabel } from "../../lib/bilingual";

/**
 * Category -> Subcategory picker for Product/Service posting flows, backed
 * by the self-referencing product_categories / service_categories master
 * tables ("Category / Subcategory | From master table (self-referencing
 * parent_id for subcategories)").
 */
export default function CategoryPicker({ endpoint, value, onChange }) {
  const [topLevel, setTopLevel] = useState([]);
  const [children, setChildren] = useState([]);

  useEffect(() => { api.get(endpoint).then(setTopLevel).catch(() => setTopLevel([])); }, [endpoint]);

  useEffect(() => {
    const parent = topLevel.find((c) => c.name === value.category);
    if (!parent) return;
    api.get(endpoint, { parentId: parent.id }).then(setChildren).catch(() => setChildren([]));
  }, [value.category, topLevel, endpoint]);

  const onCategoryChange = (e) => {
    setChildren([]);
    onChange({ category: e.target.value, subcategory: "" });
  };
  const onSubcategoryChange = (e) => onChange({ subcategory: e.target.value });

  return (
    <>
      <Select
        label="Category"
        value={value.category || ""}
        onChange={onCategoryChange}
        options={[{ value: "", label: "Select category" }, ...topLevel.map((c) => ({ value: c.name, label: bilingualLabel(c) }))]}
      />
      <Select
        label="Subcategory"
        value={value.subcategory || ""}
        onChange={onSubcategoryChange}
        disabled={!value.category}
        options={[{ value: "", label: value.category ? "Select subcategory" : "Select category first" }, ...children.map((c) => ({ value: c.name, label: bilingualLabel(c) }))]}
      />
    </>
  );
}
