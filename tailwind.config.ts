import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

const config: Config = {
  darkMode: ["class"],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#070812",
        surface: "#0E1020",
        card: "#14172A",
        line: "#262A44",
        fg: "#F5F6FF",
        muted: "#9AA0BD",
        accent: {
          DEFAULT: "#8B7BFF",
          hover: "#7765F5",
          soft: "rgba(139,123,255,0.18)",
          light: "#B8ADFF",
        },
        aqua: "#4FD1E8",
        rose: "#FF7AB6",
        success: "#3DDC97",
        danger: "#FF6B7D",
        warn: "#FFC15A",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      borderRadius: { xl: "14px", "2xl": "22px", "3xl": "28px" },
      boxShadow: {
        glow: "0 0 0 1px rgba(139,123,255,0.4), 0 10px 40px -10px rgba(139,123,255,0.6)",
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
