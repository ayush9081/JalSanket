/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Soft UI base surface — cool slate-blue canvas (#e6ebf2)
        paper: {
          DEFAULT: '#e6ebf2',
          light: '#eef2f7',
          dark: '#dbe2ec',
          deep: '#d2dbe7',
        },
        // High-contrast slate ink scale for readable text on #e6ebf2
        ink: {
          50: '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          300: '#cbd5e1',
          400: '#94a3b8',
          500: '#64748b',
          600: '#475569',
          700: '#334155',
          800: '#1e293b',
          900: '#1e293b',
          950: '#0f172a',
        },
        // Deep teal / river-green accent scale used for primary actions and links
        brand: {
          50: '#eef7f6',
          100: '#d5ecea',
          200: '#aedbd7',
          300: '#7cc3bd',
          400: '#45a39d',
          500: '#21857f',
          600: '#136b66',
          700: '#0f5551',
          800: '#0f4442',
          900: '#0e3836',
          950: '#062120',
        },
        // Legacy aliases so any stray dark-theme utility still resolves inside the light system
        navy: {
          950: '#eef2f7',
          900: '#e6ebf2',
          850: '#dbe2ec',
          800: '#d2dbe7',
          700: '#c5cdd8',
        },
        surface: {
          DEFAULT: '#e6ebf2',
          light: '#eef2f7',
        },
        // Restrained accents for module icon wells and semantic highlights
        electric: {
          cyan: '#0e7490',
          indigo: '#136b66',
          emerald: '#047857',
          amber: '#b45309',
          coral: '#be123c',
          blue: '#1d4ed8',
        },
        // Teal scale kept as legacy `cyan-*` class aliases
        cyan: {
          50: '#eef7f6',
          100: '#d5ecea',
          200: '#aedbd7',
          300: '#7cc3bd',
          400: '#45a39d',
          500: '#21857f',
          600: '#136b66',
          700: '#0f5551',
        },
      },
      fontFamily: {
        sans: [
          '"Inter"',
          '"Plus Jakarta Sans"',
          '"Noto Sans Devanagari"',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'sans-serif',
        ],
        display: [
          '"Inter"',
          '"Plus Jakarta Sans"',
          '"Noto Sans Devanagari"',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'sans-serif',
        ],
      },
      boxShadow: {
        // Soft UI neumorphic shadows — refined, low-halo soft depth on #e6ebf2
        neu: '6px 6px 14px rgba(163,177,198,0.45), -6px -6px 14px rgba(255,255,255,0.85)',
        'neu-sm': '4px 4px 10px rgba(163,177,198,0.4), -4px -4px 10px rgba(255,255,255,0.82)',
        'neu-lg': '8px 8px 20px rgba(163,177,198,0.45), -8px -8px 20px rgba(255,255,255,0.85)',
        'neu-inset': 'inset 4px 4px 8px rgba(163,177,198,0.48), inset -4px -4px 8px rgba(255,255,255,0.85)',
        'neu-inset-sm': 'inset 2px 2px 5px rgba(163,177,198,0.42), inset -2px -2px 5px rgba(255,255,255,0.85)',
        'glow-cyan': '0 18px 40px -24px rgba(15, 85, 81, 0.35)',
        'glow-indigo': '0 18px 40px -24px rgba(19, 107, 102, 0.35)',
        'glow-emerald': '0 18px 40px -24px rgba(4, 120, 87, 0.32)',
        'glow-amber': '0 18px 40px -24px rgba(180, 83, 9, 0.32)',
        'glow-coral': '0 18px 40px -24px rgba(190, 18, 60, 0.3)',
        'glow-blue': '0 18px 40px -24px rgba(29, 78, 216, 0.3)',
        'card-deep': '6px 6px 14px rgba(163,177,198,0.45), -6px -6px 14px rgba(255,255,255,0.85)',
        glass: '6px 6px 14px rgba(163,177,198,0.45), -6px -6px 14px rgba(255,255,255,0.85)',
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
