export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        base: '#050505', panel: '#0D0D0D', panel2: '#111111', border: '#1E1E1E',
        text: '#F5F5F5', muted: '#8A8A8A', accent: 'rgb(var(--accent-rgb) / <alpha-value>)', amber: 'rgb(var(--accent-rgb) / <alpha-value>)',
        ok: '#34D399', warn: '#FBBF24', bad: '#F87171', info: '#60A5FA'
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
