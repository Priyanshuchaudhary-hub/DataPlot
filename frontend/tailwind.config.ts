import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "#E9E2FF",
        input: "#E9E2FF",
        ring: "#A58AF8",
        background: "#FFFFFF",
        foreground: "#1E1B2E",
        brand: {
          DEFAULT: "#A58AF8",      // PRIMARY PURPLE: #A58AF8
          primary: "#A58AF8",
          secondary: "#8B6CE8",    // SECONDARY PURPLE: #8B6CE8
          light: "#B199FA",        // LIGHT PURPLE HIGHLIGHT: #B199FA
          highlight: "#B199FA",
          dark: "#8B6CE8",
          shadow: "#8B6CE8",
          activeBg: "#F3EEFF",
          50: "#FAF8FF",
          100: "#F3EEFF",
          200: "#E9E2FF",          // BORDER: #E9E2FF
          300: "#D3C2FD",
          400: "#B199FA",
          500: "#A58AF8",
          600: "#8B6CE8",
          700: "#7552D8",
          800: "#5E37BF",
          900: "#1E1B2E",          // PRIMARY TEXT: #1E1B2E
        },
        surface: {
          DEFAULT: "#FFFFFF",      // BACKGROUND: #FFFFFF
          secondary: "#F8F6FF",    // SECONDARY BACKGROUND: #F8F6FF
          border: "#E9E2FF",
        },
        ink: {
          primary: "#1E1B2E",      // PRIMARY TEXT: #1E1B2E
          secondary: "#77718A",    // SECONDARY TEXT: #77718A
        },
        state: {
          success: "#16A36A",      // SUCCESS: #16A36A
          warning: "#E9A23B",      // WARNING: #E9A23B
          error: "#E05252",        // ERROR: #E05252
        },
        primary: {
          DEFAULT: "#A58AF8",
          foreground: "#FFFFFF",
        },
        secondary: {
          DEFAULT: "#F8F6FF",
          foreground: "#1E1B2E",
        },
        destructive: {
          DEFAULT: "#E05252",
          foreground: "#FFFFFF",
        },
        muted: {
          DEFAULT: "#F8F6FF",
          foreground: "#77718A",
        },
        accent: {
          DEFAULT: "#F3EEFF",
          foreground: "#8B6CE8",
        },
        popover: {
          DEFAULT: "#FFFFFF",
          foreground: "#1E1B2E",
        },
        card: {
          DEFAULT: "#FFFFFF",
          foreground: "#1E1B2E",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [],
};
export default config;
