export const site = {
  name: "Red House",
  short: "Red House",
  tagline: "Find your place in Tamil Nadu",
  phone: "+91 90000 12345",
  email: "hello@redhouse.in",
  hqCity: "Chennai",
  address: "Chennai HQ, Anna Salai, Tamil Nadu 600002",
  // Real handles, not bare homepages. The footer renders only the entries
  // present here, so removing one removes its icon rather than leaving a
  // link that drops the visitor on a logged-out platform home page.
  socials: {
    facebook: "https://www.facebook.com/redhouseproperties",
    instagram: "https://www.instagram.com/redhouseproperties",
    youtube: "https://www.youtube.com/@redhouseproperties",
    linkedin: "https://www.linkedin.com/company/redhouseproperties",
    whatsapp: "https://wa.me/919000012345",
  },
};

export const topCities = [
  { name: "Chennai", slug: "chennai", district: "Chennai", name_ta: "சென்னை" },
  { name: "Coimbatore", slug: "coimbatore", district: "Coimbatore", name_ta: "கோயம்பத்தூர்" },
  { name: "Madurai", slug: "madurai", district: "Madurai", name_ta: "மதுரை" },
  { name: "Trichy", slug: "trichy", district: "Tiruchirappalli", name_ta: "திருச்சி" },
  { name: "Salem", slug: "salem", district: "Salem", name_ta: "சேலம்" },
  { name: "Tirunelveli", slug: "tirunelveli", district: "Tirunelveli", name_ta: "திருநெல்வேலி" },
  { name: "Erode", slug: "erode", district: "Erode", name_ta: "ஈரோடு" },
  { name: "Vellore", slug: "vellore", district: "Vellore", name_ta: "வேலூர்" },
  { name: "Thanjavur", slug: "thanjavur", district: "Thanjavur", name_ta: "தஞ்சாவூர்" },
  { name: "Tiruppur", slug: "tiruppur", district: "Tiruppur", name_ta: "திருப்பூர்" },
];

export const primaryNav = [
  {
    label: "For Buyers",
    children: [
      { label: "Buy Home", to: "/buy" },
      { label: "New Projects", to: "/projects" },
      { label: "Compare Properties", to: "/compare" },
    ],
  },
  {
    label: "For Tenants",
    children: [
      { label: "Rent Home", to: "/rent" },
    ],
  },
  {
    label: "Products & Services",
    children: [
      { label: "Home Products", to: "/products" },
      { label: "Home Services", to: "/services" },
      { label: "Sell a Product", to: "/post-product" },
      { label: "List a Service", to: "/post-service" },
    ],
  },
  {
    label: "For Owners",
    children: [
      { label: "Post Property FREE", to: "/post-property" },
    ],
  },
  {
    label: "For Channel Partners",
    children: [
      { label: "Channel Partners Directory", to: "/agents" },
      { label: "Become a Channel Partner", to: "/become-agent" },
      { label: "Post Project", to: "/post-project" },
    ],
  },
];

export const bottomTabs = [
  { label: "Home", to: "/", icon: "Home" },
  { label: "Search", to: "/buy", icon: "Search" },
  { label: "Favorites", to: "/favorites", icon: "Heart" },
  { label: "Compare", to: "/compare", icon: "Layers" },
  { label: "Post", to: "/agent/offerings", icon: "User" },
];
