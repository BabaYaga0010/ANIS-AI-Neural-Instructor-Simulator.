// Theme system — local-only (no backend). Accent stays server-persisted; theme lives in localStorage.
export const THEMES = [
  { id: 'black',  name: 'Studio Noir',  desc: 'Le défaut — charbon & ambre · design original', swatch: ['#050505', '#0D0D0D', '#EBA055'] },
  { id: 'github', name: 'GitHub Noir',  desc: 'La palette GitHub Dark — #0D1117',              swatch: ['#0D1117', '#161B22', '#EBA055'] },
  { id: 'zinc',   name: 'Zinc',         desc: 'Palette Tailwind Zinc — SaaS moderne',         swatch: ['#09090B', '#18181B', '#EBA055'] },
  { id: 'encre',  name: 'Encre',        desc: 'Bleu nuit profond',                            swatch: ['#0E141C', '#151D29', '#EBA055'] },
  { id: 'blanc',  name: 'Studio Blanc', desc: 'Fond clair, encre noire (brand cream)',        swatch: ['#F7F5F0', '#FFFFFF', '#141414'] },
  { id: 'argent', name: 'Argent',       desc: 'Gris clair froid — papier non-crème',          swatch: ['#FAFAFA', '#FFFFFF', '#141414'] },
  { id: 'sepia',  name: 'Sépia',        desc: 'Papier chaud, encre bistre',                   swatch: ['#F4EFE6', '#FBF8EF', '#2B261E'] },
]
export const applyTheme = (id) => {
  if (id === 'black') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = id
}
export const cacheTheme = (id) => { try { localStorage.setItem('vt2-theme', id) } catch {} }
export const loadTheme = () => { try { return localStorage.getItem('vt2-theme') || 'black' } catch { return 'black' } }
