import type { Config } from "tailwindcss";

/**
 * EPR design tokens. See docs/design-system.md.
 * Use the semantic names (ink, line, brand, warn, bad…) in components; the scales
 * below exist so charts and rare cases still have a consistent palette.
 */
const config: Config = {
  content: [
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: "#F5F6F4",
        surface: "#FFFFFF",
        ink: {
          DEFAULT: "#1A221E",
          2: "#55615B",
          3: "#84908A",
        },
        line: {
          DEFAULT: "#DCE1DD",
          soft: "#ECEFEC",
        },
        brand: {
          DEFAULT: "#0F5132",
          hover: "#0B3F27",
          tint: "#E8F1EC",
          50: "#F1F7F3",
          100: "#E8F1EC",
          200: "#C9DFD2",
          300: "#9CC4AD",
          400: "#5E9C7A",
          500: "#2E7552",
          600: "#0F5132",
          700: "#0B3F27",
          800: "#082F1D",
          900: "#052013",
        },
        gold: {
          DEFAULT: "#B07D1C",
          tint: "#F7EEDB",
        },
        warn: { DEFAULT: "#8A5A00", tint: "#FBF1DC" },
        bad: { DEFAULT: "#A8271B", hover: "#8C1F15", tint: "#FBEAE8" },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
      },
      fontSize: {
        // 12 / 13 / 14 / 16 / 20 / 24 / 30: nothing smaller than 12px.
        xs: ["0.75rem", { lineHeight: "1rem" }],
        sm: ["0.8125rem", { lineHeight: "1.25rem" }],
        base: ["0.875rem", { lineHeight: "1.375rem" }],
        md: ["1rem", { lineHeight: "1.5rem" }],
        lg: ["1.25rem", { lineHeight: "1.75rem" }],
        xl: ["1.5rem", { lineHeight: "2rem" }],
        "2xl": ["1.875rem", { lineHeight: "2.25rem" }],
      },
      borderRadius: {
        control: "6px",
        panel: "8px",
        dialog: "12px",
      },
      boxShadow: {
        pop: "0 12px 32px -8px rgba(16, 32, 24, 0.22), 0 2px 6px rgba(16, 32, 24, 0.08)",
      },
    },
  },
  plugins: [],
};
export default config;
