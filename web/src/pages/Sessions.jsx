import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, CircleCheck, Loader, Flag, ClipboardList, Lightbulb, MessagesSquare, MonitorPlay, CheckCircle2, Circle, CalendarX, FileText, Link2, Radio, AlertCircle, Download, FileDown, Unlink } from 'lucide-react'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { api, ApiError } from '../lib/api.js'
import { fmtDate, fmtDuration, fmtT } from '../lib/format.js'


// Download the current séance digest as <seance-title>.md
function downloadMd(title, md) {
  if (!md) return
  const safe = String(title || 'seance').trim()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9-_ ]+/g, '-').replace(/\s+/g, '_')
    .replace(/_{2,}/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || 'seance'
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = `${safe}.md`
  document.body.appendChild(a); a.click(); a.remove()
  URL.revokeObjectURL(url)
}

const statusKey = (s) => String(s || '').toLowerCase()
const STATUS = {
  ready: { label: 'Ready', cls: 'text-ok border-ok/30 bg-ok/10', icon: <CircleCheck size={11} /> },
  processing: { label: 'Processing', cls: 'text-warn border-warn/30 bg-warn/10', icon: <Loader size={11} className="animate-spin" /> },
  flagged: { label: 'Flagged', cls: 'text-bad border-bad/30 bg-bad/10', icon: <Flag size={11} /> },
  error: { label: 'Error', cls: 'text-bad border-bad/30 bg-bad/10', icon: <Flag size={11} /> },
}
const stOf = (s) => STATUS[statusKey(s)] || { label: s || '—', cls: 'text-muted border-border bg-white/5', icon: <Circle size={11} /> }

// minimal safe markdown: paragraphs + **bold**
function Md({ text }) {
  if (!text) return null
  const bold = (line, key) => line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    /^\*\*[^*]+\*\*$/.test(part) ? <strong key={i} className="text-text">{part.slice(2, -2)}</strong> : <React.Fragment key={i}>{part}</React.Fragment>)
  return <>{String(text).split(/\n{2,}/).map((p, i) => <p key={i} className="text-[13px] leading-6 text-text/90 mb-2">{p.split('\n').map((l, j) => <span key={j} className="block">{bold(l, j)}</span>)}</p>)}</>
}

