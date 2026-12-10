import tailwindcssAnimate from 'tailwindcss-animate'

export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0a0a0c',
        'surface-low': '#131317',
        surface: '#1d1d23',
        'surface-high': '#2a2a31',
        'surface-bright': '#36363e',
        primary: '#14b8a6',
        'primary-action': '#0f766e',
        'on-surface': '#f2f2f5',
        'on-s2': '#dcdce4',
        'on-s3': '#a8a8b4',
        'sev-high': '#f87171',
        'sev-med': '#fb923c',
        'sev-low': '#4ade80',
        'sev-obs': '#818cf8',
        'sev-critical': '#dc2626',
        'sev-improvement': '#38bdf8',
      },
      textColor: {
        primary: 'rgb(var(--primary-text-rgb) / <alpha-value>)',
        'on-s2': 'rgb(var(--on-s2-rgb) / <alpha-value>)',
        'on-s3': 'rgb(var(--on-s3-rgb) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['DM Sans Variable', 'system-ui', 'sans-serif'],
        display: ['Bricolage Grotesque Variable', 'DM Sans Variable', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
        plex: ['IBM Plex Mono', 'monospace'],
        'serif-display': ['Instrument Serif', 'serif'],
      },
    },
  },
  plugins: [tailwindcssAnimate],
}
