import React, { useEffect, useRef } from 'react'
import { AlertTriangle, X } from 'lucide-react'

export default function ConfirmDialog({ title, message, confirmLabel = 'Confirmer', danger = true, onConfirm, onCancel, busy = false }) {
  const ref = useRef(null)
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onCancel?.() }
    window.addEventListener('keydown', onKey)
    ref.current?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel, busy])
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => !busy && onCancel?.()} aria-hidden="true" />
      <div ref={ref} tabIndex={-1} className="relative card w-full max-w-md p-5 outline-none">
        <button onClick={onCancel} disabled={busy} aria-label="Fermer" className="absolute top-3 right-3 text-muted hover:text-text disabled:opacity-50"><X size={16} /></button>
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl flex items-center justify-center border border-bad/30 bg-bad/10 text-bad shrink-0"><AlertTriangle size={18} /></span>
          <h2 className="font-display font-semibold text-lg text-text">{title}</h2>
        </div>
        <p className="text-[13px] text-muted mt-3 leading-relaxed">{message}</p>
        <div className="flex items-center justify-end gap-2 mt-5">
          <button onClick={onCancel} disabled={busy} className="text-[12px] px-4 py-2 rounded-xl border border-border text-muted hover:text-text transition-colors disabled:opacity-50">Annuler</button>
          <button onClick={onConfirm} disabled={busy} className={`text-[12px] font-semibold px-4 py-2 rounded-xl transition-colors disabled:opacity-50 ${danger ? 'bg-bad text-black hover:brightness-110' : 'bg-amber text-black hover:brightness-110'}`}>{busy ? '…' : confirmLabel}</button>
        </div>
      </div>
    </div>
  )
}
