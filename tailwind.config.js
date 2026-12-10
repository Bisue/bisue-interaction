/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Syne"', '"Space Grotesk"', '"Pretendard Variable"', 'sans-serif'],
        sans: ['"Space Grotesk"', '"Pretendard Variable"', 'Pretendard', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        obsidian: '#04050a',
        void: '#070913',
      },
    },
  },
  plugins: [],
};
