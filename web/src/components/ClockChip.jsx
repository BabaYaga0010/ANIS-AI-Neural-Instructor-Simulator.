import React, { useEffect, useState } from 'react'
export default function ClockChip() {
  const [now, setNow] = useState(new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t) }, [])
  return (
    <div className="hidden sm:flex items-center gap-2 text-xs text-muted border border-border rounded-full px-3 py-1.5 tabular-nums" aria-label="Heure actuelle">
      <span className="w-1.5 h-1.5 rounded-full bg-ok pulse-dot" aria-hidden="true" />
      {now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
    </div>
  )
}
