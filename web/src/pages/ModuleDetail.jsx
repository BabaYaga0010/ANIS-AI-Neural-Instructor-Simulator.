import React, { useEffect, useState } from 'react'
import { CalendarDays, FileText, MessagesSquare, GraduationCap } from 'lucide-react'
import PillGroup from '../components/PillGroup.jsx'
import Sessions from './Sessions.jsx'
import Documents from './Documents.jsx'
import AskTeacher from './AskTeacher.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { api } from '../lib/api.js'

export default function ModuleDetail({ moduleId, go, initialTab = 'sessions' }) {
  const [mod, setMod] = useState(null)
  const [notFound, setNotFound] = useState(false)
  const [tab, setTab] = useState(initialTab)

  useEffect(() => {
    api.modules().then(list => {
      const found = (list || []).find(m => String(m.id) === String(moduleId))
      if (found) setMod(found); else setNotFound(true)
    }).catch(() => setNotFound(true))
  }, [moduleId])

  if (notFound) return <div className="p-6 max-w-3xl mx-auto"><EmptyState title="Module introuvable" hint="Ce module n’existe pas (ou plus) dans le catalogue." action={<button onClick={() => go('/modules')} className="text-amber text-sm hover:underline">← Tous les modules</button>} /></div>
  if (!mod) return <div className="p-6 text-sm text-muted text-center">Chargement…</div>

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto">
      <div className="card p-5 flex flex-wrap items-center gap-4 mb-5">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center font-display font-bold text-xl border" style={{ color: mod.color || '#F2B880', background: `${mod.color || '#F2B880'}1F`, borderColor: `${mod.color || '#F2B880'}55` }}>
          {(mod.code || '?').slice(0, 2)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="section-label">{mod.code}</div>
          <h1 className="font-display font-bold text-2xl md:text-3xl text-text leading-tight">{mod.name}</h1>
          {mod.professor && (
            <div className="flex items-center gap-2 mt-1">
              <GraduationCap size={14} className="text-amber" />
              <span className="text-sm text-text">{mod.professor}</span>
            </div>
          )}
        </div>
      </div>

      <PillGroup
        ariaLabel="Sections du module"
        items={[
          { key: 'sessions', label: 'Sessions', icon: <CalendarDays size={14} /> },
          { key: 'documents', label: 'Documents', icon: <FileText size={14} /> },
          { key: 'ask', label: 'Ask the Teacher', icon: <MessagesSquare size={14} /> },
        ]}
        active={tab}
        onSelect={setTab}
        itemClass="px-4 py-2"
        pillClass="rounded-full"
      />
      <div className="mt-4">
        {tab === 'sessions' && <Sessions embedded moduleId={mod.id} />}
        {tab === 'documents' && <Documents embedded moduleId={mod.id} />}
        {tab === 'ask' && <AskTeacher embedded module={mod} />}
      </div>
    </div>
  )
}
