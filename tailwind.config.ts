import type { Config } from "tailwindcss";

// Tidybase brand (see "Brand and color" in src/components/README.md).
// Every pairing used in the interface meets WCAG AA: gold (#D6AC56) is never text on a light
// background, links use the deeper brand-700, and the teal of the logo's sparkles stays in the logo.
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        /** Black surfaces: primary buttons, the admin sidebar, own chat messages. */
        ink: "#15120D",
        /** Page background (the cream of the honeycomb). */
        cream: "#F6F3EB",
        /** Gold. 500 is the logo's gold. */
        brand: {
          50: "#FCF8EE",
          100: "#F8EFD8",
          200: "#EFDDB2",
          300: "#E4C987",
          400: "#DCB96C",
          500: "#D6AC56",
          600: "#A87E26",
          700: "#7C5A14",
          800: "#5F4510",
          900: "#42300B",
        },
        /** Warm neutrals that sit well with cream (replaces Tailwind's bluish gray). */
        gray: {
          50: "#FBF9F5",
          100: "#F3EFE6",
          200: "#E6E0D3",
          300: "#D0C8B7",
          400: "#9A917F",
          500: "#6C6454",
          600: "#544D40",
          700: "#413B30",
          800: "#2B261E",
          900: "#1A1712",
        },
      },
      boxShadow: {
        soft: "0 1px 2px rgba(66,48,11,.04), 0 2px 6px -1px rgba(66,48,11,.06)",
        lift: "0 4px 12px -2px rgba(66,48,11,.10), 0 2px 4px -2px rgba(66,48,11,.06)",
      },
    },
  },
  plugins: [],
} satisfies Config;
