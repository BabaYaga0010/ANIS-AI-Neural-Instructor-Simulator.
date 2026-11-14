// Virtual Teacher — subtle UI sounds (WebAudio synth, no assets, fully offline).
// Off by default on first visit. User-controlled via Settings → Sons.
const KEY = 'vt2-sound'

export const defaultSoundState = () => ({ enabled: false, volume: 0.5 })
export const loadSoundState = () => {
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && typeof v === 'object' ? { enabled: !!v.enabled, volume: clampVol(v.volume) } : defaultSoundState() } catch { return defaultSoundState() }
}
const clampVol = (v) => (Number.isFinite(v) ? Math.min(Math.max(Number(v), 0), 1) : 0.5)
export const saveSoundState = (s) => { try { localStorage.setItem(KEY, JSON.stringify({ enabled: !!s.enabled, volume: clampVol(s.volume) })) } catch {} }

let ctx = null
let master = null   // shared gain stage (was recreated per tone → leak + unpredictable loudness)

const ensureCtx = () => {
  if (ctx) return ctx
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  ctx = new AC()
  master = ctx.createGain()      // max 30% — quiet by design
  master.connect(ctx.destination)
  return ctx
}
const getMaster = () => {
  const s = loadSoundState()
  if (!master && ctx) { master = ctx.createGain(); master.connect(ctx.destination) }
  if (master) master.gain.value = 0.3 * (s.volume ?? 0.5)
  return master
}

const tone = ({ freq, type = 'sine', at = 0, dur = 0.12, peak = 1 }) => {
  const c = ctx
  const t0 = c.currentTime + at
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type; o.frequency.value = freq
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.linearRampToValueAtTime(peak, t0 + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  o.connect(g); g.connect(getMaster())
  o.start(t0); o.stop(t0 + dur + 0.02)
}

// kinds: send tick · answer two-note · ready chime · low error tone
export const playSound = async (kind) => {
  const s = loadSoundState()
  if (!s.enabled) return false
  if (!ensureCtx()) return false
  // await resume BEFORE scheduling any oscillators — starting while suspended = silence
  if (ctx.state === 'suspended') { try { await ctx.resume() } catch { return false } }
  switch (kind) {
    case 'send':   tone({ freq: 1400, type: 'sine', at: 0,     dur: 0.06, peak: 0.8 }); break
    case 'answer': tone({ freq: 659,  type: 'sine', at: 0,     dur: 0.14, peak: 0.9 }); tone({ freq: 880, type: 'sine', at: 0.13, dur: 0.16, peak: 0.9 }); break // E5 → A5
    case 'ready':  tone({ freq: 1047, type: 'sine', at: 0,     dur: 0.13, peak: 0.85 }); tone({ freq: 1568, type: 'sine', at: 0.09, dur: 0.19, peak: 0.85 }); break // C6 → G6
    case 'error':  tone({ freq: 220,  type: 'square', at: 0,   dur: 0.17, peak: 0.45 }); break
    default: return false
  }
  // visual cue always rides with the sound
  try { window.dispatchEvent(new CustomEvent('vt-sound', { detail: { kind } })) } catch {}
  return true
}
