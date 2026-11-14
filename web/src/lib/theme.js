// Theme system — local-only (no backend). Accent stays server-persisted; theme lives in localStorage.
export const THEMES = [
  { id: 'black', name: 'Noir',  desc: 'Le défaut — charbon & ambre',              swatch: ['#050505', '#0D0D0D', '#EBA055'] },
  { id: 'white', name: 'Blanc', desc: 'Inversé — fond clair, encre foncée',       swatch: ['#FAFAFA', '#FFFFFF', '#141414'] },
]
export const applyTheme = (id) => {
  if (id === 'black') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = id
}
export const cacheTheme = (id) => { try { localStorage.setItem('vt2-theme', id) } catch {} }
export const loadTheme = () => { try { return localStorage.getItem('vt2-theme') || 'black' } catch { return 'black' } }
