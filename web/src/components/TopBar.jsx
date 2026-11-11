import React from 'react'
import { ChevronRight, Menu } from 'lucide-react'
import ClockChip from './ClockChip.jsx'

export default function TopBar({ crumbs, onMenu }) {
  return (
    <div className="sticky top-0 z-30 bg-[#050505]/85 backdrop-blur border-b border-border">
      <div className="h-14 flex items-center justify-between px-4 md:px-6 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button className="md:hidden text-muted hover:text-text p-1.5" onClick={onMenu} aria-label="Menu"><Menu size={20} /></button>
          <nav className="flex items-center gap-1 text-xs text-muted min-w-0 overflow-hidden whitespace-nowrap" aria-label="Fil d'Ariane">
            {crumbs.map((c, i) => (
              <React.Fragment key={i}>
                {i > 0 && <ChevronRight size={12} className="shrink-0 text-muted/50" />}
                <span className={i === crumbs.length - 1 ? 'text-amber font-medium' : ''}>{c}</span>
              </React.Fragment>
            ))}
          </nav>
        </div>
        <ClockChip />
      </div>
    </div>
  )
}
