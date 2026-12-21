/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./*.html", "./src/**/*.js"],
  theme: {
    extend: {
      colors: {
        ink: { 950: "#07090d", 900: "#0c1017", 800: "#141a24", 700: "#1e2633", 600: "#2b3545" },
        brand: { 50: "#fff4ed", 100: "#ffe5d3", 300: "#ffb07a", 400: "#ff8a3d", 500: "#f26a1b", 600: "#d9530c", 700: "#b4400d" },
        steel: { 100: "#eef1f5", 200: "#dde3ea", 300: "#b9c3cf", 400: "#8b98a9" },
      },
      fontFamily: {
        display: ['"Sora"', "system-ui", "sans-serif"],
        sans: ['"Inter"', "system-ui", "sans-serif"],
      },
      keyframes: {
        kenburns: { "0%": { transform: "scale(1.15) translate(0,0)" }, "100%": { transform: "scale(1) translate(-1%, -1%)" } },
        marquee: { "0%": { transform: "translateX(0)" }, "100%": { transform: "translateX(-50%)" } },
        floaty: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-12px)" } },
        pulsering: { "0%": { transform: "scale(.9)", opacity: ".8" }, "100%": { transform: "scale(1.8)", opacity: "0" } },
        shine: { "0%": { backgroundPosition: "200% 0" }, "100%": { backgroundPosition: "-200% 0" } },
        rain: { "0%": { transform: "translateY(-10%)" }, "100%": { transform: "translateY(110%)" } },
      },
      animation: {
        kenburns: "kenburns 9s ease-out forwards",
        marquee: "marquee 40s linear infinite",
        floaty: "floaty 6s ease-in-out infinite",
        pulsering: "pulsering 2s cubic-bezier(.2,.6,.4,1) infinite",
        shine: "shine 4s linear infinite",
      },
    },
  },
  plugins: [],
};
