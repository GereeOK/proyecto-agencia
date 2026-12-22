/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Verde de marca. Es la misma paleta que Color.kt en la app: el 600 es
        // el color principal (5,4:1 con texto blanco) y el 900, los fondos oscuros.
        primary: {
          50:  "#edf9f3",
          100: "#d3f3e4",
          200: "#a6e9cd",
          300: "#6fd6ac",
          400: "#2fb583",
          500: "#00935e",
          600: "#007a4d",
          700: "#006340",
          800: "#1c3d2a",
          900: "#152c1e",
        },
      },
    },
  },
  plugins: [],
}

