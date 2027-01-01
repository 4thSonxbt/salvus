import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["selector", '[data-theme="dark"]'],
  content: [
    "./app/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
  extend: {
    fontFamily: {
      sans: ["var(--font-rethink-sans)", "sans-serif"],
    },
      colors: {
        // Dark-first surfaces driven by CSS variables (see globals.css)
        night: "rgb(var(--bg) / <alpha-value>)",
        panel: "rgb(var(--panel) / <alpha-value>)",
        card: "rgb(var(--card) / <alpha-value>)",
        edge: "rgb(var(--edge) / <alpha-value>)",
        pill: "rgb(var(--pill) / <alpha-value>)",
        active: "rgb(var(--active) / <alpha-value>)",
        faint: "rgb(var(--muted) / <alpha-value>)",
        fg: "rgb(var(--fg) / <alpha-value>)",
        skybase: "#87CEFA",
        skyprimary: "#0EA5E9",
        skydeep: "#0284C7",
        skylight: "#E0F2FE",
        skyborder: "#BAE6FD",
        danger: "#DC2626",
        safe: "#059669",
        warn: "#F59E0B",
        royal: "#1D4ED8",
        ink: "#090E1A",
      },
    },
  },
  plugins: [],
};
export default config;