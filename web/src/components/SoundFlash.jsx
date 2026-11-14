import React, { useEffect, useRef, useState } from 'react'
import { Send, Sparkles, CheckCircle2, AlertCircle } from 'lucide-react'

// Visual cue that rides with every UI sound (a11y / clarity) — bottom-right, quiet, auto-fade.
const MAP = {
  send:   { icon: <Send size={12} />,        label: 'envoyé' },
  answer: { icon: <Sparkles size={12} />,    label: 'réponse' },
  ready:  { icon: <CheckCircle2 size={12} />, label: 'séance prête' },
  error:  { icon: <AlertCircle size={12} />, label: 'erreur' },
}

export default function SoundFlash() {
  const [item, setItem] = useState(null)
  const timer = useRef(null)
  useEffect(() => {
    const onSound = (e) => {
      const kind = e?.detail?.kind
      if (kind && MAP[kind]) {
        setItem({ kind, key: Date.now() })
        clearTimeout(timer.current)
        timer.current = setTimeout(() => setItem(null), 1400)
      }
    }
    window.addEventListener('vt-sound', onSound)
    return () => { window.removeEventListener('vt-sound', onSound); clearTimeout(timer.current) }
  }, [])
  if (!item) return null
  const m = MAP[item.kind]
  const tone = item.kind === 'error' ? 'text-bad border-bad/40 bg-bad/15' : item.kind === 'ready' ? 'text-ok border-ok/40 bg-ok/15' : 'text-amber border-amber/40 bg-amber/15'
  return (
    <div key={item.key} aria-live="polite" className={`fixed bottom-6 right-6 z-[120] flex items-center gap-1.5 text-[11px] font-semibold border rounded-full pl-2.5 pr-3 py-1.5 backdrop-blur-sm shadow-lg animate-soundFlash pointer-events-none ${tone}`}>
      {m.icon}<span>{m.label}</span>
    </div>
  )
}
