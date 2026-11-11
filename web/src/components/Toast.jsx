import React, { createContext, useContext, useState, useCallback } from 'react'
import { CheckCircle2, X } from 'lucide-react'

const ToastCtx = createContext(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const toast = useCallback((msg) => {
    const id = Date.now() + Math.random()
    setToasts(t => [...t.slice(-2), { id, msg }])
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3600)
  }, [])
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div className="fixed bottom-5 right-5 z-[80] flex flex-col gap-2" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} role="status" className="flex items-center gap-2.5 bg-panel border border-border rounded-xl px-4 py-2.5 text-sm text-text shadow-lg max-w-xs">
            <CheckCircle2 size={16} className="text-ok shrink-0" />
            <span className="flex-1">{t.msg}</span>
            <button onClick={() => setToasts(s => s.filter(x => x.id !== t.id))} aria-label="Fermer" className="text-muted hover:text-text"><X size={14} /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}
