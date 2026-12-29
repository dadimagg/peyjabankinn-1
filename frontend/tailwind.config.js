import colors from 'tailwindcss/colors';

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx,ts,tsx}',
  ],
  // No hover styles left behind after a tap on a phone
  future: { hoverOnlyWhenSupported: true },
  theme: {
    extend: {
      colors: {
        // The blue and red of the Icelandic flag are blue-600 and red-600,
        // the other steps are tints and shades of them
        blue: {
          50: '#eff6fc',
          100: '#dbeaf7',
          200: '#b8d5ef',
          300: '#86b8e2',
          400: '#4a92cf',
          500: '#1b72b8',
          600: '#02529c',
          700: '#024482',
          800: '#033767',
          900: '#052c50',
        },
        red: {
          50: '#fef2f3',
          100: '#fde3e6',
          200: '#fbccd1',
          300: '#f6a3ac',
          400: '#ee6b79',
          500: '#e63e50',
          600: '#dc1e35',
          700: '#b9152a',
          800: '#991527',
          900: '#801726',
        },
        gray: colors.slate,
      },
    },
  },
  plugins: [],
};
