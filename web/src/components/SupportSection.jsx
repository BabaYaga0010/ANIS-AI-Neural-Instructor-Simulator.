import React, { useCallback, useEffect, useRef, useState } from 'react'
import { BookOpen, Download, Trash2, UploadCloud, FileText } from 'lucide-react'
import EmptyState from './EmptyState.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import { useToast } from './Toast.jsx'
import { api, ApiError } from '../lib/api.js'
import { fmtDate } from '../lib/format.js'

const fmtSize = (b) => b == null ? '' : b > 1048576 ? `${(b / 1048576).toFixed(1)} Mo` : `${Math.max(1, Math.round(b / 1024))} Ko`

export default function SupportSection({ moduleId, supportNote }) {
  const toast = useToast()
  const [docs, setDocs] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [confirmDoc, setConfirmDoc] = useState(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef()

  const load = useCallback(() => {
    api.documents({ module_id: moduleId, type: 'support' })
      .then(d => setDocs(Array.isArray(d) ? d : (d?.items || [])))
      .catch(e => { setDocs([]); toast(e.message) })
  }, [moduleId]) // eslint-disable-line
  useEffect(() => { load() }, [load])

  const upload = async (files) => {
    const arr = [...files]
    if (!arr.length) return
    setUploading(true)
    let ok = 0
    for (const f of arr) {
      try { await api.uploadDocument({ module_id: moduleId, type: 'support', file: f }); ok++ } catch (e) { toast(`« ${f.name} » : ${e.message}`) }
    }
    setUploading(false)
    if (ok) toast(`${ok} support${ok > 1 ? 's' : ''} déposé${ok > 1 ? 's' : ''}`)
    load()
  }

  const doDelete = async () => {
    if (!confirmDoc) return
    setBusy(true)
    try {
      await api.deleteDocument(confirmDoc.id)
      toast('Support supprimé')
      setConfirmDoc(null)
      load()
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Suppression impossible')
      setConfirmDoc(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card p-4 md:p-5 mt-4" aria-label="Support de cours">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <BookOpen size={16} className="text-amber" />
          <h2 className="font-display font-semibold text-base text-text">Support de cours</h2>
          {docs && <span className="text-[10px] text-muted border border-border rounded-md px-1.5 py-0.5">{docs.length}</span>}
        </div>
        <button onClick={() => fileRef.current?.click()} disabled={uploading} className="flex items-center gap-1.5 text-[11px] font-semibold text-amber border border-amber/30 bg-amber/10 rounded-xl px-3 py-2 hover:bg-amber/15 transition-colors disabled:opacity-50">
          <UploadCloud size={13} /> {uploading ? 'Envoi…' : 'Déposer un fichier'}
        </button>
        <input ref={fileRef} type="file" multiple className="hidden" accept=".pdf,.png,.jpg,.jpeg,.ppt,.pptx,.doc,.docx" onChange={e => { upload(e.target.files); e.target.value = '' }} aria-label="Déposer un support de cours" />
      </div>
      {supportNote && <p className="text-[11px] text-muted mb-3 border border-border rounded-xl px-3 py-2 bg-base/50">{supportNote}</p>}

      {docs === null && <div className="text-xs text-muted py-6 text-center">Chargement des supports…</div>}
      {docs !== null && docs.length === 0 && <EmptyState icon={<BookOpen size={22} />} title="Aucun support de cours" hint="Déposez les slides ou le poly du module — l’assistant les indexera pour le RAG." />}
      <ul className="flex flex-col gap-1.5">
        {(docs || []).map(d => (
          <li key={d.id} className="flex items-center gap-2.5 rounded-xl border border-border px-3 py-2 hover:border-amber/30 transition-colors">
            <FileText size={16} className="text-muted shrink-0" />
            <span className="flex-1 min-w-0">
              <span className="block text-[12px] text-text truncate">{d.name || d.filename}</span>
              <span className="block text-[9px] text-muted">{fmtSize(d.size_bytes ?? d.size)}{d.created_at && <> · {fmtDate(d.created_at)}</>}</span>
            </span>
            <button onClick={() => api.downloadDocument(d.id, d.name || d.filename).catch(e => toast(e.message))} aria-label="Télécharger" title="Télécharger" className="p-1.5 rounded-lg text-muted hover:text-amber hover:bg-amber/10 transition-colors"><Download size={14} /></button>
            <button onClick={() => setConfirmDoc(d)} aria-label="Supprimer" title="Supprimer" className="p-1.5 rounded-lg text-muted hover:text-bad hover:bg-bad/10 transition-colors"><Trash2 size={14} /></button>
          </li>
        ))}
      </ul>
      {confirmDoc && <ConfirmDialog title="Supprimer le support" message={`Supprimer « ${confirmDoc.name || confirmDoc.filename} » ? Cette action est définitive.`} confirmLabel="Supprimer" onConfirm={doDelete} onCancel={() => setConfirmDoc(null)} busy={busy} />}
    </section>
  )
}
