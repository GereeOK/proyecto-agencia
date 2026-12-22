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
        // Amarillo del sol del logo: botones sobre fondo oscuro o foto, siempre
        // con letra oscura (9,3:1). No va sobre blanco (1,6:1).
        sol: {
          300: "#ffe6a3",
          400: "#fdc43f",
          500: "#f3b01d",
        },
        // Celeste: solo información y "esperando confirmación".
        celeste: {
          50:  "#e2f0ff",
          100: "#badcfe",
          600: "#1266a9",
          700: "#0a4f86",
        },
      },
    },
  },
  plugins: [],
}

