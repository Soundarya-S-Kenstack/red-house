import { useEffect, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Megaphone,
  ImagePlus,
  CalendarDays,
  Eye,
  EyeOff,
  X,
} from "lucide-react";

import { api, ApiError } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import {
  PageHeader,
  TableCard,
  Thead,
  Th,
  Tbody,
  Tr,
  Td,
  DataState,
} from "../../components/admin/ui";
import Button from "../../components/common/Button";
import Modal from "../../components/common/Modal";

const EMPTY_FORM = {
  title: "",
  image_url: "",
  image_urls: [],
  content: "",
  is_active: true,
  start_date: "",
  end_date: "",
};

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

function formatDate(date) {
  if (!date) return "No date limit";

  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getErrorMessage(error, fallback) {
  return error instanceof ApiError ? error.message : fallback;
}

/**
 * Get all images from an advertisement.
 *
 * Supports the new images/image_urls fields and the
 * existing image_url field for backward compatibility.
 */
function getAdvertisementImages(ad) {
  if (Array.isArray(ad?.images) && ad.images.length > 0) {
    return ad.images
      .map((image) =>
        typeof image === "string"
          ? image
          : image.image_url || image.image_path || ""
      )
      .filter(Boolean);
  }

  if (Array.isArray(ad?.image_urls) && ad.image_urls.length > 0) {
    return ad.image_urls.filter(Boolean);
  }

  return ad?.image_url ? [ad.image_url] : [];
}

export default function AgentAdvertisements() {
  const [rows, setRows] = useState(undefined);
  const [loadError, setLoadError] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAd, setEditingAd] = useState(null);

  const [form, setForm] = useState(EMPTY_FORM);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const toast = useUiStore((s) => s.showToast);

  const loadAdvertisements = async () => {
    setLoadError(false);

    try {
      const response = await api.get("/agent/advertisements");

      const list = Array.isArray(response)
        ? response
        : response?.data || [];

      setRows(list);
    } catch (error) {
      setRows([]);
      setLoadError(true);
    }
  };

  useEffect(() => {
    loadAdvertisements();
  }, []);

  const updateField = (field, value) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const openCreateModal = () => {
    setEditingAd(null);
    setForm({ ...EMPTY_FORM, image_urls: [] });
    setModalOpen(true);
  };

  const openEditModal = (ad) => {
    const images = getAdvertisementImages(ad);

    setEditingAd(ad);

    setForm({
      title: ad.title || "",
      image_url: images[0] || ad.image_url || "",
      image_urls: images,
      content: ad.content || "",
      is_active: Boolean(Number(ad.is_active)),
      start_date: ad.start_date
        ? String(ad.start_date).slice(0, 10)
        : "",
      end_date: ad.end_date
        ? String(ad.end_date).slice(0, 10)
        : "",
    });

    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving || uploading) return;

    setModalOpen(false);
    setEditingAd(null);
    setForm({ ...EMPTY_FORM, image_urls: [] });
  };

  /**
   * Upload multiple selected advertisement images.
   *
   * Each file is uploaded separately using the existing
   * /uploads/advertisement-image endpoint.
   */
  const uploadImages = async (files) => {
    if (!files || files.length === 0) return;

    const selectedFiles = Array.from(files);

    // Validate all selected files before uploading.
    for (const file of selectedFiles) {
      if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        toast(
          "Please select only JPG, PNG, or WebP images.",
          "danger"
        );
        return;
      }

      if (file.size > MAX_IMAGE_SIZE) {
        toast(
          `${file.name} exceeds the 5 MB image size limit.`,
          "danger"
        );
        return;
      }
    }

    setUploading(true);

    const uploadedUrls = [];
    let failedUploads = 0;

    try {
      // Upload sequentially to avoid overwhelming the server.
      for (const file of selectedFiles) {
        try {
          const response = await api.upload(
            "/uploads/advertisement-image",
            file
          );

          if (!response?.url) {
            throw new Error(
              "Image URL was not returned by the server."
            );
          }

          uploadedUrls.push(response.url);
        } catch (error) {
          failedUploads++;
        }
      }

      if (uploadedUrls.length > 0) {
        setForm((previous) => {
          const updatedImages = [
            ...previous.image_urls,
            ...uploadedUrls,
          ];

          return {
            ...previous,
            image_urls: updatedImages,
            image_url: updatedImages[0] || "",
          };
        });
      }

      if (failedUploads === 0) {
        toast(
          `${uploadedUrls.length} banner image(s) uploaded successfully.`,
          "success"
        );
      } else if (uploadedUrls.length > 0) {
        toast(
          `${uploadedUrls.length} image(s) uploaded. ${failedUploads} upload(s) failed.`,
          "danger"
        );
      } else {
        toast(
          "Could not upload the selected images.",
          "danger"
        );
      }
    } finally {
      setUploading(false);
    }
  };

  /**
   * Remove an individual image from the advertisement.
   */
  const removeImage = (index) => {
    setForm((previous) => {
      const updatedImages = previous.image_urls.filter(
        (_, imageIndex) => imageIndex !== index
      );

      return {
        ...previous,
        image_urls: updatedImages,
        image_url: updatedImages[0] || "",
      };
    });
  };

  /**
   * Save advertisement details and all image URLs.
   */
  const saveAdvertisement = async (event) => {
    event.preventDefault();

    if (!form.title.trim()) {
      toast(
        "Please enter an advertisement title.",
        "danger"
      );
      return;
    }

    if (form.image_urls.length === 0) {
      toast(
        "Please upload at least one banner image.",
        "danger"
      );
      return;
    }

    if (
      form.start_date &&
      form.end_date &&
      form.end_date < form.start_date
    ) {
      toast(
        "End date cannot be earlier than start date.",
        "danger"
      );
      return;
    }

    const payload = {
      title: form.title.trim(),

      // First image retained for backward compatibility.
      image_url: form.image_urls[0],

      // All banner images.
      image_urls: form.image_urls,

      content: form.content.trim(),

      is_active: form.is_active ? 1 : 0,

      start_date: form.start_date || null,
      end_date: form.end_date || null,
    };

    setSaving(true);

    try {
      if (editingAd) {
        await api.put(
          `/agent/advertisements/${editingAd.id}`,
          payload
        );

        toast(
          "Advertisement updated successfully.",
          "success"
        );
      } else {
        await api.post(
          "/agent/advertisements",
          payload
        );

        toast(
          "Advertisement created successfully.",
          "success"
        );
      }

      setModalOpen(false);
      setEditingAd(null);
      setForm({ ...EMPTY_FORM, image_urls: [] });

      await loadAdvertisements();
    } catch (error) {
      toast(
        getErrorMessage(
          error,
          "Could not save advertisement."
        ),
        "danger"
      );
    } finally {
      setSaving(false);
    }
  };

  /**
   * Delete advertisement.
   */
  const deleteAdvertisement = async (ad) => {
    const confirmed = window.confirm(
      `Delete "${ad.title}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      await api.delete(
        `/agent/advertisements/${ad.id}`
      );

      setRows((previous) =>
        previous.filter(
          (item) => item.id !== ad.id
        )
      );

      toast(
        "Advertisement deleted successfully.",
        "success"
      );
    } catch (error) {
      toast(
        getErrorMessage(
          error,
          "Could not delete advertisement."
        ),
        "danger"
      );
    }
  };

  const activeCount = (rows || []).filter(
    (ad) => Boolean(Number(ad.is_active))
  ).length;

  return (
    <>
      <PageHeader
        title="My Advertisements"
        subtitle="Create and manage banner advertisements displayed on your Channel Partner profile."
        actions={
          <Button
            onClick={openCreateModal}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Create Advertisement
          </Button>
        }
      />

      {/* Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="card p-4 flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
            <Megaphone className="w-5 h-5" />
          </div>

          <div>
            <p className="text-2xl font-bold text-ink">
              {rows?.length ?? "—"}
            </p>

            <p className="text-xs text-ink-secondary">
              Total advertisements
            </p>
          </div>
        </div>

        <div className="card p-4 flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Eye className="w-5 h-5" />
          </div>

          <div>
            <p className="text-2xl font-bold text-ink">
              {rows ? activeCount : "—"}
            </p>

            <p className="text-xs text-ink-secondary">
              Active advertisements
            </p>
          </div>
        </div>

        <div className="card p-4 flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gray-100 text-gray-600 flex items-center justify-center">
            <EyeOff className="w-5 h-5" />
          </div>

          <div>
            <p className="text-2xl font-bold text-ink">
              {rows ? rows.length - activeCount : "—"}
            </p>

            <p className="text-xs text-ink-secondary">
              Inactive advertisements
            </p>
          </div>
        </div>
      </div>

      {/* Advertisement list */}
      <DataState
        rows={rows}
        error={loadError}
        onRetry={loadAdvertisements}
        empty={{
          title: "No advertisements yet",
          description:
            "Create your first banner advertisement to display it on your Channel Partner profile.",
          icon: Megaphone,
        }}
      >
        <TableCard>
          <Thead>
            <Th>Advertisement</Th>
            <Th>Validity</Th>
            <Th>Status</Th>
            <Th className="text-right">Actions</Th>
          </Thead>

          <Tbody>
            {(rows || []).map((ad) => {
              const images = getAdvertisementImages(ad);

              return (
                <Tr key={ad.id}>
                  <Td>
                    <div className="flex items-center gap-3 min-w-[200px]">
                      {images.length > 0 ? (
                        <div className="relative shrink-0">
                          <img
                            src={images[0]}
                            alt={ad.title}
                            className="w-20 h-12 rounded-lg object-cover border border-line"
                          />

                          {images.length > 1 && (
                            <span className="absolute -top-2 -right-2 bg-brand text-white text-[10px] font-bold rounded-full min-w-5 h-5 px-1 flex items-center justify-center">
                              {images.length}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="w-20 h-12 rounded-lg bg-surface-muted flex items-center justify-center">
                          <ImagePlus className="w-5 h-5 text-ink-muted" />
                        </div>
                      )}

                      <div className="min-w-0">
                        <p className="font-semibold text-ink truncate max-w-[180px]">
                          {ad.title}
                        </p>

                        <p className="text-xs text-ink-muted">
                          Advertisement #{ad.id}
                          {" · "}
                          {images.length} image(s)
                        </p>
                      </div>
                    </div>
                  </Td>

                  <Td>
                    <div className="text-xs text-ink-secondary space-y-1 whitespace-nowrap">
                      <p>
                        <CalendarDays className="w-3 h-3 inline mr-1" />
                        {formatDate(ad.start_date)}
                      </p>

                      <p>
                        <CalendarDays className="w-3 h-3 inline mr-1" />
                        {formatDate(ad.end_date)}
                      </p>
                    </div>
                  </Td>

                  <Td>
                    {Boolean(Number(ad.is_active)) ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-1 text-xs font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 text-gray-600 px-2.5 py-1 text-xs font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
                        Inactive
                      </span>
                    )}
                  </Td>

                  <Td className="text-right">
                    <div className="inline-flex gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<Pencil className="w-3.5 h-3.5" />}
                        onClick={() => openEditModal(ad)}
                      >
                        Edit
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        className="text-danger"
                        leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                        onClick={() => deleteAdvertisement(ad)}
                      >
                        Delete
                      </Button>
                    </div>
                  </Td>
                </Tr>
              );
            })}
          </Tbody>
        </TableCard>
      </DataState>

      {/* Create / Edit modal */}
      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={
          editingAd
            ? "Edit Advertisement"
            : "Create Advertisement"
        }
        size="lg"
      >
        <form
          id="advertisement-form"
          onSubmit={saveAdvertisement}
          className="space-y-4"
        >
          {/* Title */}
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">
              Advertisement Title *
            </label>

            <input
              type="text"
              value={form.title}
              onChange={(e) =>
                updateField("title", e.target.value)
              }
              maxLength={200}
              required
              placeholder="Enter advertisement title"
              className="w-full h-10 px-3 rounded-lg border border-line text-sm focus:border-brand focus:ring-1 focus:ring-brand"
            />
          </div>

          {/* Multiple banner images */}
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">
              Banner Images *
            </label>

            <p className="text-xs text-ink-secondary mb-3">
              You can upload multiple images. These images will
              appear as a slideshow on your Channel Partner profile.
            </p>

            {/* Image previews */}
            {form.image_urls.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
                {form.image_urls.map((imageUrl, index) => (
                  <div
                    key={`${imageUrl}-${index}`}
                    className="relative group border border-line rounded-xl overflow-hidden bg-gray-50"
                  >
                    <img
                      src={imageUrl}
                      alt={`Advertisement banner ${index + 1}`}
                      className="w-full h-28 object-cover"
                    />

                    <span className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-xs px-2 py-1">
                      Image {index + 1}
                    </span>

                    <button
                      type="button"
                      onClick={() => removeImage(index)}
                      disabled={uploading || saving}
                      title="Remove image"
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center shadow hover:bg-red-700 disabled:opacity-50"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Multiple image upload */}
            <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-line rounded-xl p-5 cursor-pointer hover:border-brand hover:bg-brand-light/20 transition-colors">
              <ImagePlus className="w-8 h-8 text-ink-muted" />

              <span className="text-sm font-semibold text-ink">
                {uploading
                  ? "Uploading images..."
                  : "Choose banner images"}
              </span>

              <span className="text-xs text-ink-muted text-center">
                Select multiple JPG, PNG or WebP images · Maximum 5 MB per image
              </span>

              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                disabled={uploading || saving}
                onChange={(e) => {
                  uploadImages(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>

            <div className="flex items-center justify-between mt-2">
              <p className="text-xs text-ink-secondary">
                {form.image_urls.length} image(s) selected
              </p>

              {form.image_urls.length === 0 && (
                <p className="text-xs text-red-500">
                  At least one image is required.
                </p>
              )}
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">
              Description
            </label>

            <textarea
              value={form.content}
              onChange={(e) =>
                updateField("content", e.target.value)
              }
              maxLength={5000}
              rows={3}
              placeholder="Enter a short description (optional)"
              className="w-full p-3 rounded-lg border border-line text-sm resize-y focus:border-brand focus:ring-1 focus:ring-brand"
            />
          </div>

          {/* Schedule */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5">
                Start Date
              </label>

              <input
                type="date"
                value={form.start_date}
                onChange={(e) =>
                  updateField("start_date", e.target.value)
                }
                className="w-full h-10 px-3 rounded-lg border border-line text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5">
                End Date
              </label>

              <input
                type="date"
                min={form.start_date || undefined}
                value={form.end_date}
                onChange={(e) =>
                  updateField("end_date", e.target.value)
                }
                className="w-full h-10 px-3 rounded-lg border border-line text-sm"
              />
            </div>
          </div>

          {/* Active toggle */}
          <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface-muted border border-line cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-ink">
                Advertisement Status
              </p>

              <p className="text-xs text-ink-secondary mt-0.5">
                Enable this to display the advertisement when its dates are valid.
              </p>
            </div>

            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) =>
                updateField("is_active", e.target.checked)
              }
              className="w-5 h-5 accent-emerald-600"
            />
          </label>
        </form>

        {/* Modal actions */}
        <div className="flex justify-end gap-2 mt-5 pt-4 border-t border-line">
          <Button
            variant="outline"
            onClick={closeModal}
            disabled={saving || uploading}
          >
            Cancel
          </Button>

          <Button
            type="submit"
            form="advertisement-form"
            loading={saving}
            disabled={
              uploading || form.image_urls.length === 0
            }
            leftIcon={
              !saving
                ? <Plus className="w-4 h-4" />
                : undefined
            }
          >
            {editingAd
              ? "Save Changes"
              : "Create Advertisement"}
          </Button>
        </div>
      </Modal>
    </>
  );
}
