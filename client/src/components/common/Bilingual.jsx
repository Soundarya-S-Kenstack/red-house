import { cn } from "../../lib/cn";
import { hasTamil, joinPairs, pairFromMaster, pairOf } from "../../lib/bilingual";

/**
 * Renders one master-data value in English with its Tamil underneath.
 *
 * Used for *master data only* — district, city, locality, property type,
 * sub-category, facing, furnishing, area unit, amenities. Free text the user
 * typed (title, description, address, brand) has no translation and is
 * rendered directly by its own component.
 *
 * When the master row has no Tamil yet — most `areas` rows still have a NULL
 * name_ta — only the English line renders, with no separator and no
 * placeholder, so a partially translated table never shows a gap.
 *
 * The Tamil run is marked `lang="ta"`, which drives the Noto Sans Tamil rule
 * in index.css and tells screen readers to switch voice.
 */
export function BilingualText({
  pair,
  as: Tag = "span",
  className,
  taClassName,
  inline = false,
  separator = " · ",
}) {
  const en = pair?.en ?? "";
  const ta = pair?.ta ?? "";
  if (!en && !ta) return null;
  if (!hasTamil({ en, ta })) {
    return <Tag className={className}>{en}</Tag>;
  }

  // Inline mode keeps both languages on one line — for tight spots like a chip
  // or a breadcrumb where a second line would break the rhythm.
  if (inline) {
    return (
      <Tag className={className}>
        {en}
        <span className="text-ink-muted">{separator}</span>
        <span lang="ta" className={taClassName}>{ta}</span>
      </Tag>
    );
  }

  return (
    <Tag className={cn("flex flex-col", className)}>
      <span>{en}</span>
      <span lang="ta" className={cn("text-[0.85em] leading-snug text-ink-muted", taClassName)}>
        {ta}
      </span>
    </Tag>
  );
}

/**
 * `<BilingualText>` for a value that lives on an API row under the
 * `<field>` / `<field>Ta` convention — the shape every listing and detail
 * endpoint returns.
 */
export function BilingualField({ row, field, ...rest }) {
  return <BilingualText pair={pairOf(row, field)} {...rest} />;
}

/**
 * Several master values joined into one line in both languages, e.g.
 * locality + city + district. Untranslated parts fall back to their English
 * name inside the Tamil line so it never shows a hole.
 */
export function BilingualJoin({ row, fields, separator = ", ", ...rest }) {
  return <BilingualText pair={joinPairs(row, fields, separator)} {...rest} />;
}

/**
 * A value stored as a plain English string rather than a foreign key —
 * `facing`, `furnishing`, `areaUnit`, amenity codes — resolved against the
 * master list it came from so its Tamil can be shown.
 */
export function BilingualMaster({ rows, value, matchKeys, ...rest }) {
  return <BilingualText pair={pairFromMaster(rows, value, matchKeys)} {...rest} />;
}
