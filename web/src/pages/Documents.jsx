import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Search, UploadCloud, FileText, FileQuestion, BookOpen, Download, Trash2, Loader2 } from 'lucide-react'
import EmptyState from '../components/EmptyState.jsx'
import { useToast } from '../components/Toast.jsx'
import { api } from '../lib/api.js'
import { fmtDate } from '../lib/format.js'

const TYPE_LABEL = { support: 'Support de cours', tp: 'TP', td: 'TD' }
const TYPE_ICON = { support: <BookOpen size={13} />, tp: <FileText size={13} />, td: <FileQuestion size={13} /> }
const fmtSize = (b) => b == null ? '' : b > 1048576 ? `${(b / 1048576).toFixed(1)} Mo` : `${Math.max(1, Math.round(b / 1024))} Ko`

export default function Documents({ embedded = false, moduleId, onGoSessions }) {
  const toast = useToast()
  const [docs, setDocs] = useState(null)
  const [error, setError] = useState(null)
  const [modules, setModules] = useState([])
  const [query, setQuery] = useState('')
  const [type, setType] = useState('Tous')
  const [selectedId, setSelectedId] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadModule, setUploadModule] = useState('')
  const [uploadSession, setUploadSession] = useState('')
  const [uploadType, setUploadType] = useState('support')
  const [seances, setSeances] = useState([])
  const [seanceMap, setSeanceMap] = useState({})
  const [docUrl, setDocUrl] = useState(null)
  const [docType, setDocType] = useState('')
  const [docLoading, setDocLoading] = useState(false)
  const fileRef = useRef()

  const load = useCallback(() => {
    api.documents({ module_id: moduleId, q: query || undefined, type: type === 'Tous' ? undefined : type })
      .then(d => { const items = Array.isArray(d) ? d : (d?.items || []); setDocs(items) })
      .catch(e => { setDocs([]); setError(e.message) })
  }, [moduleId, query, type])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load])
  const [seancesChecked, setSeancesChecked] = useState(false)
  useEffect(() => { api.modules().then(m => { setModules(m || []); setUploadModule(prev => prev || String(moduleId || m?.[0]?.id || '')) }).catch(() => {}) }, [moduleId])
  // séances of the upload module + a global séance map for list badges
  useEffect(() => {
    if (!uploadModule) { setSeances([]); setUploadSession(''); return }
    setSeancesChecked(false)
    api.sessions({ module_id: Number(uploadModule), status: 'ready', limit: 50 })
      .then(d => { const items = Array.isArray(d?.items) ? d.items : (Array.isArray(d) ? d : []); setSeances(items); setUploadSession(''); setSeancesChecked(true) })
      .catch(() => { setSeances([]); setUploadSession(''); setSeancesChecked(true) })
  }, [uploadModule])
  useEffect(() => {
    api.sessions({ limit: 50 })
      .then(d => { const items = Array.isArray(d?.items) ? d.items : (Array.isArray(d) ? d : []); const map = {}; for (const sc of items) map[sc.id] = sc.title; setSeanceMap(map) })
      .catch(() => {})
  }, [])

  const filtered = docs || []
  const selected = filtered.find(d => d.id === selectedId) || filtered[0]

  // Inline preview: fetch the file with auth, render PDFs/images/First page scrollable
  useEffect(() => {
    let revoked = null
    if (!selected?.id) { setDocUrl(null); setDocType(''); setDocLoading(false); return }
    const name = (selected.name || selected.filename || '').toLowerCase()
    const isPreviewable = /\.(pdf|png|jpe?g|webp)$/.test(name) || selected.mime_type?.startsWith('image/') || selected.mime_type === 'application/pdf'
    if (!isPreviewable) { setDocUrl(null); setDocType(''); setDocLoading(false); return }
    setDocLoading(true)
    setDocUrl(null)
    api.fetchDocumentBlob(selected.id).then(({ url, type }) => { revoked = url; setDocUrl(url); setDocType(type); setDocLoading(false) })
      .catch(() => { setDocLoading(false) })
    return () => { if (revoked) URL.revokeObjectURL(revoked) }
  }, [selected?.id])

  const upload = async (files) => {
    const arr = [...files]
    if (!arr.length) return
    if (!uploadModule) { toast('Choisissez un module pour le dépôt'); return }
    if (seances.length > 0 && !uploadSession) { toast('Choisissez la séance liée au document'); return }
    setUploading(true)
    let ok = 0
    for (const f of arr) {
      try { await api.uploadDocument({ module_id: uploadModule, session_id: uploadSession ? Number(uploadSession) : undefined, type: uploadType, file: f }); ok++ } catch (e) { toast(`« ${f.name} » : ${e.message}`) }
    }
    setUploading(false)
    if (ok) toast(`${ok} document${ok > 1 ? 's' : ''} déposé${ok > 1 ? 's' : ''}`)
    load()
  }

  const list = (
    <div className="card flex flex-col h-[560px] lg:h-[640px] overflow-hidden">
      <div className="p-3 border-b border-border">
        <div className="flex items-center gap-2 bg-base border border-border rounded-xl px-3 py-2 focus-within:border-amber/40">
          <Search size={14} className="text-muted" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Rechercher un document…" className="bg-transparent outline-none text-xs flex-1 text-text placeholder:text-muted" aria-label="Rechercher un document" />
        </div>
        <div className="flex gap-1.5 mt-2 flex-wrap" role="group" aria-label="Filtrer par type">
          {['Tous', 'support', 'tp', 'td'].map(g => (
            <button key={g} onClick={() => setType(g)} className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors ${type === g ? 'border-amber/50 text-amber bg-amber/10' : 'border-border text-muted hover:text-text'}`}>{g === 'Tous' ? 'Tous' : TYPE_LABEL[g]}</button>
          ))}
        </div>
      </div>
      <div className="px-3 pt-3 border-b border-border pb-3">
        <div className="flex gap-2 mb-2">
          <select value={uploadModule} onChange={e => setUploadModule(e.target.value)} aria-label="Module du dépôt" className="flex-1 min-w-0 bg-base border border-border rounded-xl px-2 py-2 text-[11px] text-text outline-none">
            {modules.length === 0 && <option value="">Module…</option>}
            {modules.map(m => <option key={m.id} value={m.id}>{m.code}</option>)}
          </select>
          <select value={uploadType} onChange={e => setUploadType(e.target.value)} aria-label="Type du document" className="bg-base border border-border rounded-xl px-2 py-2 text-[11px] text-text outline-none">
            <option value="support">Support</option><option value="tp">TP</option><option value="td">TD</option>
          </select>
        </div>
        {seances.length > 0 ? (
          <select value={uploadSession} onChange={e => setUploadSession(e.target.value)} aria-label="Séance liée" className="w-full mb-2 bg-base border border-amber/30 rounded-xl px-2 py-2 text-[11px] text-text outline-none">
            <option value="">Séance…</option>
            {seances.map(sc => <option key={sc.id} value={sc.id}>{sc.title}</option>)}
          </select>
        ) : seancesChecked ? (
          <div className="text-center border border-warn/30 bg-warn/5 rounded-xl px-4 py-5 mb-2">
            <div className="text-[12px] text-warn font-semibold mb-1">Aucune séance dans ce module</div>
            <div className="text-[11px] text-muted mb-3">Créez d’abord les séances — les documents se rattachent ensuite à chaque séance.</div>
            {onGoSessions
              ? <button onClick={onGoSessions} className="text-[12px] font-semibold text-[#000] bg-amber rounded-xl px-4 py-2 hover:brightness-110">Aller aux Séances →</button>
              : <span className="text-[11px] text-muted">Créez une séance depuis l’onglet Sessions du module.</span>}
          </div>
        ) : null}
        {seances.length > 0 && (
        <div
          className={`rounded-xl border border-dashed px-4 py-4 text-center transition-colors cursor-pointer ${dragging ? 'border-amber/60 bg-amber/10' : 'border-border hover:border-amber/40'}`}
          role="button" tabIndex={0} aria-label="Déposer un fichier ou cliquer pour parcourir"
          onClick={() => fileRef.current?.click()} onKeyDown={e => e.key === 'Enter' && fileRef.current?.click()}
          onDragOver={e => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)}
          onDrop={e => { e.preventDefault(); setDragging(false); upload(e.dataTransfer.files) }}
        >
          <UploadCloud size={22} className="mx-auto text-amber mb-1" />
          <div className="text-[11px] text-text">{uploading ? 'Envoi…' : <>Glissez un fichier ici <span className="text-muted">ou</span> <span className="text-amber underline">parcourir</span></>}</div>
          <div className="text-[9px] text-muted mt-0.5">PDF, slides, images — dépôt réel vers l’API</div>
          <input ref={fileRef} type="file" multiple className="hidden" onChange={e => upload(e.target.files)} accept=".pdf,.png,.jpg,.jpeg,.ppt,.pptx,.doc,.docx" />
        </div>
        )}
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {docs === null && <div className="text-xs text-muted text-center py-8">Chargement…</div>}
        {error && <div className="text-xs text-bad text-center py-4">{error}</div>}
        {docs !== null && filtered.length === 0 && !error && <EmptyState icon={<FileText size={22} />} title="Aucun document" hint="Déposez le premier support de cours — l’assistant l’indexera pour le RAG." />}
        {['support', 'tp', 'td'].map(g => {
          const items = filtered.filter(d => (d.type || 'support') === g)
          if (!items.length) return null
          return (
            <div key={g} className="mb-2">
              <div className="section-label px-2 py-1.5 flex items-center gap-1.5">{TYPE_ICON[g]}{TYPE_LABEL[g]}<span className="text-muted/60">· {items.length}</span></div>
              {items.map(d => (
                <button key={d.id} onClick={() => setSelectedId(d.id)} className={`w-full flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors ${selected?.id === d.id ? 'border-amber/40 bg-amber/[0.07]' : 'border-transparent hover:bg-text/5'}`}>
                  <FileText size={16} className="text-muted shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[12px] text-text truncate">{d.name || d.filename}</span>
                    <span className="block text-[9px] text-muted">{d.pages ? `${d.pages} pages · ` : ''}{fmtSize(d.size_bytes ?? d.size)}{d.created_at && <> · {fmtDate(d.created_at)}</>}</span>
                    {d.session_id && seanceMap[d.session_id] && <span className="block text-[9px] text-amber/80 truncate">↳ {seanceMap[d.session_id]}</span>}
                  </span>
                </button>
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )

  const preview = (
    <div className="card h-[560px] lg:h-[640px] flex flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-4 h-12 gap-2">
        <div className="flex items-center gap-2 text-xs text-text min-w-0"><FileText size={13} className="text-amber shrink-0" /><span className="truncate">{selected ? (selected.name || selected.filename) : 'Aucun document'}</span></div>
        {selected && <button onClick={() => api.downloadDocument(selected.id, selected.name || selected.filename).catch(e => toast(e.message))} className="flex items-center gap-1.5 text-[11px] text-amber hover:underline shrink-0"><Download size={12} />Télécharger</button>}
      </div>
      <div className="flex-1 overflow-hidden bg-[#0D0D0F]">
        {!selected ? (
          <div className="h-full flex items-center justify-center p-6"><EmptyState icon={<BookOpen size={24} />} title="Rien à prévisualiser" hint="Sélectionnez ou déposez un document." /></div>
        ) : docLoading ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-muted text-xs"><Loader2 size={22} className="animate-spin text-amber" />Chargement de l’aperçu…</div>
        ) : docUrl && (docType.includes('pdf') || /\.pdf$/i.test(selected.name || selected.filename || '')) ? (
          <iframe key={docUrl} src={`${docUrl}#page=1&view=FitH`} title={`Aperçu ${selected.name || selected.filename || 'document'}`} className="w-full h-full border-0 bg-[#1a1a1e]" />
        ) : docUrl ? (
          <div className="h-full overflow-auto flex items-start justify-center p-4"><img src={docUrl} alt={selected.name || selected.filename || 'document'} className="max-w-full h-auto rounded shadow-lg" /></div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-muted text-xs p-6 text-center">
            <BookOpen size={22} className="text-muted/60" />
            <div>Aperçu non disponible pour <span className="text-text">.{String(selected.name || selected.filename || '').split('.').pop()?.toLowerCase()}</span></div>
            <button onClick={() => api.downloadDocument(selected.id, selected.name || selected.filename).catch(e => toast(e.message))} className="mt-1 flex items-center gap-1.5 text-[11px] text-amber hover:underline"><Download size={13} />Télécharger le fichier</button>
          </div>
        )}
      </div>
    </div>
  )

  if (embedded) return <div className="grid lg:grid-cols-5 gap-4"><div className="lg:col-span-2">{list}</div><div className="lg:col-span-3">{preview}</div></div>
  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto">
      <h1 className="font-display font-bold text-3xl md:text-4xl text-text">Documents</h1>
      <p className="text-sm text-muted mt-1 mb-5">Supports de cours, TP et TD — déposez les vôtres, l’assistant les indexe.</p>
      <div className="grid lg:grid-cols-5 gap-4"><div className="lg:col-span-2">{list}</div><div className="lg:col-span-3">{preview}</div></div>
    </div>
  )
}