export default function Sessions({ embedded = false, moduleId }) {
  const [items, setItems] = useState(null)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [selectedId, setSelectedId] = useState(null)
  const [detail, setDetail] = useState(null)
  const [timeline, setTimeline] = useState(null)
  const [snippet, setSnippet] = useState(null)
  const [seanceDocs, setSeanceDocs] = useState(null)
  const [bbbUrl, setBbbUrl] = useState('')
  const [bbbBusy, setBbbBusy] = useState(false)
  const [bbbError, setBbbError] = useState(null)
  const [ingestion, setIngestion] = useState(null) // {jobId, status, progress, log}
  const termRef = useRef()
  const [reloadKey, setReloadKey] = useState(0)
  const [confirmDetach, setConfirmDetach] = useState(false)
  const [detaching, setDetaching] = useState(false)
  const [newForm, setNewForm] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newDate, setNewDate] = useState('')
  const [creating, setCreating] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)

  const load = useCallback(() => {
    setItems(null); setError(null)
    api.sessions({ module_id: moduleId, status: filter === 'All' ? undefined : filter.toLowerCase(), q: query || undefined, limit: 50 })
      .then(d => { setItems(d?.items || []); setTotal(d?.total ?? (d?.items || []).length) })
      .catch(e => { setItems([]); setError(e.message) })
  }, [moduleId, filter, query])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load])

  // deep link: /sessions?session=ID (from Teacher source chips)
  useEffect(() => {
    try {
      const sid = Number(new URLSearchParams(window.location.search).get('session'))
      if (sid) setSelectedId(sid)
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => { if (items && items.length && !items.find(s => s.id === selectedId)) setSelectedId(items[0].id) }, [items, selectedId])

  useEffect(() => {
    if (!selectedId) { setDetail(null); setTimeline(null); setSeanceDocs(null); return }
    setDetailLoading(true); setSnippet(null); setDetail(null); setTimeline(null); setSeanceDocs(null)
    api.session(selectedId).then(setDetail).catch(() => setDetail({ error: true })).finally(() => setDetailLoading(false))
    api.sessionTimeline(selectedId).then(t => setTimeline(Array.isArray(t) ? t : [])).catch(() => setTimeline([]))
    api.documents({ session_id: selectedId }).then(d => setSeanceDocs(Array.isArray(d) ? d : (d?.items || []))).catch(() => setSeanceDocs([]))
  }, [selectedId, reloadKey])

  const createSeance = async () => {
    const title = newTitle.trim()
    if (!title || creating) return
    setCreating(true)
    try {
      await api.createSession({ module_id: moduleId, title, date: newDate || undefined })
      setNewTitle(''); setNewDate(''); setNewForm(false)
      load()
    } catch (e) {
      console.error(e)
    } finally {
      setCreating(false)
    }
  }

  useEffect(() => { termRef.current?.scrollTo({ top: termRef.current.scrollHeight }) }, [ingestion?.log])

  useEffect(() => {
    if (!ingestion?.jobId || ['done', 'error'].includes(ingestion.status)) return
    const t = setInterval(async () => {
      try {
        const j = await api.ingestJob(ingestion.jobId)
        const tail = Array.isArray(j?.log_tail) ? j.log_tail.join('\n') : ''
        setIngestion(prev => prev ? { ...prev, status: j.status, progress: j.progress, log: tail } : prev)
        if (j.status === 'done' || j.status === 'error') {
          clearInterval(t)
          if (j.status === 'done') {
            setTimeout(() => { setIngestion(null); setReloadKey(k => k + 1) }, 1200)
          }
        }
      } catch { /* keep polling */ }
    }, 3000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ingestion?.jobId, ingestion?.status])

  const detachRecording = async () => {
    if (!selectedId) return
    setDetaching(true)
    try {
      await api.detachSessionRecording(selectedId)
      setConfirmDetach(false)
      setIngestion(null)
      setBbbUrl('')
      setReloadKey(k => k + 1)
    } catch {
      // keep silent — button stays active so user can retry
    } finally {
      setDetaching(false)
    }
  }

  const reIngest = async () => {
    const rid = detail?.meta?.recording_id
    if (!rid || bbbBusy) return
    setBbbBusy(true); setBbbError(null)
    try {
      const res = await api.ingest(`https://visioconference.supmti.ac.ma/playback/presentation/2.3/${rid}`, true, selectedId)
      const id = res?.job_id || res?.id
      setIngestion({ jobId: id, status: res?.already_running ? 'running' : 'queued', progress: 0, log: 'Ré-ingestion demandée' })
    } catch (e) {
      setBbbError(e instanceof ApiError ? e.message : 'Ré-ingestion impossible.')
    } finally {
      setBbbBusy(false)
    }
  }

  const startIngest = async (force = false) => {
    const v = bbbUrl.trim()
    if (!v || bbbBusy) return
    setBbbBusy(true); setBbbError(null)
    try {
      const res = await api.ingest(v, force, selectedId)
      const id = res?.job_id || res?.id
      setBbbUrl('')
      setIngestion({ jobId: id, status: res?.already_running ? 'running' : 'queued', progress: 0, log: 'Job d’ingestion créé' })
    } catch (e) {
      setBbbError(e instanceof ApiError ? e.message : 'Extraction impossible.')
    } finally {
      setBbbBusy(false)
    }
  }

  const list = (
    <div className="card flex flex-col h-[560px] lg:h-[640px] overflow-hidden">
      {moduleId && (
        <div className="px-3 pt-3 border-b border-border">
          {newForm ? (
            <form onSubmit={e => { e.preventDefault(); createSeance() }} className="flex items-center gap-2 pb-3">
              <input autoFocus value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="Titre (ex. Séance 1 — Installation Linux)" className="flex-1 min-w-0 bg-base border border-amber/40 rounded-xl px-3 py-2 text-xs text-text outline-none" aria-label="Titre de la séance" />
              <input type="date" value={newDate} onChange={e => setNewDate(e.target.value)} className="bg-base border border-border rounded-xl px-2 py-2 text-xs text-muted outline-none" aria-label="Date" />
              <button type="submit" disabled={creating || !newTitle.trim()} className="text-[11px] font-semibold text-[#000] bg-amber rounded-xl px-3 py-2 disabled:opacity-40">{creating ? '…' : 'Créer'}</button>
              <button type="button" onClick={() => setNewForm(false)} className="text-[11px] text-muted hover:text-text px-2 py-2">✕</button>
            </form>
          ) : (
            <button onClick={() => setNewForm(true)} className="w-full mb-3 flex items-center justify-center gap-2 text-[12px] font-semibold text-amber border border-amber/30 rounded-xl py-2.5 hover:bg-amber/10 transition-colors">+ Nouvelle séance</button>
          )}
        </div>
      )}
      <div className="p-3 border-b border-border">
        <div className="flex items-center gap-2 bg-base border border-border rounded-xl px-3 py-2 focus-within:border-amber/40">
          <Search size={14} className="text-muted" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Rechercher une séance…" className="bg-transparent outline-none text-xs flex-1 text-text placeholder:text-muted" aria-label="Rechercher une séance" />
        </div>
        <div className="flex gap-1.5 mt-2" role="group" aria-label="Filtrer par statut">
          {['All', 'Ready', 'Processing'].map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors ${filter === f ? 'border-amber/50 text-amber bg-amber/10' : 'border-border text-muted hover:text-text'}`}>{f}</button>
          ))}
          <span className="ml-auto text-[10px] text-muted self-center tabular-nums">{total} séance{total > 1 ? 's' : ''}</span>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {items === null && <div className="text-xs text-muted text-center py-8">Chargement…</div>}
        {error && <div className="text-xs text-bad text-center py-4">{error}</div>}
        <AnimatePresence initial={false}>
          {(items || []).map((s, i) => {
            const st = stOf(s.status)
            return (
              <motion.button
                key={s.id} layout initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0, transition: { delay: i * 0.04 } }} exit={{ opacity: 0 }}
                onClick={() => setSelectedId(s.id)}
                className={`w-full text-left rounded-xl border px-3 py-2.5 transition-colors ${selectedId === s.id ? 'border-amber/40 bg-amber/[0.07]' : 'border-transparent hover:bg-white/[0.03]'}`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className={`inline-flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider border rounded-full px-1.5 py-0.5 ${st.cls}`}>{st.icon}{st.label}</span>
                  <span className="text-[9px] text-muted">{fmtDate(s.date)}</span>
                </div>
                <div className="text-[12px] font-medium text-text leading-snug">{s.title || 'Séance'}</div>
                <div className="text-[9px] text-muted mt-1">{s.module_code || ''} · {fmtDuration(s.duration_s)}{s.participants != null && <> · {s.participants} participants</>}</div>
              </motion.button>
            )
          })}
        </AnimatePresence>
        {items !== null && items.length === 0 && <div className="text-xs text-muted text-center py-8">Aucune séance ingérée — les imports BBB sont à venir.</div>}
      </div>
    </div>
  )

  const d = detail && !detail.error ? detail : null
  const meta = d?.meta || {}
  const sel = (items || []).find(s => s.id === selectedId)
  const detailPane = (
    <div className="card h-[560px] lg:h-[640px] overflow-y-auto p-5">
      {!selectedId && <EmptyState icon={<CalendarX size={24} />} title="Aucune séance sélectionnée" hint="Aucune séance ingérée pour l’instant — les imports BBB sont à venir." />}
      {selectedId && detailLoading && <div className="text-sm text-muted py-10 text-center">Chargement de la séance…</div>}
      {selectedId && detail?.error && <div className="text-sm text-bad py-10 text-center">Impossible de charger la séance.</div>}
      {d && (
        <>
          <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
            <span className="text-[10px] font-bold tracking-wider text-muted border border-border rounded-md px-2 py-0.5">{meta.module_code || sel?.module_code || '—'}</span>
            <span className={`inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider border rounded-full px-2 py-0.5 ${stOf(meta.status || sel?.status).cls}`}>{stOf(meta.status || sel?.status).icon}{stOf(meta.status || sel?.status).label}</span>
          </div>
          <h2 className="font-display font-bold text-xl text-text">{meta.title || sel?.title || 'Séance'}</h2>
          <div className="text-[11px] text-muted mt-0.5">{fmtDate(meta.date || sel?.date)}{(meta.duration_s ?? sel?.duration_s) != null && <> · {fmtDuration(meta.duration_s ?? sel?.duration_s)}</>}{meta.participants != null && <> · {meta.participants} participants</>}{meta.score != null && <> · qualité du résumé <span className="text-amber font-semibold">{meta.score}/100</span></>}</div>

          <section className="mt-4">
            <div className="section-label mb-1.5">Résumé IA</div>
            {d.summary_md ? <Md text={d.summary_md} /> : <p className="text-[12px] text-muted italic">Résumé en cours de génération…</p>}
          </section>

          {Array.isArray(d.key_points) && d.key_points.length > 0 && (
            <section className="mt-4">
              <div className="section-label mb-1.5 flex items-center gap-1.5"><Lightbulb size={11} className="text-amber" />Points clés</div>
              <ul className="space-y-1.5">{d.key_points.map((k, i) => <li key={i} className="text-[12px] text-text/90 flex gap-2"><span className="text-amber">•</span>{typeof k === 'string' ? k : JSON.stringify(k)}</li>)}</ul>
            </section>
          )}

          {Array.isArray(d.homework) && d.homework.length > 0 && (
            <section className="mt-4">
              <div className="section-label mb-1.5 flex items-center gap-1.5"><ClipboardList size={11} className="text-amber" />Devoirs</div>
              <ul className="space-y-1.5">
                {d.homework.map((h, i) => (
                  <li key={i} className="flex items-start gap-2 text-[12px]">
                    <Circle size={14} className="text-muted mt-0.5" />
                    <span className="text-text">{h.task || h.label}<span className="block text-[10px] text-muted">{h.due ? `Échéance : ${fmtDate(h.due)}` : ''}</span></span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="mt-4">
            <div className="section-label mb-1.5">Fil de la séance — écrans partagés</div>
            {timeline === null && <div className="text-[11px] text-muted">Chargement de la timeline…</div>}
            {timeline !== null && timeline.length === 0 && (!d.share_windows || d.share_windows.length === 0) && <div className="text-[11px] text-muted italic">Aucun écran partagé détecté pour cette séance.</div>}
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {(timeline || []).map((t, i) => (
                <button key={i} onClick={() => setSnippet(snippet?.i === i ? null : { i, ...t })}
                  className={`shrink-0 flex flex-col items-center gap-1 rounded-xl border px-3 py-2 transition-colors ${snippet?.i === i ? 'border-amber/50 bg-amber/10 text-amber' : 'border-border text-muted hover:text-text'}`}>
                  <MonitorPlay size={13} />
                  <span className="text-[9px] font-mono">{fmtT(t.t_s)}</span>
                </button>
              ))}
              {(timeline || []).length === 0 && Array.isArray(d.share_windows) && d.share_windows.map((w, i) => (
                <span key={`sw${i}`} className="shrink-0 flex flex-col items-center gap-1 rounded-xl border border-border px-3 py-2 text-muted">
                  <MonitorPlay size={13} />
                  <span className="text-[9px] font-mono">{fmtT(w.start_s)}–{fmtT(w.end_s)}</span>
                </span>
              ))}
            </div>
            {snippet && (
              <pre className="mt-2 text-[11px] font-mono leading-5 bg-black border border-border rounded-xl p-3 overflow-x-auto text-[#C9C9C9] whitespace-pre-wrap">{snippet.snippet_text || '(extrait indisponible)'}</pre>
            )}
          </section>

          <section className="mt-4">
            <div className="section-label mb-1.5 flex items-center gap-1.5"><Link2 size={11} className="text-amber" />Enregistrement BBB</div>
            {d.meta?.recording_id ? (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ok/30 bg-ok/5 px-3 py-2.5 text-[11px] text-ok">
                <CheckCircle2 size={13} />Lié à un enregistrement
                <a href={`https://visioconference.supmti.ac.ma/playback/presentation/2.3/${d.meta.recording_id}`} target="_blank" rel="noreferrer" className="underline text-amber truncate max-w-[280px]">{d.meta.recording_id}</a>
                <div className="ml-auto flex items-center gap-2">
                <button onClick={reIngest} disabled={bbbBusy} className="text-[10px] font-semibold text-muted border border-border rounded-lg px-2 py-1 hover:text-text disabled:opacity-40">Ré-ingérer</button>
                <button onClick={() => setConfirmDetach(true)} className="text-[10px] font-semibold text-bad border border-bad/30 rounded-lg px-2 py-1 hover:bg-bad/10 transition-colors" title="Détacher l’enregistrement et effacer la fiche"><Unlink size={11} className="inline -mt-0.5 mr-1" />Détacher</button>
              </div>
              </div>
            ) : ingestion ? (
              <div className="rounded-xl border border-amber/30 bg-amber/5 px-3 py-3 text-[11px]">
                <div className="flex items-center gap-2 text-amber"><Loader size={12} className="animate-spin" />{ingestion.status === 'error' ? 'Échec de l’extraction' : `Extraction en cours… ${Math.round(ingestion.progress ?? 0)}%`}</div>
                <div className="mt-2 h-1.5 rounded-full bg-base overflow-hidden"><div className="h-full bg-amber transition-all" style={{ width: `${Math.min(100, ingestion.progress ?? 5)}%` }} /></div>
                {ingestion.log && <div className="mt-2 text-[9px] font-mono text-muted truncate">{ingestion.log}</div>}
              </div>
            ) : (
              <form onSubmit={e => { e.preventDefault(); startIngest(false) }} className="flex flex-col sm:flex-row gap-2">
                <div className="flex-1 flex items-center gap-2 bg-base border border-amber/30 rounded-xl px-3 focus-within:border-amber/50">
                  <Link2 size={14} className="text-amber shrink-0" />
                  <input value={bbbUrl} onChange={e => setBbbUrl(e.target.value)} placeholder="Colle ici le lien BBB de la séance (…/presentation/…)" className="w-full bg-transparent outline-none text-xs text-text placeholder:text-muted py-2.5" aria-label="Lien BBB de la séance" />
                </div>
                <button type="submit" disabled={!bbbUrl.trim() || bbbBusy} className="flex items-center justify-center gap-2 text-[12px] font-semibold text-[#000000] bg-amber rounded-xl px-4 py-2.5 hover:brightness-110 transition-colors disabled:opacity-40"><Radio size={13} />{bbbBusy ? 'Envoi…' : 'Extraire les données'}</button>
              </form>
            )}
            {bbbError && <div className="mt-2 flex items-center gap-1.5 text-[10px] text-bad"><AlertCircle size={10} />{bbbError}</div>}
          </section>

          {d.summary_md && (
            <section className="mt-4">
              <div className="section-label mb-1.5 flex items-center gap-1.5 flex-wrap">
                <FileDown size={11} className="text-amber" />Fiche de la séance — Markdown
                {meta.recording_id ? (
                  <button onClick={() => downloadMd(meta.title || sel?.title, d.summary_md)}
                    className="ml-auto flex items-center gap-1.5 text-[11px] font-semibold text-[#000] bg-amber rounded-lg px-3 py-1.5 hover:brightness-110 transition-colors"
                    title="Télécharger le fichier .md">
                    <Download size={12} />Télécharger .md
                  </button>
                ) : (
                  <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] font-semibold text-muted border border-border rounded-lg px-3 py-1.5 select-none" title="Disponible une fois l’extraction terminée">
                    <Link2 size={11} />Indisponible
                  </span>
                )}
              </div>
              {meta.recording_id ? (
                <pre className="bg-base border border-border rounded-xl p-3 text-[11px] text-text/85 whitespace-pre-wrap font-mono overflow-x-auto max-h-[420px] overflow-y-auto">{d.summary_md}</pre>
              ) : (
                <p className="text-[11px] text-muted italic border border-dashed border-border rounded-xl p-3">Aucune fiche pour l’instant — la fiche sera générée automatiquement à la fin de l’extraction BBB.</p>
              )}
            </section>
          )}

          <section className="mt-4">
            <div className="section-label mb-1.5 flex items-center gap-1.5"><FileText size={11} className="text-amber" />Documents de la séance</div>
            {seanceDocs === null && <div className="text-[11px] text-muted">Chargement…</div>}
            {seanceDocs?.length === 0 && <div className="text-[11px] text-muted italic">Aucun document lié à cette séance pour l’instant — déposez-en depuis la page Documents.</div>}
            <div className="grid sm:grid-cols-2 gap-2">
              {(seanceDocs || []).map(doc => (
                <button key={doc.id} onClick={() => api.openDocument(doc.id).catch(() => {})} className="flex items-center gap-2.5 rounded-xl border border-border px-3 py-2.5 text-left hover:border-amber/40 transition-colors">
                  <FileText size={15} className="text-amber shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-[11px] text-text truncate">{doc.filename}</span>
                    <span className="block text-[9px] text-muted">{doc.type} · {doc.pages} page{doc.pages > 1 ? 's' : ''}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="mt-4">
            <button onClick={() => { window.history.pushState({}, '', `/teacher?module=${d.meta?.module_id ?? d.module_id}&seance=${d.meta?.id ?? d.id}`); window.dispatchEvent(new PopStateEvent('popstate')) }} className="w-full flex items-center justify-center gap-2 text-[13px] font-semibold text-[#000000] bg-amber rounded-xl py-3.5 hover:brightness-110 transition-colors">
              <MessagesSquare size={15} />Parler au Teacher de cette séance
              <span className="text-[11px] text-[#000000]/70 font-normal">(la séance + le module seront pré-chargés)</span>
            </button>
          </section>

          {Array.isArray(d.qa_log) && d.qa_log.length > 0 && (
            <section className="mt-4">
              <div className="section-label mb-1.5 flex items-center gap-1.5"><MessagesSquare size={11} className="text-amber" />Questions des étudiants (captées)</div>
              <div className="space-y-2">
                {d.qa_log.map((c, i) => (
                  <div key={i} className="rounded-xl border border-border bg-base p-2.5">
                    <div className="text-[10px] text-amber font-semibold">{c.student || 'Étudiant'}{c.t_s != null && <span className="text-muted font-normal"> · {fmtT(c.t_s)}</span>}</div>
                    <div className="text-[12px] text-text">{c.question}</div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
      {confirmDetach && (
        <ConfirmDialog
          title="Détacher l’enregistrement ?"
          message="Le lien BBB et toutes les données dérivées (chat, notes, transcription, écran, fiche Markdown) seront supprimés de cette séance. Vos documents PDF ne seront PAS touchés. Cette action est irréversible sauf re-ingestion."
          confirmLabel="Détacher" danger={true} busy={detaching}
          onConfirm={detachRecording} onCancel={() => setConfirmDetach(false)}
        />
      )}
    </div>
  )

  if (embedded) return <div className="grid lg:grid-cols-5 gap-4"><div className="lg:col-span-2">{list}</div><div className="lg:col-span-3">{detailPane}</div></div>
  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto">
      <h1 className="font-display font-bold text-3xl md:text-4xl text-text">Sessions</h1>
      <p className="text-sm text-muted mt-1 mb-5">Toutes les séances assistées par l’assistant, avec résumés, devoirs et fils d’écran.</p>
      <div className="grid lg:grid-cols-5 gap-4"><div className="lg:col-span-2">{list}</div><div className="lg:col-span-3">{detailPane}</div></div>
    </div>
  )
}
