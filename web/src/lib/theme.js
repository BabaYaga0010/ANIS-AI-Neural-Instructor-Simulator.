// Theme system — local-only (no backend). Accent stays server-persisted; theme lives in localStorage.
export const THEMES = [
  { id: 'black', name: 'Studio Noir', desc: 'Le défaut — charbon & ambre', swatch: ['#050505', '#0D0D0D', '#EBA055'] },
  { id: 'blanc', name: 'Studio Blanc', desc: 'Fond clair, encre noire',     swatch: ['#F7F5F0', '#FFFFFF', '#141414'] },
  { id: 'encre', name: 'Encre',       desc: 'Bleu nuit profond',            swatch: ['#0E141C', '#151D29', '#EBA055'] },
  { id: 'sepia', name: 'Sépia',       desc: 'Papier chaud, encre bistre',   swatch: ['#F4EFE6', '#FBF8EF', '#2B261E'] },
]
export const applyTheme = (id) => {
  if (id === 'black') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = id
}
export const cacheTheme = (id) => { try { localStorage.setItem('vt2-theme', id) } catch {} }
export const loadTheme = () => { try { return localStorage.getItem('vt2-theme') || 'black' } catch { return 'black' } }
