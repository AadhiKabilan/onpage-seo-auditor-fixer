/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,jsx}"
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          50: "#f4f6fb",
          100: "#e6eaf4",
          200: "#c3cde4",
          300: "#9aa9d2",
          400: "#6f83bd",
          500: "#4f65a6",
          600: "#3b4e86",
          700: "#2c3b66",
          800: "#1d2746",
          900: "#0f172a"
        }
      },fontFamily: {
        body: ["Inter", "system-ui", "sans-serif"]
      }
    }
  },
  
  plugins: [],
}

