import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: '#0b0b0e',
          elevated: '#141419',
          card: '#18181f',
          hover: '#202029',
        },
        border: {
          DEFAULT: '#272732',
          subtle: '#1e1e27',
        },
        ink: {
          DEFAULT: '#f4f4f2',
          muted: '#a1a1aa',
          dim: '#71717a',
        },
        accent: {
          DEFAULT: '#e50914',
          hover: '#cc0812',
          soft: 'rgba(229, 9, 20, 0.14)',
        },
        warm: '#e8e4da',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'sans-serif'],
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1rem',
      },
    },
  },
  plugins: [],
};

export default config;
