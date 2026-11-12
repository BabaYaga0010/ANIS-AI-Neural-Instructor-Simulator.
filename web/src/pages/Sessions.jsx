import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, CircleCheck, Loader, Flag, ClipboardList, Lightbulb, MessagesSquare, MonitorPlay, CheckCircle2, Circle, CalendarX, FileText } from 'lucide-react'
import AskTeacher from './AskTeacher.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { api } from '../lib/api.js'
import { fmtDate, fmtDuration, fmtT } from '../lib/format.js'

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
  }, [selectedId])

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
            <div className="section-label mb-1.5 flex items-center gap-1.5"><MessagesSquare size={11} className="text-amber" />Ask about this séance</div>
            <AskTeacher embedded module={{ id: d.meta?.module_id ?? d.module_id, name: d.meta?.module_code ?? d.module_code ?? '' }} sessionScope={d.meta?.id ?? d.id} />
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
