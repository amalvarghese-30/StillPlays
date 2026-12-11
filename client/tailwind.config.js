/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        sw: {
          obsidian: 'var(--sw-bg-obsidian)',
          charcoal: 'var(--sw-bg-charcoal)',
          graphite: 'var(--sw-bg-graphite)',
          surface: 'var(--sw-surface)',
          glass: 'var(--sw-glass)',
          text: 'var(--sw-text-primary)',
          muted: 'var(--sw-text-muted)',
          subtle: 'var(--sw-text-subtle)',
          accent: 'var(--sw-accent)',
          amber: '#d97706',
          burgundy: '#6b2149',
        },
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.375rem',
      },
      boxShadow: {
        artwork: '0 24px 60px -15px rgba(0, 0, 0, 0.72), 0 0 1px rgba(255, 255, 255, 0.14)',
        glass: '0 12px 40px rgba(0, 0, 0, 0.45)',
      },
    },
  },
  plugins: [],
};
