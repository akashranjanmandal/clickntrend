/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Every colour follows the active festival theme (CSS variables in src/themes/themes.css)
        gold: {
          DEFAULT: 'rgb(var(--c-accent) / <alpha-value>)',
          light: 'rgb(var(--c-accent-light) / <alpha-value>)',
          dark: 'rgb(var(--c-accent-dark) / <alpha-value>)',
        },
        premium: {
          gold: 'rgb(var(--c-accent) / <alpha-value>)',
          charcoal: 'rgb(var(--c-ink) / <alpha-value>)',
          cream: 'rgb(var(--c-paper) / <alpha-value>)',
          burgundy: 'rgb(var(--c-wine) / <alpha-value>)',
        },
        theme: {
          accent: 'rgb(var(--c-accent) / <alpha-value>)',
          'accent-light': 'rgb(var(--c-accent-light) / <alpha-value>)',
          'accent-dark': 'rgb(var(--c-accent-dark) / <alpha-value>)',
          ink: 'rgb(var(--c-ink) / <alpha-value>)',
          paper: 'rgb(var(--c-paper) / <alpha-value>)',
          wine: 'rgb(var(--c-wine) / <alpha-value>)',
          festive: 'rgb(var(--c-festive) / <alpha-value>)',
          'hero-1': 'rgb(var(--c-hero-1) / <alpha-value>)',
          'hero-2': 'rgb(var(--c-hero-2) / <alpha-value>)',
          'hero-3': 'rgb(var(--c-hero-3) / <alpha-value>)',
          'hero-ink': 'rgb(var(--c-hero-ink) / <alpha-value>)',
          'on-accent': 'rgb(var(--c-on-accent) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        // Fraunces: variable serif (300–700 + italics) used for all display headings
        serif: ['Fraunces', 'Georgia', 'serif'],
      },
      animation: {
        'fade-in': 'fadeIn 0.5s ease-in-out',
        'slide-up': 'slideUp 0.3s ease-out',
        'spin-slow': 'spin-slow 60s linear infinite',
        marquee: 'marquee 40s linear infinite',
      },
      keyframes: {
        flicker: {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '45%': { opacity: '0.82', transform: 'scale(0.96) rotate(-1.5deg)' },
          '70%': { opacity: '0.95', transform: 'scale(1.03) rotate(1deg)' },
        },
        'spin-slow': { to: { transform: 'rotate(360deg)' } },
        marquee: { to: { transform: 'translateX(-50%)' } },
        scrollcue: { '0%': { transform: 'translateY(-100%)' }, '100%': { transform: 'translateY(200%)' } },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(20px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
      },
    },
  },
  plugins: [],
}