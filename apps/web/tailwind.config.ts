import type { Config } from "tailwindcss";

// "Night Shift" semantic colour, backed by a CSS variable holding an RGB triplet
// (see globals.css). Light values live on :root, dark values on .dark.
const token = (name: string) => `rgb(var(--ns-${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: "class",
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
    "../../packages/ui/src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        transforma: ["Transforma", "Inter", "sans-serif"],
        manrope: ["var(--font-manrope)", "system-ui", "sans-serif"],
        jetbrains: ["var(--font-jetbrains)", "ui-monospace", "monospace"],
      },
      colors: {
        brand: "rgb(232 8 25 / <alpha-value>)",
        // Surfaces
        bg: token("bg"),
        surface: token("surface"),
        "surface-hi": token("surface-hi"),
        "surface-lo": token("surface-lo"),
        well: token("well"),
        raised: token("raised"),
        bubble: token("bubble"),
        field: token("field"),
        // Text
        ink: token("ink"),
        "ink-2": token("ink-2"),
        "ink-3": token("ink-3"),
        muted: token("muted"),
        subtle: token("subtle"),
        faint: token("faint"),
        ghost: token("ghost"),
        // Borders and translucent fills — always used with an alpha, e.g. border-line/10
        line: token("line"),
        // Reds
        accent: token("accent"),
        "accent-2": token("accent-2"),
        link: token("link"),
        danger: token("danger"),
        "danger-2": token("danger-2"),
        "danger-3": token("danger-3"),
        // Status
        ok: token("ok"),
        "ok-dot": token("ok-dot"),
        warn: token("warn"),
        "warn-dot": token("warn-dot"),
      },
      transitionTimingFunction: {
        ns: "cubic-bezier(.2,.8,.2,1)",
      },
      keyframes: {
        wiggle: {
          '0%, 100%': { transform: 'rotate(-10deg)' },
          '25%': { transform: 'rotate(10deg)' },
          '50%': { transform: 'rotate(-10deg)' },
          '75%': { transform: 'rotate(10deg)' },
        },
        "ns-in": {
          from: { opacity: "0", transform: "translateY(-18px) scale(.96)" },
          to: { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        "ns-pulse": {
          "0%, 100%": { opacity: ".55", transform: "scale(1)" },
          "50%": { opacity: "1", transform: "scale(1.35)" },
        },
        "ad-in": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "ad-slide": {
          from: { opacity: "0", transform: "translateX(24px)" },
          to: { opacity: "1", transform: "translateX(0)" },
        },
      },
      animation: {
        wiggle: 'wiggle 1.2s ease-in-out infinite',
        "ns-in": "ns-in .7s cubic-bezier(.2,.8,.2,1) both",
        "ns-pulse": "ns-pulse 1.8s ease-in-out infinite",
        "ad-in": "ad-in .3s cubic-bezier(.2,.8,.2,1) both",
        "ad-slide": "ad-slide .28s cubic-bezier(.2,.8,.2,1) both",
      },
    },
  },
  plugins: [],
};

export default config;
