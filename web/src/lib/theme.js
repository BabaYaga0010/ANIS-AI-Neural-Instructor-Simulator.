// Theme system — local-only (no backend). Accent stays server-persisted; theme lives in localStorage.
export const THEMES = [
  { id: 'black', name: 'Noir',  desc: 'Le défaut — charbon & ambre',              swatch: ['#050505', '#0D0D0D', '#EBA055'] },
  { id: 'white', name: 'Blanc', desc: 'Inversé — fond clair, encre foncée',       swatch: ['#FAFAFA', '#FFFFFF', '#141414'] },
]
export const THEME_IDS = ['black', 'white']
const sanitize = (id) => (THEME_IDS.includes(id) ? id : 'black')
export const applyTheme = (id) => {
  const t = sanitize(id)
  if (t === 'black') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = t
}
export const cacheTheme = (id) => { try { localStorage.setItem('vt2-theme', sanitize(id)) } catch {} }
export const loadTheme = () => {
  try {
    const t = sanitize(localStorage.getItem('vt2-theme'))
    if (t !== localStorage.getItem('vt2-theme')) cacheTheme(t) // heal stale values like 'blanc'/'github'
    return t
  } catch { return 'black' }
}
