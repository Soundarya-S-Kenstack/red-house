/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  // Tailwind defaults to `media`, which meant the 42 `dark:` variants in
  // PropertyDetails.jsx activated for anyone whose OS is in dark mode —
  // rendering dark-tinted amenity chips on an otherwise white page. The app
  // has no dark theme, so gate them behind a class that is never applied.
  darkMode: "class",
  theme: {
    container: {
      center: true,
      padding: "1rem",
      screens: { sm: "640px", md: "768px", lg: "1024px", xl: "1200px", "2xl": "1280px" },
    },
    extend: {
      screens: {
        xs: "475px",
      },
      colors: {
        brand: {
          DEFAULT: "#0078DB",
          dark: "#0059A8",
          light: "#EAF6FF",
          accent: "#00A651",
          accentDark: "#087A42",
          accentLight: "#EAF8F0",
        },
        surface: {
          DEFAULT: "#FFFFFF",
          muted: "#F7FAFD",
          hero: "#111111",
        },
        ink: {
          DEFAULT: "#001F49",
          secondary: "#40516F",
          muted: "#8492A8",
        },
        // Divider/border palette. `line` is the app-wide chrome border (cards,
        // table rules, separators); `line-strong` is the heavier border used by
        // form controls, which need to read as distinctly editable against a
        // white page rather than fading into it.
        line: {
          DEFAULT: "#CBD5E4",
          strong: "#94A3B8",
        },
        success: "#16A34A",
        warning: "#F59E0B",
        danger: "#DC2626",
        // Admin-panel palette (reference-style teal-green primary + KPI card
        // colors). Scoped to admin components so the public site keeps its blue
        // brand.
        admin: {
          DEFAULT: "#059669",   // primary emerald green
          dark: "#047857",
          light: "#ECFDF5",
          ink: "#052E23",       // deep heading text on light surfaces
        },
        // Agent panel palette — indigo/violet primary to distinguish from
        // the emerald super-admin panel while staying premium.
        agent: {
          DEFAULT: "#4F46E5",  // indigo-600 primary
          dark: "#3730A3",
          light: "#EEF2FF",
          ink: "#1E1B4B",
        },
        // KPI card colors — a pure green family (emerald / teal / deep pine).
        // No blue, no yellow/lime.
        kpi: {
          teal: "#0D9488",
          emerald: "#059669",
          pine: "#065F46",
          // legacy aliases kept so any leftover references still resolve
          green: "#0D9488",
          blue: "#059669",
          lime: "#059669",
          orange: "#0D9488",
          slate: "#065F46",
        },
      },
      fontFamily: {
        sans: ["Outfit", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(15,23,42,.06), 0 1px 3px rgba(15,23,42,.08)",
        pop: "0 10px 30px rgba(15,23,42,.12)",
        hero: "0 20px 50px rgba(15,23,42,.18)",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        "fade-up": {
          "0%": { opacity: 0, transform: "translateY(8px)" },
          "100%": { opacity: 1, transform: "translateY(0)" },
        },
        marquee: {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
      },
      animation: {
        shimmer: "shimmer 1.6s linear infinite",
        "fade-up": "fade-up .25s ease-out",
        marquee: "marquee 40s linear infinite",
      },
      backgroundImage: {
        "hero-gradient": "linear-gradient(135deg,#12110D 0%,#2D261B 52%,#4D3927 100%)",
        "brand-gradient": "linear-gradient(135deg,#0078DB 0%,#0059A8 55%,#003C7A 100%)",
        "admin-gradient": "linear-gradient(120deg,#059669 0%,#047857 55%,#065F46 100%)",
        "agent-gradient": "linear-gradient(120deg,#4F46E5 0%,#6D28D9 55%,#3730A3 100%)",
      },
    },
  },
  plugins: [require("@tailwindcss/forms")],
};
