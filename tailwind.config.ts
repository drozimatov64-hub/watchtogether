import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

const config: Config = {
  darkMode: ["class"],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#09090B",
        surface: "#111114",
        card: "#18181B",
        line: "#27272A",
        fg: "#FAFAFA",
        muted: "#A1A1AA",
        accent: {
          DEFAULT: "#8B5CF6",
          hover: "#7C3AED",
          soft: "rgba(139,92,246,0.14)",
        },
        success: "#34D399",
        danger: "#F87171",
        warn: "#FBBF24",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      borderRadius: { xl: "14px", "2xl": "20px" },
      boxShadow: {
        glow: "0 0 0 1px rgba(139,92,246,0.35), 0 8px 40px -8px rgba(139,92,246,0.45)",
      },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
        floatUp: {
          "0%": { opacity: "0", transform: "translateY(0) scale(0.6)" },
          "15%": { opacity: "1", transform: "translateY(-20px) scale(1.1)" },
          "100%": { opacity: "0", transform: "translateY(-220px) scale(1)" },
        },
        pulseRing: {
          "0%": { boxShadow: "0 0 0 0 rgba(52,211,153,0.55)" },
          "100%": { boxShadow: "0 0 0 8px rgba(52,211,153,0)" },
        },
      },
      animation: { pulseRing: "pulseRing 1.4s ease-out infinite" },
    },
  },
  plugins: [animate],
};
export default config;
