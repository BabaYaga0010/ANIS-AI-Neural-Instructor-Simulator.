import React, { useEffect, useState } from 'react'
import { CalendarDays, FileText, MessagesSquare, GraduationCap, Pencil, Check, X } from 'lucide-react'
import PillGroup from '../components/PillGroup.jsx'
import Sessions from './Sessions.jsx'
import Documents from './Documents.jsx'
import EmptyState from '../components/EmptyState.jsx'
import SupportSection from '../components/SupportSection.jsx'
import { useToast } from '../components/Toast.jsx'
import { api, ApiError } from '../lib/api.js'

export default function ModuleDetail({ moduleId, go, initialTab = 'sessions', onChanged }) {
  const toast = useToast()
  const [mod, setMod] = useState(null)
  const [notFound, setNotFound] = useState(false)
  const [tab, setTab] = useState(initialTab)
  const [editingProf, setEditingProf] = useState(false)
  const [profDraft, setProfDraft] = useState('')
  const [savingProf, setSavingProf] = useState(false)

  useEffect(() => {
    api.modules().then(list => {
      const found = (list || []).find(m => String(m.id) === String(moduleId))
      if (found) setMod(found); else setNotFound(true)
    }).catch(() => setNotFound(true))
  }, [moduleId])

  const saveProfessor = async () => {
    const value = profDraft.trim()
    setSavingProf(true)
    try {
      const updated = await api.updateModule(mod.id, { professor: value })
      setMod(updated)
      setEditingProf(false)
      toast('Professeur mis à jour')
      onChanged?.()
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Mise à jour impossible')
    } finally {
      setSavingProf(false)
    }
  }

  if (notFound) return <div className="p-6 max-w-3xl mx-auto"><EmptyState title="Module introuvable" hint="Ce module n’existe pas (ou plus) dans le catalogue." action={<button onClick={() => go('/modules')} className="text-amber text-sm hover:underline">← Tous les modules</button>} /></div>
  if (!mod) return <div className="p-6 text-sm text-muted text-center">Chargement…</div>

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto">
      <div className="card p-5 flex flex-wrap items-center gap-4 mb-4">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center font-display font-bold text-xl border" style={{ color: mod.color || '#F2B880', background: `${mod.color || '#F2B880'}1F`, borderColor: `${mod.color || '#F2B880'}55` }}>
          {(mod.code || '?').slice(0, 2)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="section-label">{mod.code}{mod.semester ? ` · ${mod.semester}` : ''}</div>
          <h1 className="font-display font-bold text-2xl md:text-3xl text-text leading-tight">{mod.name}</h1>
          {editingProf ? (
            <form onSubmit={(e) => { e.preventDefault(); saveProfessor() }} className="flex items-center gap-2 mt-1.5 max-w-md">
              <GraduationCap size={14} className="text-amber shrink-0" />
              <input autoFocus value={profDraft} onChange={e => setProfDraft(e.target.value)} disabled={savingProf}
                aria-label="Nom du professeur" placeholder="Pr. …"
                className="flex-1 min-w-0 bg-base border border-amber/40 rounded-lg px-2.5 py-1.5 text-sm text-text outline-none" />
              <button type="submit" disabled={savingProf} aria-label="Valider" title="Valider" className="p-1.5 rounded-lg text-ok hover:bg-ok/10 disabled:opacity-50"><Check size={15} /></button>
              <button type="button" disabled={savingProf} aria-label="Annuler" title="Annuler" onClick={() => setEditingProf(false)} className="p-1.5 rounded-lg text-muted hover:text-text disabled:opacity-50"><X size={15} /></button>
            </form>
          ) : (
            <div className="flex items-center gap-2 mt-1 group/prof">
              <GraduationCap size={14} className="text-amber" />
              <span className="text-sm text-text">{mod.professor || <span className="text-muted italic">Professeur non renseigné</span>}</span>
              <button onClick={() => { setProfDraft(mod.professor || ''); setEditingProf(true) }} aria-label="Modifier le professeur" title="Modifier le professeur" className="p-1 rounded-md text-muted opacity-60 hover:opacity-100 hover:text-amber hover:bg-amber/10 transition-all"><Pencil size={12} /></button>
            </div>
          )}
        </div>
      </div>

      <SupportSection moduleId={mod.id} supportNote={mod.support_note} />

      <div className="mt-5">
        <PillGroup
          ariaLabel="Sections du module"
          items={[
            { key: 'sessions', label: 'Sessions', icon: <CalendarDays size={14} /> },
            { key: 'documents', label: 'Documents', icon: <FileText size={14} /> },
          ]}
          active={tab}
          onSelect={setTab}
          itemClass="px-4 py-2"
          pillClass="rounded-full"
        />
        <div className="mt-4">
          {tab === 'sessions' && <Sessions embedded moduleId={mod.id} />}
          {tab === 'documents' && <Documents embedded moduleId={mod.id} onGoSessions={() => setTab('sessions')} />}
          <div className="mt-4 flex justify-center">
            <button onClick={() => { window.history.pushState({}, '', `/teacher?module=${mod.id}`); window.dispatchEvent(new PopStateEvent('popstate')) }} className="flex items-center justify-center gap-2 text-[13px] font-semibold text-[#000000] bg-amber rounded-xl py-3 px-6 hover:brightness-110 transition-colors">
              <MessagesSquare size={15} />Parler au Teacher
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
