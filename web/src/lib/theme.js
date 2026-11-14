// Theme system — local-only (no backend). Accent stays server-persisted; theme lives in localStorage.
export const THEMES = [
  { id: 'black',  name: 'Studio Noir',  desc: 'Le défaut — charbon & ambre',                   swatch: ['#050505', '#0d0d0d', '#EBA055'] },
  { id: 'github', name: 'GitHub Noir',  desc: 'GitHub Dark — le standard du dev',              swatch: ['#0D1117', '#161B22', '#EBA055'] },
  { id: 'argent', name: 'Argent',       desc: 'Fond clair — papier propre',                    swatch: ['#FAFAFA', '#FFFFFF', '#141414'] },
]
export const applyTheme = (id) => {
  if (id === 'black') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = id
}
export const cacheTheme = (id) => { try { localStorage.setItem('vt2-theme', id) } catch {} }
export const loadTheme = () => { try { return localStorage.getItem('vt2-theme') || 'black' } catch { return 'black' } }
