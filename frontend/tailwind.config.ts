import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    // Strictly restrict palette to the 9 ZADNA design tokens (+ transparent/current/inherit).
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      inherit: 'inherit',
      olive: '#354F32',
      green: '#6B8E45',
      cream: '#F7F4E9',
      white: '#FFFFFF',
      earth: '#A4774E',
      terracotta: '#C85A32',
      amber: '#D9A21B',
      blueslate: '#4A6A82',
      charcoal: '#252A24',
    },
    extend: {
      fontFamily: {
        sora: ['Sora', 'IBM Plex Sans Arabic', 'sans-serif'],
        inter: ['Inter', 'IBM Plex Sans Arabic', 'sans-serif'],
        arabic: ['IBM Plex Sans Arabic', 'Inter', 'sans-serif'],
      },
      borderRadius: {
        card: '16px',
        btn: '12px',
      },
      boxShadow: {
        rest: 'var(--shadow-rest)',
        hover: 'var(--shadow-hover)',
        pressed: 'var(--shadow-pressed)',
        overlay: 'var(--shadow-overlay)',
        sticky: 'var(--shadow-sticky)',
      },
      borderColor: {
        subtle: 'var(--border-subtle)',
        hover: 'var(--border-hover)',
      },
      maxWidth: {
        page: '1280px',
      },
      transitionTimingFunction: {
        zadna: 'var(--ease-out)',
      },
      transitionDuration: {
        zadna: 'var(--dur-base)',
      },
    },
  },
  plugins: [],
};

export default config;
