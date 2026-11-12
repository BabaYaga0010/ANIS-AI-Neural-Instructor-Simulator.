import React, { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronRight, Sparkles, Layers, Plus, Pencil, Trash2 } from 'lucide-react'
import EmptyState from '../components/EmptyState.jsx'
import ModuleFormModal from '../components/ModuleFormModal.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { useToast } from '../components/Toast.jsx'
import { api, ApiError } from '../lib/api.js'

export default function Modules({ go, onChanged }) {
  const toast = useToast()
  const [modules, setModules] = useState(null)
  const [error, setError] = useState(null)
  const [formState, setFormState] = useState(null) // null | {initial?}
  const [confirmDelete, setConfirmDelete] = useState(null) // module object
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    return api.modules().then(m => setModules(m || [])).catch(e => { setModules([]); setError(e.message) })
  }, [])
  useEffect(() => { load() }, [load])

  const submitForm = async (payload) => {
    setBusy(true)
    try {
      if (formState?.initial?.id) {
        await api.updateModule(formState.initial.id, payload)
        toast('Module mis à jour')
      } else {
        await api.createModule(payload)
        toast(`Module ${payload.code} ajouté`)
      }
      setFormState(null)
      await load()
      onChanged?.()
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Enregistrement impossible')
    } finally {
      setBusy(false)
    }
  }

  const doDelete = async () => {
    if (!confirmDelete) return
    setBusy(true)
    try {
      await api.deleteModule(confirmDelete.id)
      toast(`Module ${confirmDelete.code} supprimé`)
      setConfirmDelete(null)
      await load()
      onChanged?.()
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) toast('Ce module contient des séances — supprimez-les d’abord')
      else toast(e instanceof ApiError ? e.message : 'Suppression impossible')
      setConfirmDelete(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-3xl md:text-4xl text-text">Modules{modules ? <span className="text-amber"> · {modules.length}</span> : ''}</h1>
          <p className="text-sm text-muted mt-1">Chaque module suivi par votre assistant. Cliquez pour ouvrir la fiche.</p>
        </div>
        <button onClick={() => setFormState({})} className="flex items-center gap-2 text-[12px] font-semibold text-[#000000] bg-amber rounded-xl px-4 py-2.5 hover:brightness-110 transition-colors">
          <Plus size={15} strokeWidth={2.5} /> Ajouter un module
        </button>
      </div>
      {error && <p className="text-[12px] text-bad mt-3">{error}</p>}
      {modules === null && <div className="text-sm text-muted py-10 text-center">Chargement des modules…</div>}
      {modules !== null && modules.length === 0 && <div className="mt-6"><EmptyState icon={<Layers size={24} />} title="Aucun module pour l’instant" hint="Ajoutez votre premier module — l’assistant le suivra dès la prochaine séance." action={<button onClick={() => setFormState({})} className="text-amber text-sm hover:underline">+ Ajouter un module</button>} /></div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 mt-6">
        {(modules || []).map((m, i) => (
          <motion.div
            key={m.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05, duration: 0.4 }}
            role="button" tabIndex={0}
            onClick={() => go(`/modules/${m.id}`)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(`/modules/${m.id}`) } }}
            className="card card-hover p-4 text-left group cursor-pointer"
            aria-label={`Ouvrir le module ${m.code} — ${m.name}`}
          >
            <div className="flex items-center justify-between mb-3 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-lg flex items-center justify-center border shrink-0" style={{ color: m.color || '#F2B880', background: `${m.color || '#F2B880'}1F`, borderColor: `${m.color || '#F2B880'}55` }}>
                  <Layers size={16} strokeWidth={1.8} />
                </span>
                <span className="text-[10px] font-bold tracking-wider text-muted border border-border rounded-md px-2 py-0.5">{m.code}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button onClick={(e) => { e.stopPropagation(); setFormState({ initial: m }) }} aria-label={`Modifier ${m.code}`} title="Modifier" className="p-1.5 rounded-lg text-muted hover:text-amber hover:bg-amber/10 transition-colors"><Pencil size={14} /></button>
                <button onClick={(e) => { e.stopPropagation(); setConfirmDelete(m) }} aria-label={`Supprimer ${m.code}`} title="Supprimer" className="p-1.5 rounded-lg text-muted hover:text-bad hover:bg-bad/10 transition-colors"><Trash2 size={14} /></button>
              </div>
            </div>
            <div className="font-display font-semibold text-base text-text leading-snug min-h-[44px] group-hover:text-amber transition-colors">{m.name}</div>
            {m.professor && <div className="text-[11px] text-muted mt-1">{m.professor}</div>}
            {m.semester && <div className="text-[9px] uppercase tracking-[.18em] text-muted/70 mt-1">{m.semester}</div>}
            <div className="flex items-center justify-end mt-3">
              <ChevronRight size={16} className="text-muted group-hover:text-amber group-hover:translate-x-0.5 transition-all" />
            </div>
          </motion.div>
        ))}
      </div>
      <div className="mt-5 flex items-center gap-2 text-[11px] text-muted"><Sparkles size={12} className="text-amber" /> L’assistant assiste chaque séance automatiquement aux horaires planifiés.</div>

      {formState && <ModuleFormModal initial={formState.initial} busy={busy} onClose={() => !busy && setFormState(null)} onSubmit={submitForm} />}
      {confirmDelete && <ConfirmDialog title="Supprimer le module" message={`Supprimer « ${confirmDelete.code} — ${confirmDelete.name} » ? Cette action est définitive.`} confirmLabel="Supprimer" onConfirm={doDelete} onCancel={() => setConfirmDelete(null)} busy={busy} />}
    </div>
  )
}
