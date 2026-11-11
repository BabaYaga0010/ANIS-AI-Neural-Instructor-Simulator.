import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronRight, Sparkles, Layers } from 'lucide-react'
import EmptyState from '../components/EmptyState.jsx'
import { api } from '../lib/api.js'

export default function Modules({ go }) {
  const [modules, setModules] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => { api.modules().then(setModules).catch(e => { setModules([]); setError(e.message) }) }, [])

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto">
      <h1 className="font-display font-bold text-3xl md:text-4xl text-text">Modules{modules ? <span className="text-amber"> · {modules.length}</span> : ''}</h1>
      <p className="text-sm text-muted mt-1 mb-6">Chaque module suivi par votre assistant. Cliquez pour ouvrir la fiche.</p>
      {error && <p className="text-[12px] text-bad mb-3">{error}</p>}
      {modules === null && <div className="text-sm text-muted py-10 text-center">Chargement des modules…</div>}
      {modules !== null && modules.length === 0 && <EmptyState icon={<Layers size={24} />} title="Aucun module disponible" hint="Le catalogue des modules SupMTI apparaîtra ici dès qu’il sera publié." />}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {(modules || []).map((m, i) => (
          <motion.button
            key={m.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05, duration: 0.4 }}
            onClick={() => go(`/modules/${m.id}`)}
            className="card card-hover p-4 text-left group"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg flex items-center justify-center border" style={{ color: m.color || '#F2B880', background: `${m.color || '#F2B880'}1F`, borderColor: `${m.color || '#F2B880'}55` }}>
                  <Layers size={16} strokeWidth={1.8} />
                </span>
                <span className="text-[10px] font-bold tracking-wider text-muted border border-border rounded-md px-2 py-0.5">{m.code}</span>
              </div>
            </div>
            <div className="font-display font-semibold text-base text-text leading-snug min-h-[44px] group-hover:text-amber transition-colors">{m.name}</div>
            {m.professor && <div className="text-[11px] text-muted mt-1">{m.professor}</div>}
            <div className="flex items-center justify-end mt-3">
              <ChevronRight size={16} className="text-muted group-hover:text-amber group-hover:translate-x-0.5 transition-all" />
            </div>
          </motion.button>
        ))}
      </div>
      <div className="mt-5 flex items-center gap-2 text-[11px] text-muted"><Sparkles size={12} className="text-amber" /> L’assistant assiste chaque séance automatiquement aux horaires planifiés.</div>
    </div>
  )
}
