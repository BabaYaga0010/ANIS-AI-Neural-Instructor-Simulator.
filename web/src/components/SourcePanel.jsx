import React from 'react'
import { X, FileText, Video, ExternalLink } from 'lucide-react'
import { api } from '../lib/api.js'

const navigate = (path) => {
  window.history.pushState({}, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export default function SourcePanel({ source, onClose }) {
  if (!source) return null
  const isVideo = source.kind === 'seance' || source.kind === 'screen'
  const label = source.label || 'Source'
  const action = isVideo
    ? { text: 'Ouvrir la séance →', run: () => navigate(`/sessions?session=${source.session_id || source.ref_id}`) }
    : { text: 'Ouvrir le document →', run: () => api.openDocument(source.ref_id).catch(() => {}) }
  return (
    <div className="fixed inset-0 z-[60] flex justify-end" role="dialog" aria-modal="true" aria-label="Source">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-[min(420px,94vw)] h-full bg-panel border-l border-border flex flex-col" style={{ animation: 'slideIn .25s ease' }}>
        <div className="flex items-center justify-between px-5 h-14 border-b border-border">
          <div className="text-xs font-semibold text-amber uppercase tracking-wider">Source</div>
          <button onClick={onClose} aria-label="Fermer" className="text-muted hover:text-text p-1.5"><X size={18} /></button>
        </div>
        <div className="p-5 overflow-y-auto">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-11 h-11 rounded-xl bg-amber/10 border border-amber/30 flex items-center justify-center">
              {isVideo ? <Video size={20} className="text-amber" /> : <FileText size={20} className="text-amber" />}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-text">{label}</div>
              <div className="text-[11px] text-muted">{source.kind === 'screen' ? 'Écran partagé pendant la séance' : isVideo ? 'Extrait vidéo de la séance' : 'Document du cours'}</div>
            </div>
          </div>
          {source.detail && (
            <div className="rounded-xl border border-border bg-base p-4 text-xs leading-6 text-text/90 whitespace-pre-wrap">
              <div className="section-label mb-2">Extrait</div>
              {source.detail}
            </div>
          )}
          <button onClick={action.run} className="mt-4 w-full flex items-center justify-center gap-2 text-sm font-semibold text-[#050505] bg-amber rounded-xl py-2.5 hover:brightness-110 transition-colors"><ExternalLink size={14} />{action.text}</button>
          <button onClick={onClose} className="mt-2 w-full text-sm text-muted border border-border rounded-xl py-2 hover:text-text transition-colors">Fermer</button>
        </div>
      </div>
      <style>{`@keyframes slideIn { from { transform: translateX(40px); opacity: .4 } to { transform: none; opacity: 1 } }`}</style>
    </div>
  )
}
