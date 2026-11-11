export const ACCENTS = [
  { name: 'Amber', value: '#F2B880', rgb: '242 184 128' },
  { name: 'Émeraude', value: '#34D399', rgb: '52 211 153' },
  { name: 'Cyan', value: '#22D3EE', rgb: '34 211 238' },
  { name: 'Bleu', value: '#60A5FA', rgb: '96 165 250' },
  { name: 'Violet', value: '#A78BFA', rgb: '167 139 250' },
  { name: 'Rose', value: '#FB7185', rgb: '251 113 133' },
  { name: 'Rouge', value: '#F87171', rgb: '248 113 113' },
  { name: 'Or', value: '#FBBF24', rgb: '251 191 36' },
  { name: 'Menthe', value: '#6EE7B7', rgb: '110 231 183' },
  { name: 'Studio — Blanc pur', value: '#FFFFFF', rgb: '255 255 255' },
]
export const DEFAULT_ACCENT = ACCENTS[0]
export const applyAccent = (a) => {
  const root = document.documentElement.style
  root.setProperty('--accent', a.value)
  root.setProperty('--accent-rgb', a.rgb)
}
export const loadCachedAccent = () => { try { return JSON.parse(localStorage.getItem('vt2-accent')) || null } catch { return null } }
export const cacheAccent = (a) => { try { localStorage.setItem('vt2-accent', JSON.stringify(a)) } catch {} }
export const accentByValue = (v) => ACCENTS.find(a => a.value === v) || ACCENTS.find(a => a.name === v) || null
