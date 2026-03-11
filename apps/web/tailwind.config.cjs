/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        primary: "var(--color-accent)",
        "primary-dark": "var(--color-accent-strong)",
        "primary-light": "var(--color-accent-soft)",
        "brown-dark": "var(--color-text)",
        "brown-light": "var(--color-text-muted)",
        "background-light": "var(--color-bg)",
        "background-dark": "var(--color-bg-alt)",
        "card-light": "var(--color-card)",
        "card-dark": "var(--color-card-strong)",
        "text-light-primary": "var(--color-text)",
        "text-dark-primary": "var(--color-text)",
        "text-light-secondary": "var(--color-text-muted)",
        "text-dark-secondary": "var(--color-text-muted)",
        "border-light": "var(--color-border)",
        "border-dark": "var(--color-border)",
        "accent-cool": "var(--color-accent-cool)",
      },
      fontFamily: {
        display: ["Inter", "sans-serif"],
        sans: ["Inter", "Source Sans 3", "sans-serif"],
      },
      borderRadius: {
        DEFAULT: "14px",
        lg: "18px",
        xl: "22px",
      },
      boxShadow: {
        soft: "0 18px 40px -28px var(--color-shadow-strong)",
        softsm: "0 10px 24px -20px var(--color-shadow)",
      },
    },
  },
  plugins: [require("@tailwindcss/forms"), require("@tailwindcss/typography")],
};
