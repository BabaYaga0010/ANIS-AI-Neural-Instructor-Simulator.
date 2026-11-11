import React, { useEffect, useState } from 'react'
import { GraduationCap } from 'lucide-react'

export default function Intro({ onDone }) {
  const [leaving, setLeaving] = useState(false)
  const [open, setOpen] = useState(false)
  const done = () => { setLeaving(true); setTimeout(onDone, 450) }
  useEffect(() => {
    const t0 = setTimeout(() => setOpen(true), 60)      // letterbox bars open
    const t = setTimeout(done, 3400)                     // auto-dismiss
    const onKey = () => done()
    window.addEventListener('keydown', onKey)
    return () => { clearTimeout(t0); clearTimeout(t); window.removeEventListener('keydown', onKey) }
  }, []) // eslint-disable-line
  return (
    <div onClick={done} role="button" aria-label="Passer l'intro" className={`fixed inset-0 z-[100] bg-black flex flex-col items-center justify-center cursor-pointer overflow-hidden transition-opacity duration-500 ${leaving ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
      <div className={`letterbox letterbox-top ${open ? 'letterbox-open' : ''}`} aria-hidden="true" />
      <div className={`letterbox letterbox-bottom ${open ? 'letterbox-open' : ''}`} aria-hidden="true" />
      <div className="relative flex flex-col items-center">
        <div className="absolute -inset-12 rounded-full bg-white/[0.06] blur-3xl" aria-hidden="true" />
        <div className="relative w-24 h-24 rounded-2xl bg-[#0D0D0D] border border-white/25 flex items-center justify-center overflow-hidden shadow-[0_0_60px_-10px_rgba(255,255,255,0.25)]">
          {/* draw-in logo: svg stroke circle + cap glyph fading in */}
          <svg viewBox="0 0 96 96" className="absolute inset-0 w-full h-full" aria-hidden="true">
            <rect x="6" y="6" width="84" height="84" rx="18" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" className="logo-draw" />
          </svg>
          <GraduationCap size={44} className="relative text-white logo-fade" strokeWidth={1.4} />
          <div className="absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-white/40 to-transparent sweep" aria-hidden="true" />
        </div>
        <h1 className="relative font-display font-extrabold text-4xl md:text-5xl mt-7 text-text tracking-tight logo-fade-late">Virtual <span className="text-white">Teacher</span></h1>
        <p className="relative text-[10px] uppercase tracking-[.35em] text-muted mt-3 logo-fade-late">L'assistant d'études pour vos cours BBB</p>
        <p className="relative text-[10px] uppercase tracking-[.2em] text-muted/60 mt-10">Cliquer ou une touche pour passer</p>
      </div>
    </div>
  )
}
