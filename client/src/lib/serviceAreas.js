/**
 * A channel partner's service areas — each a district, optionally narrowed to
 * one town ({ districtId, district, cityId, city }, cityId "" for the whole
 * district). The first is the partner's primary area.
 */

export const MAX_SERVICE_AREAS = 10;

/** "Mettupalayam, Coimbatore" for a town, "All of Coimbatore" for a district. */
export const formatServiceArea = (a) => (a.cityId ? `${a.city}, ${a.district}` : `All of ${a.district}`);

/** The `serviceAreas` body /agents/register expects — ids only. */
export const serviceAreasPayload = (areas) =>
  areas.map((a) => ({ districtId: Number(a.districtId), cityId: a.cityId ? Number(a.cityId) : null }));
