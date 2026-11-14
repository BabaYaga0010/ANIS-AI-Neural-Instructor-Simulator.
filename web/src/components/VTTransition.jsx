import React, { useEffect, useState } from 'react'
import VTMark from './VTMark.jsx'

// Cinematic post-login hand-off. Flashes dark → bubble springs in → bars pulse →
// wordmark letter-stagger → tagline → whole lockup shrinks out, then calls onDone().
export default function VTTransition({ onDone, duration = 2100 }) {
  const [phase, setPhase] = useState('in')

  useEffect(() => {
    const out = setTimeout(() => setPhase('out'), duration - 450)
    const done = setTimeout(onDone, duration)
    return () => { clearTimeout(out); clearTimeout(done) }
  }, [onDone, duration])

  // letter-stagger for the two wordmark words
  const word = (text, startAt, color) => (
    <span className="inline-block whitespace-pre">
      {[...text].map((ch, i) => (
        <span key={i} className="vt-letter" style={{ animationDelay: `${startAt + i * 42}ms`, color }}>{ch}</span>
      ))}
    </span>
  )

  return (
    <div className={`fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[#0C0C0E] vt-stage ${phase === 'out' ? 'vt-stage-out' : ''}`} aria-hidden="true">
      {/* ambient peach glow behind the lockup */}
      <div className="absolute inset-0 vt-glow" />
      <div className="absolute top-[-30%] left-[-25%] w-[46rem] h-[46rem] rounded-full vt-orb vt-orb-a" />
      <div className="absolute bottom-[-40%] right-[-20%] w-[42rem] h-[42rem] rounded-full vt-orb vt-orb-b" />

      <div className="relative flex flex-col items-center">
        <VTMark size={150} animated className="vt-mark-pop drop-shadow-[0_0_42px_rgba(235,160,85,0.35)]" />
        <div className="mt-9 font-display font-extrabold text-5xl md:text-6xl leading-none tracking-tight select-none">
          {word('Virtual ', 320, '#F5F3EF')}
          {word('Teacher', 700, '#EBA055')}
        </div>
        <div className="vt-tagline mt-5 text-[10px] md:text-[11px] font-semibold tracking-[0.42em] text-[#8A8A8E]">YOUR CLASS, UNDERSTOOD</div>
      </div>

      {/* scan line sweep — subtle, once */}
      <div className="vt-scan" />
    </div>
  )
}
