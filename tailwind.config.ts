import type { Config } from "tailwindcss";

/**
 * EPR design tokens. See docs/design-system.md.
 * Use the semantic names (ink, line, brand, warn, bad…) in components; the scales
 * below exist so charts and rare cases still have a consistent palette.
 */
const config: Config = {
  // Dark mode follows the class on <html>, set from the reader's choice (lib/theme.ts).
  darkMode: "class",
  content: [
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // Every colour is a CSS variable (app/globals.css) with a light and a dark value,
      // taken from EPR's logo: the green of the map, the black outline, the blue figure.
      colors: {
        paper: "rgb(var(--c-paper) / <alpha-value>)",
        surface: "rgb(var(--c-surface) / <alpha-value>)",
        ink: { DEFAULT: "rgb(var(--c-ink) / <alpha-value>)", 2: "rgb(var(--c-ink-2) / <alpha-value>)", 3: "rgb(var(--c-ink-3) / <alpha-value>)" },
        line: { DEFAULT: "rgb(var(--c-line) / <alpha-value>)", soft: "rgb(var(--c-line-soft) / <alpha-value>)" },
        brand: {
          DEFAULT: "rgb(var(--c-brand) / <alpha-value>)",
          hover: "rgb(var(--c-brand-hover) / <alpha-value>)",
          tint: "rgb(var(--c-brand-tint) / <alpha-value>)",
          50: "rgb(var(--c-brand-50) / <alpha-value>)",
          200: "rgb(var(--c-brand-200) / <alpha-value>)",
          500: "rgb(var(--c-brand-500) / <alpha-value>)",
        },
        // Text and icons on a brand or danger fill (white in light mode, dark in dark mode).
        "on-brand": "rgb(var(--c-on-brand) / <alpha-value>)",
        "on-bad": "rgb(var(--c-on-bad) / <alpha-value>)",
        // The bright green of the logo: marks and accents only, never text.
        leaf: "rgb(var(--c-leaf) / <alpha-value>)",
        gold: { DEFAULT: "rgb(var(--c-gold) / <alpha-value>)", tint: "rgb(var(--c-gold-tint) / <alpha-value>)", ink: "rgb(var(--c-gold-ink) / <alpha-value>)" },
        warn: { DEFAULT: "rgb(var(--c-warn) / <alpha-value>)", tint: "rgb(var(--c-warn-tint) / <alpha-value>)" },
        bad: { DEFAULT: "rgb(var(--c-bad) / <alpha-value>)", hover: "rgb(var(--c-bad-hover) / <alpha-value>)", tint: "rgb(var(--c-bad-tint) / <alpha-value>)" },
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
        pop: "0 12px 32px -8px rgb(var(--c-shadow) / 0.22), 0 2px 6px rgb(var(--c-shadow) / 0.08)",
      },
    },
  },
  plugins: [],
};
export default config;
