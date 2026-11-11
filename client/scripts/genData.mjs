import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "..", "src", "data");

const localities = JSON.parse(fs.readFileSync(path.join(dataDir, "localities.json"), "utf8"));
const propertyTypes = JSON.parse(fs.readFileSync(path.join(dataDir, "propertyTypes.json"), "utf8"));
const amenities = JSON.parse(fs.readFileSync(path.join(dataDir, "amenities.json"), "utf8"));
const agents = JSON.parse(fs.readFileSync(path.join(dataDir, "agents.json"), "utf8"));

const cityMeta = {
  Chennai: { district: "Chennai", lat: 13.0827, lng: 80.2707 },
  Coimbatore: { district: "Coimbatore", lat: 11.0168, lng: 76.9558 },
  Madurai: { district: "Madurai", lat: 9.9252, lng: 78.1198 },
  Tiruchirappalli: { district: "Tiruchirappalli", lat: 10.7905, lng: 78.7047 },
  Salem: { district: "Salem", lat: 11.6643, lng: 78.146 },
  Tirunelveli: { district: "Tirunelveli", lat: 8.7139, lng: 77.7567 },
  Erode: { district: "Erode", lat: 11.341, lng: 77.7172 },
  Vellore: { district: "Vellore", lat: 12.9165, lng: 79.1325 },
  Thanjavur: { district: "Thanjavur", lat: 10.786, lng: 79.1378 },
  Tiruppur: { district: "Tiruppur", lat: 11.1085, lng: 77.3411 },
};

const titles = {
  Apartment: ["Grand Residency","Sky Vista","Prestige Heights","Pearl Enclave","Cauvery Towers","Palm Grove","Chola Meadows","Emerald Suites","Sunshine Elite","Marigold Habitat"],
  Villa: ["Green Acres Villa","Palace Villa","Heritage Villa","Riverside Villa","Sunset Villa","Royal Villa"],
  "Independent House": ["Ammayappa Illam","Iyer Residence","Chola Nivas","Meenakshi Bhavan","Krishna Manor"],
  "Builder Floor": ["Sundara Floors","Kumaran Homes","Vishwa Floors","Anand Residence"],
  Studio: ["Nano Studio","Compact Living","Aura Studio"],
  Farmhouse: ["Palm Farmhouse","Green Meadows Farm","Coco Farm"],
  PG: ["Comfort PG","Cauvery Stay","Chola Stay"],
  Office: ["Prestige Business Hub","Chola Tech Park","Marina Business Bay"],
  "Retail Shop": ["Anna Nagar Retail","Ranganathan Plaza","Kovai Retail Hub"],
  Warehouse: ["Chola Logistics Park","Coimbatore Warehouse Zone"],
  Showroom: ["Kovai Showroom","OMR Showroom Hub"],
  "Co-working": ["Cowork Chennai","Cowork Kovai"],
  Industrial: ["SIDCO Industrial","Sipcot Unit"],
  "Residential Plot": ["Chola Gardens","DTCP Plots","Green Plots"],
  "Commercial Plot": ["Highway Plot","Chola Commercial Plot"],
  "Agricultural Land": ["Kaveri Farmland","Fertile Belt Land"],
  "Industrial Plot": ["Sipcot Plot","Sidco Industrial Plot"],
};

const listingTypeToKinds = {
  buy: propertyTypes.residential,
  rent: propertyTypes.residential,
  commercial: propertyTypes.commercial,
  plot: propertyTypes.plot,
};

