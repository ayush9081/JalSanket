/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Warm editorial paper canvas — cream / off-white surfaces
        paper: {
          DEFAULT: '#f6f4ef',
          light: '#fbfaf7',
          dark: '#ece8df',
          deep: '#e3ded2',
        },
        // Ink / charcoal text and hairline scale (#141816 → #47524c are the core text tones)
        ink: {
          50: '#f4f6f4',
          100: '#e6eae7',
          200: '#cdd5cf',
          300: '#a7b2aa',
          400: '#68756d',
          500: '#46514b',
          600: '#3f4a44',
          700: '#2f3833',
          800: '#212825',
          900: '#191f1c',
          950: '#141816',
        },
        // Deep emerald / forest-teal accent scale (#0f4c3a / #135d47 are the signature tones)
        brand: {
          50: '#eef6f1',
          100: '#d9ece3',
          200: '#b5dac8',
          300: '#86c1a7',
          400: '#52a184',
          500: '#2c8264',
          600: '#135d47',
          700: '#0f4c3a',
          800: '#0c3d2f',
          900: '#0a3026',
          950: '#06211a',
        },
        // Legacy aliases so any stray dark-theme utility still resolves inside the light system
        navy: {
          950: '#fbfaf7',
          900: '#f6f4ef',
          850: '#ece8df',
          800: '#e3ded2',
          700: '#d5cfc1',
        },
        surface: {
          DEFAULT: '#fbfaf7',
          light: '#ffffff',
        },
        // Restrained editorial accents (no neon): forest teal, sea-teal, river blue, ochre, clay
        electric: {
          cyan: '#135d47',
          indigo: '#2f6f6a',
          emerald: '#1f8a63',
          amber: '#c9852b',
          coral: '#c25b48',
          blue: '#3b6f95',
        },
        // Ember/green scale kept as brand tones for any legacy `cyan-*` class
        cyan: {
          50: '#eef6f1',
          100: '#d9ece3',
          200: '#b5dac8',
          300: '#86c1a7',
          400: '#52a184',
          500: '#2c8264',
          600: '#135d47',
          700: '#0f4c3a',
        },
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          '"Noto Sans Devanagari"',
          'ui-sans-serif',
          'system-ui',
          'sans-serif',
        ],
        display: [
          '"Newsreader"',
          '"Noto Serif Devanagari"',
          'Georgia',
          'ui-serif',
          'serif',
        ],
      },
      boxShadow: {
        'glow-cyan': '0 22px 46px -24px rgba(15, 76, 58, 0.45)',
        'glow-indigo': '0 22px 46px -24px rgba(47, 111, 106, 0.42)',
        'glow-emerald': '0 22px 46px -24px rgba(31, 138, 99, 0.42)',
        'glow-amber': '0 22px 46px -24px rgba(201, 133, 43, 0.4)',
        'glow-coral': '0 22px 46px -24px rgba(194, 91, 72, 0.38)',
        'glow-blue': '0 22px 46px -24px rgba(59, 111, 149, 0.4)',
        'card-deep':
          '0 30px 70px -38px rgba(24, 40, 32, 0.35), 0 12px 28px -18px rgba(24, 40, 32, 0.18)',
        glass:
          'inset 0 1px 0 0 rgba(255, 255, 255, 0.85), 0 20px 50px -32px rgba(24, 40, 32, 0.28)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        'float-slow': {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '0.55' },
          '50%': { opacity: '1' },
        },
        blob: {
          '0%, 100%': { transform: 'translate3d(0, 0, 0) scale(1)' },
          '33%': { transform: 'translate3d(4%, -5%, 0) scale(1.06)' },
          '66%': { transform: 'translate3d(-4%, 4%, 0) scale(0.96)' },
        },
        'gradient-pan': {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
      },
      animation: {
        float: 'float 7s ease-in-out infinite',
        'float-slow': 'float-slow 7.5s ease-in-out infinite',
        'fade-up': 'fade-up 0.6s ease-out both',
        'pulse-soft': 'pulse-soft 3.2s ease-in-out infinite',
        blob: 'blob 20s ease-in-out infinite',
        'gradient-pan': 'gradient-pan 9s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
