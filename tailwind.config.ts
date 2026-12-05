import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "rgba(255, 240, 226, 0.08)",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "rgba(54, 40, 32, 0.96)",
          foreground: "hsl(var(--popover-foreground))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
          50: "#FFFDF9",
          100: "#FFFAF5",
          200: "#FFF0E2",
          300: "#FFDCAE",
          400: "#E0D3C8",
          500: "#B89B86",
          600: "#7D6354",
          700: "#5A4438",
          800: "#3E2F26",
          900: "#251913",
          950: "#180C05",
        },
        coffee: {
          base: "#7D6354",
          cream: "#FFFAF5",
          secondary: "#E0D3C8",
          dark: "#251913",
          shell: "rgba(62, 47, 38, 0.72)",
          glass: "rgba(255, 240, 226, 0.08)",
          glass2: "rgba(255, 240, 226, 0.17)",
          border: "rgba(255, 240, 226, 0.16)",
          focus: "#FFDCAE",
          success: "#C8E89E",
          error: "#FFADA0",
          warning: "#FFD47C",
          info: "#ACC8DC",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        // Examination CBT specific palettes
        cbt: {
          answered: "#22c55e",
          notAnswered: "#ef4444",
          notVisited: "#94a3b8",
          review: "#8b5cf6",
          reviewAnswered: "#d946ef",
        }
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-inter)", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;

