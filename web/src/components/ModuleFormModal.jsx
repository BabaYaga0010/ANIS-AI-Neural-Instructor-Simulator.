import React, { useEffect, useRef, useState } from 'react'
import { X, Check } from 'lucide-react'
import { ACCENTS } from '../lib/accents.js'

const EMPTY = { code: '', name: '', professor: '', color: ACCENTS[0].value, semester: '', description: '', support_note: '' }

export default function ModuleFormModal({ initial, onClose, onSubmit, busy }) {
  const editing = Boolean(initial?.id)
  const [form, setForm] = useState(() => ({ ...EMPTY, ...(initial || {}) }))
  const [error, setError] = useState(null)
  const ref = useRef(null)
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose?.() }
    window.addEventListener('keydown', onKey)
    ref.current?.querySelector('input')?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, busy])
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }))

  const submit = (e) => {
    e.preventDefault()
    setError(null)
    const code = form.code.trim().toUpperCase()
    const name = form.name.trim()
    if (!code || !name) { setError('Code et nom sont requis.'); return }
    onSubmit({
      code, name,
      professor: form.professor.trim() || null,
      color: form.color || ACCENTS[0].value,
      semester: form.semester.trim() || null,
      description: form.description.trim() || null,
      support_note: form.support_note.trim() || null,
    })
  }

  const field = 'w-full bg-base border border-border rounded-xl px-3 py-2.5 text-sm text-text placeholder:text-muted outline-none focus:border-amber/40 transition-colors'
  const label = 'section-label mb-1.5 block'

  return (
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={editing ? 'Modifier le module' : 'Ajouter un module'}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => !busy && onClose?.()} aria-hidden="true" />
      <form ref={ref} onSubmit={submit} className="relative card w-full sm:max-w-lg max-h-[94vh] overflow-y-auto rounded-b-none sm:rounded-2xl p-5 md:p-6">
        <button type="button" onClick={onClose} disabled={busy} aria-label="Fermer" className="absolute top-4 right-4 text-muted hover:text-text disabled:opacity-50"><X size={18} /></button>
        <h2 className="font-display font-bold text-xl text-text">{editing ? <>Modifier <span className="text-amber">{initial.code}</span></> : <>Ajouter un <span className="text-amber">module</span></>}</h2>
        <p className="text-[11px] text-muted mt-1">{editing ? 'Les modifications sont appliquées immédiatement.' : 'Le module sera visible par votre assistant dès l’enregistrement.'}</p>
        {error && <p className="text-[12px] text-bad border border-bad/30 bg-bad/5 rounded-xl px-3 py-2 mt-3" role="alert">{error}</p>}

        <div className="grid grid-cols-3 gap-3 mt-4">
          <label className="col-span-1"><span className={label}>Code *</span><input value={form.code} onChange={set('code')} placeholder="RT301" className={`${field} uppercase`} maxLength={16} autoComplete="off" /></label>
          <label className="col-span-2"><span className={label}>Nom *</span><input value={form.name} onChange={set('name')} placeholder="Administration des réseaux" className={field} maxLength={120} /></label>
        </div>
        <label className="block mt-3"><span className={label}>Professeur</span><input value={form.professor} onChange={set('professor')} placeholder="Pr. …" className={field} maxLength={120} /></label>
        <div className="mt-3">
          <span className={label}>Couleur</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Couleur du module">
            {ACCENTS.map(a => {
              const active = form.color === a.value
              return (
                <button key={a.value} type="button" role="radio" aria-checked={active} title={a.name} aria-label={a.name}
                  onClick={() => setForm(f => ({ ...f, color: a.value }))}
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-transform hover:scale-110 ${active ? 'border-white/70 ring-2 ring-white/20' : 'border-white/10'}`}
                  style={{ background: `${a.value}26`, color: a.value }}>
                  {active && <Check size={14} strokeWidth={3} />}
                </button>
              )
            })}
          </div>
        </div>
        <label className="block mt-3"><span className={label}>Semestre</span><input value={form.semester} onChange={set('semester')} placeholder="S6" className={field} maxLength={16} /></label>
        <label className="block mt-3"><span className={label}>Description</span><textarea value={form.description} onChange={set('description')} placeholder="Objectifs et contenu du module…" rows={2} className={`${field} resize-none`} maxLength={500} /></label>
        <label className="block mt-3"><span className={label}>Support de cours (note)</span><textarea value={form.support_note} onChange={set('support_note')} placeholder="Ex : slides du Pr. + poly — fichiers déposables dans la fiche du module" rows={2} className={`${field} resize-none`} maxLength={500} /></label>

        <div className="flex items-center justify-end gap-2 mt-5">
          <button type="button" onClick={onClose} disabled={busy} className="text-[12px] px-4 py-2.5 rounded-xl border border-border text-muted hover:text-text transition-colors disabled:opacity-50">Annuler</button>
          <button type="submit" disabled={busy} className="text-[12px] font-semibold px-5 py-2.5 rounded-xl bg-amber text-black hover:brightness-110 transition-colors disabled:opacity-50">{busy ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Ajouter le module'}</button>
        </div>
      </form>
    </div>
  )
}
