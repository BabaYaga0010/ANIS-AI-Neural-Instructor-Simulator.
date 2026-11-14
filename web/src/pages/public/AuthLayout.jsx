import React from 'react'
import { motion } from 'framer-motion'
import VTMark from '../../components/VTMark.jsx'
export default function AuthLayout({ children }) {
  return (
    <div className="min-h-screen bg-base text-text relative flex flex-col items-center justify-center px-4 py-10">
      <div className="vignette-overlay" aria-hidden="true" />
      <div className="grain-overlay" aria-hidden="true" />
      {/* cinematic ambient orbs drifting behind the login card */}
      <div className="absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <div className="absolute w-[34rem] h-[34rem] rounded-full mix-blend-overlay filter blur-[80px] opacity-30 animate-drift" style={{ top: '-40%', left: '-10%', background: '#F2B880' }} />
        <div className="absolute w-[30rem] h-[30rem] rounded-full mix-blend-overlay filter blur-[80px] opacity-20 animate-drift animate-drift-delay" style={{ bottom: '-20%', right: '-15%', background: '#22D3EE' }} />
      </div>
      <a href="/" onClick={(e) => { e.preventDefault(); window.history.pushState({}, '', '/'); window.dispatchEvent(new PopStateEvent('popstate')) }} className="relative z-10 flex items-center gap-2.5 mb-6 group">
        <VTMark size={40} className="group-hover:scale-105 transition-transform duration-300" />
        <div className="leading-tight">
          <div className="font-display font-bold text-lg">Virtual <span className="text-amber">Teacher</span></div>
          <div className="text-[8px] font-semibold tracking-[0.32em] text-muted">YOUR CLASS, UNDERSTOOD</div>
        </div>
      </a>
      <div className="relative z-10 w-full max-w-md">{children}</div>
    </div>
  )
}
