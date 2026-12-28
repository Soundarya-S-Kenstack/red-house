import { api } from "./api";

/**
 * Thin wrappers over the Super Admin panel endpoints. Each returns the
 * unwrapped `data` from the response envelope (see lib/api.js). List
 * endpoints return `{ data: [...], meta }`.
 */

export const adminApi = {
  dashboard: () => api.get("/admin/dashboard"),

  // Profile + password (authenticated user)
  updateProfile: (body) => api.put("/auth/me", body),
  changePassword: (body) => api.post("/auth/change-password", body),

  // Listings moderation
  listings: (params) => api.get("/admin/listings", params),
  approve: (kind, id) => api.post(`/admin/listings/${kind}/${id}/approve`),
  reject: (kind, id, reason) => api.post(`/admin/listings/${kind}/${id}/reject`, { reason }),
  feature: (kind, id, featured) => api.post(`/admin/listings/${kind}/${id}/feature`, { featured }),
  deleteListing: (kind, id) => api.delete(`/admin/listings/${kind}/${id}`),

  // Per-kind CRUD (Create / Read-one / Update). Read-one uses the public
  // `/{kind}s/{slug}` endpoint which returns the enriched detail payload.
  getListing: (kind, slug) => api.get(`/${kind === "property" ? "properties" : kind + "s"}/${slug}`),
  createListing: (kind, body) => api.post(`/${kind === "property" ? "properties" : kind + "s"}`, body),
  updateListing: (kind, id, body) => api.put(`/${kind === "property" ? "properties" : kind + "s"}/${id}`, body),

  // Master data reads used by listing forms
  cities: (districtId) => api.get(`/master/cities/${districtId}`),
  areas: (cityId) => api.get(`/master/areas/${cityId}`),

  // Users
  users: (params) => api.get("/admin/users", params),
  setUserStatus: (id, status) => api.put(`/admin/users/${id}/status`, { status }),

  // Agents
  agents: (params) => api.get("/admin/agents", params),
  getAgent: (id) => api.get(`/admin/agents/${id}`),
  createAgent: (body) => api.post("/admin/agents", body),
  updateAgent: (id, body) => api.put(`/admin/agents/${id}`, body),
  deleteAgent: (id) => api.delete(`/admin/agents/${id}`),
  setAgentFlags: (id, flags) => api.put(`/admin/agents/${id}/flags`, flags),

  // Enquiries (platform-wide)
  enquiries: (params) => api.get("/admin/enquiries", params),
  searchLeads: (params) => api.get("/admin/search-leads", params),

  // Advertisements
  ads: () => api.get("/admin/advertisements"),
  createAd: (body) => api.post("/admin/advertisements", body),
  updateAd: (id, body) => api.put(`/admin/advertisements/${id}`, body),
  deleteAd: (id) => api.delete(`/admin/advertisements/${id}`),

  // Hero section background images
  heroImages: () => api.get("/admin/hero-images"),
  createHeroImage: (body) => api.post("/admin/hero-images", body),
  updateHeroImage: (id, body) => api.put(`/admin/hero-images/${id}`, body),
  deleteHeroImage: (id) => api.delete(`/admin/hero-images/${id}`),

  // Notifications (for the topbar bell)
  notifications: (params) => api.get("/notifications", params),
  unreadCount: () => api.get("/notifications/unread-count"),
  markAllRead: () => api.put("/notifications/read-all"),

  // Audit + permissions
  auditLogs: (params) => api.get("/admin/audit-logs", params),
  permissions: () => api.get("/admin/permissions"),

  // WhatsApp gateway (Bulky Watzup)
  whatsappConfig: () => api.get("/admin/whatsapp-config"),
  saveWhatsappConfig: (body) => api.put("/admin/whatsapp-config", body),
  testWhatsapp: (phone) => api.post("/admin/whatsapp-config/test", { phone }),
  saveWhatsappRecipients: (phones) => api.put("/admin/whatsapp-recipients", { phones }),

  // Channel Partner Directory password
  directoryPassword: () => api.get("/admin/directory-password"),
  saveDirectoryPassword: (password) => api.put("/admin/directory-password", { password }),

  // Master data reads (public endpoints reused to populate management lists)
  districts: () => api.get("/master/districts"),
  adminDistricts: () => api.get("/admin/master/districts"),
  toggleDistrictVisibility: (id, isVisible) => api.put(`/admin/master/districts/${id}/toggle-visibility`, isVisible !== undefined ? { isVisible } : {}),
  amenities: () => api.get("/master/amenities"),
  projectTypes: () => api.get("/master/project-types"),
  propertyFacing: () => api.get("/master/property-facing"),
  areaUnits: () => api.get("/master/area-units"),
  productCategories: (parentId) => api.get("/master/product-categories", parentId ? { parentId } : undefined),
  serviceCategories: (parentId) => api.get("/master/service-categories", parentId ? { parentId } : undefined),
  projectCategories: (parentId) => api.get("/master/project-categories", parentId ? { parentId } : undefined),
  priceUnits: () => api.get("/master/price-units"),
  productUnits: () => api.get("/master/product-units"),
  propertyTypes: (params) => api.get("/master/property-types", params),

  // Master data management
  createDistrict: (name, nameTa) => api.post("/admin/master/districts", { name, nameTa }),
  createCity: (districtId, name, nameTa) => api.post("/admin/master/cities", { districtId, name, nameTa }),
  createArea: (cityId, name, nameTa) => api.post("/admin/master/areas", { cityId, name, nameTa }),
  updateLocation: (table, id, body) => api.put(`/admin/master/location/${table}/${id}`, body),
  deleteLocation: (table, id) => api.delete(`/admin/master/location/${table}/${id}`),

  createAmenity: (body) => api.post("/admin/master/amenities", body),
  updateAmenity: (id, body) => api.put(`/admin/master/amenities/${id}`, body),
  deleteAmenity: (id) => api.delete(`/admin/master/amenities/${id}`),

  createLookup: (table, body) => api.post(`/admin/master/lookup/${table}`, body),
  updateLookup: (table, id, body) => api.put(`/admin/master/lookup/${table}/${id}`, body),
  deleteLookup: (table, id) => api.delete(`/admin/master/lookup/${table}/${id}`),

  createCategory: (type, body) => api.post(`/admin/master/categories/${type}`, body),
  updateCategory: (type, id, body) => api.put(`/admin/master/categories/${type}/${id}`, body),
  deleteCategory: (type, id) => api.delete(`/admin/master/categories/${type}/${id}`),

  // Property types with parent_id support (subcategories)
  createPropertyType: (body) => api.post("/admin/master/property-types", body),
  updatePropertyType: (id, body) => api.put(`/admin/master/property-types/${id}`, body),
  deletePropertyType: (id) => api.delete(`/admin/master/property-types/${id}`),

  // Price units (create + delete reuse the generic lookup route)
  updatePriceUnit: (id, body) => api.put(`/admin/master/price-units/${id}`, body),
};
