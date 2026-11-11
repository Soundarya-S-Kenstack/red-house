import { useState } from "react";
import { X, ImagePlus } from "lucide-react";
import { api, ApiError } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";

const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.8;
const MAX_MB = 5;
const MAX_BYTES = MAX_MB * 1024 * 1024;

/** Downscales + re-encodes an image in the browser before upload — a
 * reasonable client-side stand-in for server-side compression since this
 * PHP build has no GD/Imagick extension available. */
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();
    reader.onload = () => { img.src = reader.result; };
    reader.onerror = reject;
    img.onload = () => {
      let { width, height } = img;
      if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
        const scale = MAX_DIMENSION / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(img, 0, 0, width, height);
      canvas.toBlob((blob) => resolve(blob || file), "image/jpeg", JPEG_QUALITY);
    };
    img.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Property Posting Flow — Images step: "Min/max count enforced, compressed
 * + thumbnailed on upload." Thumbnailing here is just the browser preview;
 * server-side thumbnail generation is a documented follow-up (no GD).
 */
export default function ImageUploader({ images = [], onChange, min = 0, max = 5, uploadPath = "/uploads/property-image" }) {
  const [uploading, setUploading] = useState(false);
  const toast = useUiStore((s) => s.showToast);

  const onSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    if (images.length + files.length > max) {
      return toast(`You can upload up to ${max} photos`, "warning");
    }

    // The label promises "max 5MB each" but nothing enforced it — oversized
    // files were compressed, and if compression failed the ORIGINAL was sent
    // and rejected by the server with an unhelpful message.
    const tooBig = files.filter((f) => f.size > MAX_BYTES);
    if (tooBig.length) {
      return toast(
        `${tooBig.length === 1 ? `"${tooBig[0].name}" is` : `${tooBig.length} files are`} over ${MAX_MB}MB. Please choose smaller photos.`,
        "warning"
      );
    }

    setUploading(true);
    const uploaded = [];
    try {
      for (const file of files) {
        const blob = await compressImage(file).catch(() => file);
        const res = await api.upload(uploadPath, blob, "image");
        uploaded.push(res.url);
      }
    } catch (err) {
      toast(
        err instanceof ApiError ? err.message : "Some photos couldn't be uploaded",
        "danger"
      );
    } finally {
      // Keep whatever succeeded. Previously a failure on file 8 of 10 threw
      // away files 1-7 from state while leaving them orphaned on the server.
      if (uploaded.length) onChange([...images, ...uploaded]);
      setUploading(false);
    }
  };

  const remove = (url) => onChange(images.filter((u) => u !== url));

  const remaining = Math.max(0, min - images.length);

  return (
    <div>
      <label className="block text-sm font-medium mb-1">Photos</label>
      <p className="text-xs text-ink-muted mb-2">
        {remaining > 0 ? `Add at least ${remaining} more photo${remaining > 1 ? "s" : ""} (min ${min}).` : `${images.length}/${max} photos.`}
      </p>
      <label className="flex items-center justify-center gap-2 border-2 border-dashed border-line-strong rounded-lg p-6 text-center text-sm text-ink-muted cursor-pointer transition hover:border-brand hover:bg-brand-light/40">
        <ImagePlus className="w-4 h-4" />
        {uploading ? "Uploading…" : "Click to upload photos (JPEG/PNG/WEBP, max 5MB each)"}
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={onSelect} disabled={uploading || images.length >= max} />
      </label>
      {images.length > 0 && (
        <div className="mt-3 grid grid-cols-3 sm:grid-cols-4 gap-2">
          {images.map((url, i) => (
            <div key={url} className="relative group">
              <img
                src={url}
                alt={i === 0 ? "Cover photo" : `Photo ${i + 1}`}
                className="w-full h-20 object-cover rounded-lg border border-line"
              />
              {i === 0 && (
                <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  Cover
                </span>
              )}
              {/* Always visible: this was opacity-0 until hover, and there is
                  no hover on touch — so on mobile, where most uploads happen,
                  the remove control was effectively invisible. */}
              <button
                type="button"
                onClick={() => remove(url)}
                aria-label={`Remove photo ${i + 1}`}
                className="absolute top-1 right-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
