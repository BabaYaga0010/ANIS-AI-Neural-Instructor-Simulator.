export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        base: 'rgb(var(--base) / <alpha-value>)', panel: 'rgb(var(--panel) / <alpha-value>)',
        sidebar: 'rgb(var(--sidebar) / <alpha-value>)',
        point: 'rgb(var(--point) / <alpha-value>)',
        panel2: 'rgb(var(--panel2) / <alpha-value>)', border: 'rgb(var(--border) / <alpha-value>)',
        text: 'rgb(var(--text) / <alpha-value>)', muted: 'rgb(var(--muted) / <alpha-value>)',
        accent: 'rgb(var(--accent-rgb) / <alpha-value>)', amber: 'rgb(var(--accent-rgb) / <alpha-value>)',
        ok: 'rgb(var(--ok) / <alpha-value>)', warn: 'rgb(var(--warn) / <alpha-value>)',
        bad: 'rgb(var(--bad) / <alpha-value>)', info: 'rgb(var(--info) / <alpha-value>)'
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Sora', 'Inter', 'sans-serif']
      },
      borderRadius: { xl2: '16px' }
    }
  },
  plugins: []
}
