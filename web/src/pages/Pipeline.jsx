import React, { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, Loader, Circle, Terminal, Radio, AlertCircle, Link2 } from 'lucide-react'
import { useToast } from '../components/Toast.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { api, ApiError } from '../lib/api.js'
import { playSound } from '../lib/sounds.js'

const statusOf = (j) => String(j?.status || '').toLowerCase()
const stateOf = (s) => s === 'done' ? 'done' : s === 'error' ? 'error' : (s === 'running' || s === 'queued') ? 'active' : 'pending'

export default function Pipeline() {
  const toast = useToast()
  const [url, setUrl] = useState('')
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState(null)
  const [dupUrl, setDupUrl] = useState(null)
  const [jobs, setJobs] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [job, setJob] = useState(null)
  const logRef = useRef()

  const loadJobs = useCallback(() => {
    api.ingestJobs().then(d => {
      const items = Array.isArray(d) ? d : (d?.items || d?.jobs || [])
      setJobs(items)
      if (items.length && !selectedId) setSelectedId(items[0].job_id || items[0].id)
    }).catch(() => setJobs([]))
  }, [selectedId])
  useEffect(() => { loadJobs() }, [loadJobs])

  // poll selected job while active
  const lastStatus = useRef(null)
  useEffect(() => { lastStatus.current = null }, [selectedId])
  useEffect(() => {
    if (!selectedId) { setJob(null); return }
    let alive = true, t
    const tick = () => {
      api.ingestJob(selectedId).then(j => {
        if (!alive) return
        setJob(j)
        const st = statusOf(j)
        // fire sound only on real transition RUNNING/QUEUED → terminal state
        if (lastStatus.current && (lastStatus.current === 'running' || lastStatus.current === 'queued') && st !== lastStatus.current) {
          if (st === 'done') playSound('ready')
          else if (st === 'error') playSound('error')
        }
        lastStatus.current = st
        if (st === 'running' || st === 'queued') t = setTimeout(tick, 2000)
      }).catch(() => {})
    }
    tick()
    return () => { alive = false; clearTimeout(t) }
  }, [selectedId])

  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }) }, [job?.log_tail?.length])

  const runIngest = async (v, force = false) => {
    setStarting(true); setError(null); setDupUrl(null)
    try {
      const res = await api.ingest(v, force)
      const id = res?.job_id || res?.id
      toast(res?.already_running ? 'Ingestion déjà en cours' : 'Ingestion lancée')
      setUrl('')
      loadJobs()
      if (id) setSelectedId(id)
    } catch (err) {
      const m = err instanceof ApiError ? err.message : 'Lancement impossible.'
      if (err instanceof ApiError && err.code === 'already_ingested') {
        setError('Cette séance est déjà ingérée — l’IA la connaît déjà.')
        setDupUrl(v)
      } else {
        setError(m)
      }
    } finally {
      setStarting(false)
    }
  }

  const start = async (e) => {
    e.preventDefault()
    const v = url.trim()
    if (!v) return
    runIngest(v, false)
  }

  const st = stateOf(statusOf(job))
  const progress = job?.progress != null ? Math.min(100, Number(job.progress) || 0) : (st === 'done' ? 100 : 0)
  const logLines = Array.isArray(job?.log_tail) ? job.log_tail : []

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-3xl md:text-4xl text-text">Pipeline <span className="text-amber">en direct</span></h1>
          <p className="text-sm text-muted mt-1">Ingestion d’un enregistrement BBB — transcription, écran, notes.</p>
        </div>
      </div>

      <form onSubmit={start} className="card p-4 mt-5 flex flex-col sm:flex-row gap-2">
        <div className="flex-1 flex items-center gap-2 bg-base border border-border rounded-xl px-3 focus-within:border-amber/40">
          <Link2 size={15} className="text-muted shrink-0" />
          <input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://…/presentation/<recording_id>/" className="w-full bg-transparent outline-none text-sm text-text placeholder:text-muted py-3" aria-label="URL de l’enregistrement BBB" />
        </div>
        <button type="submit" disabled={starting || !url.trim()} className="flex items-center justify-center gap-2 text-sm font-semibold text-[#000000] bg-amber rounded-xl px-5 py-3 hover:brightness-110 transition-colors disabled:opacity-50">{starting ? 'Lancement…' : <><Radio size={15} /> Lancer l’ingestion</>}</button>
      </form>
      {error && (
        <div className="mt-2 flex items-center gap-2 flex-wrap text-[12px] text-bad border border-bad/30 bg-bad/5 rounded-xl px-3 py-2.5">
          <AlertCircle size={14} />{error}
          {dupUrl && (
            <button type="button" onClick={() => runIngest(dupUrl, true)} className="ml-auto text-[11px] font-semibold text-amber border border-amber/30 rounded-lg px-2.5 py-1.5 hover:bg-amber/10">Re-ingérer quand même</button>
          )}
        </div>
      )}

      {jobs !== null && jobs.length > 1 && (
        <div className="flex gap-1.5 mt-3 flex-wrap" role="group" aria-label="Jobs d’ingestion">
          {jobs.map(j => {
            const id = j.job_id || j.id
            return <button key={id} onClick={() => setSelectedId(id)} className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors ${selectedId === id ? 'border-amber/50 text-amber bg-amber/10' : 'border-border text-muted hover:text-text'}`}>#{id} · {statusOf(j)}</button>
          })}
        </div>
      )}

      {jobs !== null && jobs.length === 0 && !job && (
        <div className="mt-5"><EmptyState icon={<Radio size={24} />} title="Aucune ingestion pour l’instant" hint="Collez l’URL d’un enregistrement BBB ci-dessus pour lancer la première." /></div>
      )}

      {job && (
        <div className="grid md:grid-cols-5 gap-4 mt-5">
          <div className="md:col-span-2 space-y-3">
            <div className={`card p-4 ${st === 'active' ? '!border-amber/35' : ''}`}>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  {st === 'done' ? <CheckCircle2 size={16} className="text-ok" /> : st === 'error' ? <AlertCircle size={16} className="text-bad" /> : st === 'active' ? <Loader size={16} className="text-amber animate-spin" /> : <Circle size={16} className="text-muted" />}
                  <span className="text-sm font-semibold text-text">{job.step || statusOf(job) || 'Job'}</span>
                </div>
                <span className="text-[11px] text-amber tabular-nums font-semibold">{Math.round(progress)}%</span>
              </div>
              <p className="text-[11px] text-muted mb-2 pl-6">Job #{selectedId}{job.status && <> · {statusOf(job)}</>}</p>
              <div className="h-1.5 rounded-full bg-text/5 overflow-hidden ml-6"><div className={`h-full rounded-full transition-all duration-700 ${st === 'done' ? 'bg-ok' : st === 'error' ? 'bg-bad' : 'bg-amber'}`} style={{ width: `${progress}%` }} /></div>
            </div>
            <div className="text-[10px] text-muted px-1">Le journal se rafraîchit toutes les 2 s tant que le job tourne.</div>
          </div>
          <div className="md:col-span-3 card flex flex-col overflow-hidden">
            <div className="flex items-center gap-2 px-4 h-11 border-b border-border text-xs text-muted"><Terminal size={13} className="text-amber" />Journal du traitement {st === 'active' && <span className="ml-auto text-[9px] text-ok flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-ok pulse-dot" />LIVE</span>}</div>
            <div ref={logRef} className="flex-1 overflow-y-auto bg-black p-4 font-mono text-[11px] leading-6 text-[#C9C9C9] h-[420px]">
              {logLines.length === 0 && <div className="text-muted">En attente de logs…</div>}
              {logLines.map((l, i) => <div key={i} className="whitespace-pre-wrap">{typeof l === 'string' ? l : JSON.stringify(l)}</div>)}
              {st === 'active' && <div className="text-muted">▍<span className="caret">_</span></div>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
