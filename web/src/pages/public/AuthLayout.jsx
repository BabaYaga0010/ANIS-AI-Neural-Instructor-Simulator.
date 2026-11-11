import React from 'react'
import { GraduationCap } from 'lucide-react'
export default function AuthLayout({ children }) {
  return (
    <div className="min-h-screen bg-base text-text relative flex flex-col items-center justify-center px-4 py-10">
      <div className="vignette-overlay" aria-hidden="true" />
      <div className="grain-overlay" aria-hidden="true" />
      <a href="/" onClick={(e) => { e.preventDefault(); window.history.pushState({}, '', '/'); window.dispatchEvent(new PopStateEvent('popstate')) }} className="relative z-10 flex items-center gap-2.5 mb-6 group">
        <div className="w-10 h-10 rounded-xl bg-[#FFFFFF]/10 border border-[#FFFFFF]/30 flex items-center justify-center group-hover:border-amber/50 transition-colors">
          <GraduationCap size={22} className="text-amber" strokeWidth={1.6} />
        </div>
        <div className="font-display font-bold text-lg">Virtual <span className="text-amber">Teacher</span></div>
      </a>
      <div className="relative z-10 w-full max-w-md">{children}</div>
    </div>
  )
}
