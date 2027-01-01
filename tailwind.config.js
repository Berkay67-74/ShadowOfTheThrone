/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,html}"],
  theme: {
    extend: {
      colors: {
        throne: {
          gold: "#c9a227",
          shadow: "#1a1423",
          blood: "#8b2942",
          mist: "#6b7b8c",
        },
      },
      fontFamily: {
        display: ["Cinzel", "serif"],
        body: ["Cormorant Garamond", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};