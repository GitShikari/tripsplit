import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";
import defaultTheme from "tailwindcss/defaultTheme";

/** `hsl(var(--token) / <alpha-value>)` so opacity modifiers like `bg-primary/10` work. */
const token = (name: string) => `hsl(var(--${name}) / <alpha-value>)`;
const pair = (name: string) => ({ DEFAULT: token(name), foreground: token(`${name}-foreground`) });

const config: Config = {
  darkMode: "class",
  content: ["./src/app/**/*.{ts,tsx,mdx}", "./src/components/**/*.{ts,tsx}", "./src/lib/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: { DEFAULT: "1rem", sm: "1.5rem", lg: "2rem" },
      screens: { "2xl": "1280px" },
    },
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", ...defaultTheme.fontFamily.sans],
      },
      colors: {
        background: token("background"),
        foreground: token("foreground"),
        border: token("border"),
        input: token("input"),
        ring: token("ring"),
        card: pair("card"),
        popover: pair("popover"),
        muted: pair("muted"),
        primary: pair("primary"),
        secondary: pair("secondary"),
        accent: pair("accent"),
        success: pair("success"),
        warning: pair("warning"),
        danger: pair("danger"),
        info: pair("info"),
        cat: {
          stay: token("cat-stay"),
          food: token("cat-food"),
          transport: token("cat-transport"),
          activities: token("cat-activities"),
          shopping: token("cat-shopping"),
          other: token("cat-other"),
        },
        mode: {
          car: token("mode-car"),
          bus: token("mode-bus"),
          train: token("mode-train"),
          flight: token("mode-flight"),
          bike: token("mode-bike"),
          walk: token("mode-walk"),
          ferry: token("mode-ferry"),
          other: token("mode-other"),
        },
      },
      borderRadius: {
        "2xl": "calc(var(--radius) + 8px)",
        xl: "calc(var(--radius) + 4px)",
        lg: "var(--radius)",
        md: "calc(var(--radius) - 4px)",
        sm: "calc(var(--radius) - 8px)",
      },
      boxShadow: {
        soft: "0 1px 2px hsl(var(--shadow-color) / 0.06), 0 1px 1px hsl(var(--shadow-color) / 0.04)",
        card: "0 1px 2px hsl(var(--shadow-color) / 0.05), 0 4px 12px -2px hsl(var(--shadow-color) / 0.07)",
        elevated:
          "0 2px 4px hsl(var(--shadow-color) / 0.05), 0 12px 28px -6px hsl(var(--shadow-color) / 0.14)",
        float: "0 4px 8px hsl(var(--shadow-color) / 0.06), 0 24px 56px -12px hsl(var(--shadow-color) / 0.24)",
      },
      spacing: {
        "safe-t": "env(safe-area-inset-top)",
        "safe-b": "env(safe-area-inset-bottom)",
      },
      keyframes: {
        "fade-up": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "sheet-up": {
          from: { transform: "translateY(100%)" },
          to: { transform: "translateY(0)" },
        },
        "sheet-down": {
          // Starts from wherever a swipe-to-dismiss gesture left the sheet.
          from: { transform: "translateY(var(--sheet-drag, 0px))" },
          to: { transform: "translateY(100%)" },
        },
        shimmer: {
          from: { backgroundPosition: "200% 0" },
          to: { backgroundPosition: "-200% 0" },
        },
        "live-ping": {
          "0%": { transform: "scale(1)", opacity: "0.6" },
          "80%, 100%": { transform: "scale(2.4)", opacity: "0" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.45s cubic-bezier(0.22, 1, 0.36, 1) both",
        "sheet-up": "sheet-up 0.32s cubic-bezier(0.32, 0.72, 0, 1)",
        "sheet-down": "sheet-down 0.22s cubic-bezier(0.32, 0.72, 0, 1)",
        shimmer: "shimmer 1.8s linear infinite",
        "live-ping": "live-ping 2s cubic-bezier(0, 0, 0.2, 1) infinite",
        float: "float 6s ease-in-out infinite",
      },
    },
  },
  plugins: [animate],
};

export default config;
