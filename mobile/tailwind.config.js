/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
    "./lib/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        background: "#FFFFFF",
        card: "#F8F9FA",
        primary: "#1A1A1A",
        secondary: "#6B7280",
        accent: "#FF5A2D",
        protein: "#EF4444",
        carbs: "#D97706",
        fat: "#3B82F6",
        success: "#22C55E",
        warning: "#EF4444",
      },
    },
  },
  plugins: [],
};
