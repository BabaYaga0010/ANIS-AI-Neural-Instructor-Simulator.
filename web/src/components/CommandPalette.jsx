import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Search, CornerDownLeft } from 'lucide-react'
import { useToast } from './Toast.jsx'

export default function CommandPalette({ open, onClose, commands }) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const inputRef = useRef()
  const toast = useToast()
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return commands
    return commands.filter(c => c.label.toLowerCase().includes(q) || (c.hint || '').toLowerCase().includes(q))
  }, [query, commands])

  useEffect(() => { if (open) { setQuery(''); setIndex(0); setTimeout(() => inputRef.current?.focus(), 30) } }, [open])
  useEffect(() => { setIndex(0) }, [query])
  useEffect(() => {
    const onKey = (e) => { if (!open) return; if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  const run = (cmd) => { cmd.run(); onClose(); toast(cmd.toast || `Action : ${cmd.label}`) }
  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(i => Math.min(filtered.length - 1, i + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(i => Math.max(0, i - 1)) }
    else if (e.key === 'Enter' && filtered[index]) { e.preventDefault(); run(filtered[index]) }
  }
  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center pt-[18vh]" role="dialog" aria-modal="true" aria-label="Palette de commandes">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-[min(560px,92vw)] bg-panel border border-border rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center gap-2.5 px-4 h-13 py-3 border-b border-border">
          <Search size={16} className="text-muted" />
          <input ref={inputRef} value={query} onChange={e => setQuery(e.target.value)} onKeyDown={onKeyDown}
            placeholder="Rechercher une page, une action…" className="flex-1 bg-transparent outline-none text-sm text-text placeholder:text-muted" aria-label="Recherche de commande" />
          <kbd className="text-[9px] border border-border rounded px-1.5 py-0.5 text-muted">ESC</kbd>
        </div>
        <ul className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 && <li className="text-xs text-muted px-3 py-6 text-center">Aucun résultat pour « {query} »</li>}
          {filtered.map((cmd, i) => (
            <li key={cmd.id}>
              <button onMouseEnter={() => setIndex(i)} onClick={() => run(cmd)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm ${i === index ? 'bg-amber/10 text-amber' : 'text-text'}`}>
                <span className="text-muted">{cmd.icon}</span>
                <span className="flex-1">{cmd.label}</span>
                {cmd.hint && <span className="text-[10px] text-muted">{cmd.hint}</span>}
                {i === index && <CornerDownLeft size={12} className="text-amber" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