function pick(arr, rng) { return arr[Math.floor(rng() * arr.length)]; }
function pickN(arr, n, rng) {
  const copy = [...arr];
  const out = [];
  for (let i = 0; i < n && copy.length; i++) out.push(copy.splice(Math.floor(rng() * copy.length), 1)[0]);
  return out;
}
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function slugify(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

const rng = mulberry32(42);
const properties = [];
const projects = [];

const cities = Object.keys(cityMeta);
const listingTypes = ["buy","rent","commercial","plot"];
const possessionOpts = ["Ready to Move","Under Construction","New Launch"];
const furnishOpts = ["Furnished","Semi-Furnished","Unfurnished"];
const facingOpts = ["North","South","East","West","North-East","South-East","North-West","South-West"];
const postedOpts = ["Owner","Agent","Builder"];
const imgSeeds = ["photo-1600585154340-be6161a56a0c","photo-1560448204-e02f11c3d0e2","photo-1600607687939-ce8a6c25118c","photo-1613977257363-707ba9348227","photo-1613490493576-7fde63acd811","photo-1600566753190-17f0baa2a6c3","photo-1523217582562-09d0def993a6","photo-1600585154526-990dced4db0d","photo-1580587771525-78b9dba3b914","photo-1554995207-c18c203602cb"];

function imageSet() {
  const chosen = pickN(imgSeeds, 4, rng);
  return chosen.map((k) => `https://images.unsplash.com/${k}?auto=format&fit=crop&w=1200&q=70`);
}

let idc = 1;
for (const listingType of listingTypes) {
  const perType = listingType === "plot" ? 15 : listingType === "commercial" ? 15 : 25;
  for (let i = 0; i < perType; i++) {
    const city = pick(cities, rng);
    const meta = cityMeta[city];
    const locality = pick(localities[city] || ["Central"], rng);
    const kinds = listingTypeToKinds[listingType];
    const type = pick(kinds, rng);
    const titleBase = pick(titles[type] || ["Chola Estate"], rng);
    const bhkOptions = [1,2,3,4,5];
    const bhkCount = listingType === "plot" || type === "PG" ? [] : pickN(bhkOptions.slice(0, 4), 1 + Math.floor(rng()*2), rng).sort();
    const areaMin = listingType === "plot" ? 600 + Math.floor(rng()*1600) : 500 + Math.floor(rng()*1500);
    const areaMax = areaMin + 100 + Math.floor(rng()*700);
    const pricePerSqft = listingType === "rent" ? 20 + Math.floor(rng()*40) : 3500 + Math.floor(rng()*6500);
    const priceMin = pricePerSqft * areaMin * (listingType === "rent" ? 1 : 1);
    const priceMax = pricePerSqft * areaMax;
    const possessionStatus = listingType === "rent" ? "Ready to Move" : pick(possessionOpts, rng);
    const possessionDate = possessionStatus === "Ready to Move" ? null : new Date(2026 + Math.floor(rng()*3), Math.floor(rng()*12), 1).toISOString().slice(0,10);
    const amen = pickN(amenities, 5 + Math.floor(rng()*8), rng).map(a => a.id);
    const agent = pick(agents.filter(a => a.city === city) || agents, rng) || agents[0];
    const id = `p_${String(idc++).padStart(4,"0")}`;
    const title = `${titleBase} ${listingType === "plot" ? "" : bhkCount.length ? "@ " + locality : ""}`.trim();
    const slug = slugify(`${titleBase}-${locality}-${city}-${id}`);
    const item = {
      id, slug, title,
      type, listingType,
      priceMin: Math.round(priceMin), priceMax: Math.round(priceMax),
      pricePerSqft: Math.round(pricePerSqft),
      bhk: bhkCount,
      areaMin, areaMax, areaUnit: listingType === "plot" ? "sqft" : "sqft",
      bathrooms: bhkCount.length ? Math.max(1, bhkCount[bhkCount.length-1]) : 0,
      parking: 1 + Math.floor(rng()*2),
      furnishing: listingType === "rent" ? pick(furnishOpts, rng) : "Semi-Furnished",
      facing: pick(facingOpts, rng),
      floor: listingType === "plot" ? null : `${1 + Math.floor(rng()*15)}/${5 + Math.floor(rng()*15)}`,
      ageYears: possessionStatus === "Ready to Move" ? Math.floor(rng()*8) : 0,
      possession: possessionDate,
      possessionStatus,
      rera: rng() > 0.25 ? `TN/${20 + Math.floor(rng()*20)}/Building/${1000+idc}/2024` : null,
      verified: rng() > 0.3,
      postedBy: pick(postedOpts, rng),
      district: meta.district, city, locality,
      address: `${locality}, ${city}, Tamil Nadu`,
      lat: meta.lat + (rng()-0.5)*0.08,
      lng: meta.lng + (rng()-0.5)*0.08,
      amenities: amen,
      images: imageSet(),
      description: `A well-designed ${type.toLowerCase()} located in ${locality}, ${city}. Close to schools, hospitals, and daily conveniences. ${possessionStatus === "Ready to Move" ? "Move-in ready." : "Currently in progress with excellent build quality."} Reach out for a site visit.`,
      agentId: agent.id,
      createdAt: new Date(2026, Math.floor(rng()*7), 1 + Math.floor(rng()*27)).toISOString().slice(0,10),
      featured: rng() > 0.72,
    };
    properties.push(item);
  }
}

const builders = ["Casagrand","Prestige","Alliance","VGN","Ceebros","Radiance","Ozone","Purva","Appaswamy","Jain Housing"];
for (let i = 0; i < 18; i++) {
  const city = pick(cities, rng);
  const meta = cityMeta[city];
  const locality = pick(localities[city] || ["Central"], rng);
  const builder = pick(builders, rng);
  const configs = pickN([1,2,3,4], 2, rng).sort();
  const areaMin = 600 + Math.floor(rng()*800);
  const areaMax = areaMin + 400 + Math.floor(rng()*800);
  const ppsqft = 4500 + Math.floor(rng()*5500);
  const status = pick(["Under Construction","New Launch","Ready to Move"], rng);
  const id = `pr_${String(i+1).padStart(4,"0")}`;
  const titleBase = pick(titles["Apartment"], rng);
  projects.push({
    id, slug: slugify(`${titleBase}-${locality}-${city}-${id}`),
    title: `${builder} ${titleBase}`,
    builder,
    listingType: "project",
    type: "Apartment",
    configs, bhk: configs,
    priceMin: Math.round(ppsqft * areaMin),
    priceMax: Math.round(ppsqft * areaMax),
    pricePerSqft: ppsqft,
    areaMin, areaMax, areaUnit: "sqft",
    possessionStatus: status,
    possession: status === "Ready to Move" ? null : `202${6 + Math.floor(rng()*3)}-${String(1+Math.floor(rng()*12)).padStart(2,"0")}-01`,
    rera: `TN/${20 + Math.floor(rng()*20)}/Building/${2000+i}/2024`,
    verified: true,
    district: meta.district, city, locality,
    address: `${locality}, ${city}, Tamil Nadu`,
    lat: meta.lat + (rng()-0.5)*0.06,
    lng: meta.lng + (rng()-0.5)*0.06,
    amenities: pickN(amenities, 10, rng).map(a => a.id),
    images: imageSet(),
    description: `${builder}'s ${titleBase} at ${locality}, ${city}. ${configs.join(", ")} BHK apartments starting from ${areaMin} sqft. Premium amenities, RERA registered.`,
    launchDate: `2026-${String(1+Math.floor(rng()*12)).padStart(2,"0")}-01`,
    featured: rng() > 0.5,
  });
}

fs.writeFileSync(path.join(dataDir, "properties.json"), JSON.stringify(properties, null, 2));
fs.writeFileSync(path.join(dataDir, "projects.json"), JSON.stringify(projects, null, 2));
console.log(`Wrote ${properties.length} properties, ${projects.length} projects.`);
