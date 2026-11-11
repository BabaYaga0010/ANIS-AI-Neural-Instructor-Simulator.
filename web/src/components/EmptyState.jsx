import React from 'react'
import { Sparkles } from 'lucide-react'
export default function EmptyState({ icon, title, hint, action }) {
  return (
    <div className="card p-8 flex flex-col items-center text-center gap-3">
      <div className="w-14 h-14 rounded-2xl bg-amber/10 border border-amber/25 flex items-center justify-center text-amber">{icon || <Sparkles size={24} />}</div>
      <div className="font-display font-bold text-lg text-text">{title}</div>
      {hint && <p className="text-sm text-muted max-w-md leading-6">{hint}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}
