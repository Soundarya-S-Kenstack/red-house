import { useEffect, useState } from "react";
import { Image as ImageIcon, Upload, X, ArrowUp, ArrowDown, Eye, EyeOff, Info } from "lucide-react";
import { useUiStore } from "../../store/useUiStore";
import { adminApi } from "../../lib/adminApi";
import { api, ApiError } from "../../lib/api";
import { PageHeader, SectionHeader } from "../../components/admin/ui";
import { cn } from "../../lib/cn";

const MAX_HERO_IMAGE_MB = 5;

/**
 * Hero Banner Image — the background slider behind the homepage search bar.
 *
 * This lived at the bottom of Admin → Settings, below the profile and
 * password forms, where it was effectively undiscoverable. It now has its own
 * nav entry so changing the homepage background is a first-class action.
 */
export default function AdminHeroBanner() {
  const toast = useUiStore((s) => s.showToast);
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const load = () => {
    adminApi.heroImages()
      .then((res) => setImages(Array.isArray(res?.data) ? res.data : []))
      .catch(() => toast("Could not load hero images", "danger"))
      .finally(() => setLoading(false));
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_HERO_IMAGE_MB * 1024 * 1024) {
      return toast(`Image must be under ${MAX_HERO_IMAGE_MB}MB`, "warning");
    }
    setUploading(true);
    try {
      const { url } = await api.upload("/uploads/hero-image", file, "image");
      const nextOrder = images.length ? Math.max(...images.map((i) => i.sort_order ?? 0)) + 1 : 0;
      const created = await adminApi.createHeroImage({ imageUrl: url, sortOrder: nextOrder });
      setImages((prev) => [...prev, created.data]);
      toast("Hero image added", "success");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Upload failed", "danger");
    } finally {
      setUploading(false);
    }
  };

  const remove = async (id) => {
    if (!confirm("Remove this hero image? This can't be undone.")) return;
    try {
      await adminApi.deleteHeroImage(id);
      setImages((prev) => prev.filter((i) => i.id !== id));
      toast("Hero image removed", "success");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not remove image", "danger");
    }
  };

  // Hidden images stay in the list but are skipped by the public slider, so a
  // seasonal background can be parked without re-uploading it later.
  const toggleActive = async (img) => {
    const next = img.is_active ? 0 : 1;
    setImages((prev) => prev.map((i) => (i.id === img.id ? { ...i, is_active: next } : i)));
    try {
      await adminApi.updateHeroImage(img.id, { isActive: next });
    } catch {
      toast("Could not update visibility", "danger");
      load();
    }
  };

  const move = async (index, dir) => {
    const swapWith = index + dir;
    if (swapWith < 0 || swapWith >= images.length) return;
    const a = images[index], b = images[swapWith];
    const next = [...images];
    next[index] = b; next[swapWith] = a;
    setImages(next);
    try {
      await Promise.all([
        adminApi.updateHeroImage(a.id, { sortOrder: b.sort_order }),
        adminApi.updateHeroImage(b.id, { sortOrder: a.sort_order }),
      ]);
    } catch {
      toast("Could not save new order", "danger");
      load();
    }
  };

  const activeCount = images.filter((i) => i.is_active).length;

  return (
    <>
      <PageHeader
        title="Hero Banner Image"
        subtitle="Background images shown behind the homepage search bar."
      />

      <div className="card p-6 max-w-3xl">
        <SectionHeader title="Banner images" />
        <p className="text-xs text-ink-muted mb-4 flex items-center gap-1.5">
          <ImageIcon className="w-3.5 h-3.5 shrink-0" />
          Shown in rotation, in the order below. Use the arrows to change the sequence.
        </p>

        {/* The public site falls back to the images bundled at build time when
            no active image exists — worth saying out loud, since an admin who
            hides every image would otherwise think the change silently failed. */}
        {!loading && activeCount === 0 && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-line bg-surface-muted px-3 py-2.5 text-xs text-ink-secondary">
            <Info className="w-4 h-4 shrink-0 text-ink-muted mt-px" />
            <span>
              No visible hero images, so the homepage is using the built-in default backgrounds.
              Upload one below to replace them.
            </span>
          </div>
        )}

        {loading ? (
          <p className="text-sm text-ink-muted">Loading…</p>
        ) : (
          <div className="space-y-2.5 mb-4">
            {images.map((img, i) => (
              <div
                key={img.id}
                className={cn(
                  "flex items-center gap-3 rounded-lg border p-2 transition",
                  img.is_active ? "border-line" : "border-line bg-surface-muted/60"
                )}
              >
                <img
                  src={img.image_url}
                  alt=""
                  className={cn(
                    "h-14 w-24 rounded object-cover border border-line shrink-0",
                    !img.is_active && "opacity-40 grayscale"
                  )}
                />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-ink">
                    Position {i + 1}
                    {!img.is_active && <span className="ml-1.5 font-normal text-ink-muted">· Hidden</span>}
                  </div>
                  <div className="truncate text-[11px] text-ink-muted">{img.image_url}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0}
                    className="p-1.5 rounded hover:bg-surface-muted disabled:opacity-30" aria-label="Move up">
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === images.length - 1}
                    className="p-1.5 rounded hover:bg-surface-muted disabled:opacity-30" aria-label="Move down">
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => toggleActive(img)}
                    className="p-1.5 rounded hover:bg-surface-muted"
                    aria-label={img.is_active ? "Hide from homepage" : "Show on homepage"}
                    title={img.is_active ? "Hide from homepage" : "Show on homepage"}>
                    {img.is_active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4 text-ink-muted" />}
                  </button>
                  <button type="button" onClick={() => remove(img.id)}
                    className="p-1.5 rounded hover:bg-red-50 text-danger" aria-label="Remove image">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <label className="flex items-center justify-center gap-2 border-2 border-dashed border-line rounded-lg p-4 text-center text-sm text-ink-muted cursor-pointer hover:border-admin">
          <Upload className="w-4 h-4" />
          {uploading ? "Uploading…" : `Upload image (JPEG/PNG/WEBP, max ${MAX_HERO_IMAGE_MB}MB)`}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={onSelect}
            disabled={uploading}
          />
        </label>
      </div>
    </>
  );
}
