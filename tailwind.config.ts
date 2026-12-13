import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

const config: Config = {
  darkMode: ["class"],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "rgb(var(--c-bg) / <alpha-value>)",
        surface: "rgb(var(--c-surface) / <alpha-value>)",
        card: "rgb(var(--c-card) / <alpha-value>)",
        line: "rgb(var(--c-line) / <alpha-value>)",
        fg: "rgb(var(--c-fg) / <alpha-value>)",
        muted: "rgb(var(--c-muted) / <alpha-value>)",
        accent: {
          DEFAULT: "rgb(var(--c-accent) / <alpha-value>)",
          hover: "rgb(var(--c-accent-hover) / <alpha-value>)",
          light: "rgb(var(--c-accent-light) / <alpha-value>)",
        },
        aqua: "rgb(var(--c-aqua) / <alpha-value>)",
        rose: "rgb(var(--c-rose) / <alpha-value>)",
        success: "rgb(var(--c-success) / <alpha-value>)",
        danger: "rgb(var(--c-danger) / <alpha-value>)",
        warn: "rgb(var(--c-warn) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      borderRadius: { xl: "14px", "2xl": "22px", "3xl": "28px" },
      boxShadow: {
        glow: "0 0 0 1px rgb(var(--c-accent) / 0.4), 0 10px 40px -10px rgb(var(--c-accent) / 0.6)",
      },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
        floatUp: {
          "0%": { opacity: "0", transform: "translateY(0) scale(0.6)" },
          "15%": { opacity: "1", transform: "translateY(-20px) scale(1.1)" },
          "100%": { opacity: "0", transform: "translateY(-220px) scale(1)" },
        },
        pulseRing: {
          "0%": { boxShadow: "0 0 0 0 rgba(61,220,151,0.55)" },
          "100%": { boxShadow: "0 0 0 8px rgba(61,220,151,0)" },
        },
      },
      animation: { pulseRing: "pulseRing 1.4s ease-out infinite" },
    },
  },
  plugins: [animate],
};
export default config;
