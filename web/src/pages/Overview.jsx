import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { CalendarClock, CheckSquare, ArrowRight, Radio, ChevronRight, FileAudio, Inbox, Sparkles } from 'lucide-react'
import CountUp from '../components/CountUp.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { useAuth } from '../lib/auth.jsx'
import { api } from '../lib/api.js'
import { fmtDate, fmtDuration } from '../lib/format.js'

const item = { hidden: { opacity: 0, y: 14 }, show: i => ({ opacity: 1, y: 0, transition: { delay: i * 0.06, duration: 0.4 } }) }
const isThisWeek = (d) => { const dt = new Date(d); if (isNaN(dt)) return false; const now = new Date(); const diff = (now - dt) / 86400000; return diff >= 0 && diff < 7 }

export default function Overview({ go }) {
  const { user } = useAuth()
  const [sessions, setSessions] = useState(null) // null = loading
  const [jobs, setJobs] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    api.sessions({ limit: 50 }).then(d => { if (alive) setSessions(d?.items || []) }).catch(e => { if (alive) { setSessions([]); setError(e.message) } })
    api.ingestJobs().then(d => { if (alive) setJobs(Array.isArray(d) ? d : (d?.items || d?.jobs || [])) }).catch(() => { if (alive) setJobs([]) })
    return () => { alive = false }
  }, [])

  const study = user?.study || null
  const interest = Array.isArray(study?.modules_interest) ? study.modules_interest.map(String) : []
  const list = sessions || []
  const interestSessions = interest.length ? list.filter(s => interest.includes(String(s.module_id))) : []
  const pourVous = (interest.length ? interestSessions : list).slice(0, 4)
  const studyLine = study?.field && study?.year ? `Vous êtes en ${study.field} · ${study.year}` : (study?.field || study?.year || null)
  const weekCount = list.filter(s => isThisWeek(s.date)).length
  const readyCount = list.filter(s => s.status === 'ready').length
  const latest = [...list].slice(0, 3)
  const activeJob = (jobs || []).find(j => j.status === 'running' || j.status === 'queued')
  const firstName = (user?.full_name || '').trim().split(/\s+/)[0] || ''

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto">
      <div className="relative flex flex-wrap items-end justify-between gap-3 mb-5">
        <div className="watermark hidden md:block" aria-hidden="true">VIRTUAL TEACHER</div>
        <div>
          <h1 className="font-display font-extrabold text-3xl md:text-4xl text-text tracking-tight">Bonjour{firstName ? <>, <span className="text-amber">{firstName}</span></> : ''} 👋</h1>
          {studyLine && <p className="text-[12px] text-amber/90 mt-1.5 font-medium">{studyLine}</p>}
          <p className="text-sm text-muted mt-0.5">Voici ce que votre assistant a préparé pour vous.</p>
        </div>
        <button onClick={() => go('/pipeline')} className="flex items-center gap-2 text-xs text-amber border border-amber/30 rounded-full px-3 py-2 hover:bg-amber/10 transition-colors">
          <Radio size={13} className="pulse-dot" /> {activeJob ? `Ingestion en cours — ${activeJob.step || 'traitement'}` : 'Nouvelle ingestion BBB'}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        {[
          { label: 'Séances cette semaine', value: weekCount, icon: <CalendarClock size={16} />, suffix: '' },
          { label: 'Séances ingérées', value: list.length, icon: <FileAudio size={16} />, suffix: '' },
          { label: 'Séances prêtes', value: readyCount, icon: <CheckSquare size={16} />, suffix: '' },
        ].map((s, i) => (
          <motion.div custom={i} variants={item} initial="hidden" animate="show" key={s.label} className="card card-hover p-4">
            <div className="flex items-center justify-between text-muted mb-2"><span className="section-label !text-muted">{s.label}</span>{s.icon}</div>
            <div className="font-display font-extrabold text-3xl text-amber tabular-nums">{sessions === null ? <span className="text-muted text-lg">…</span> : <CountUp value={s.value} suffix={s.suffix} />}</div>
          </motion.div>
        ))}
      </div>

      {/* Pour vous — sessions filtrées sur vos modules d'intérêt */}
      <div className="card p-5 mb-4">
        <div className="flex items-center justify-between mb-2 gap-2">
          <div className="section-label flex items-center gap-1.5"><Sparkles size={12} className="text-amber" />Pour vous{interest.length > 0 && <span className="text-[9px] uppercase border border-amber/30 text-amber rounded px-1.5 py-0.5 ml-1">Vos modules</span>}</div>
          <button onClick={() => go('/sessions')} className="text-[11px] text-amber hover:underline flex items-center gap-1">Tout voir <ChevronRight size={12} /></button>
        </div>
        {sessions === null && <div className="text-sm text-muted py-4 text-center">Chargement…</div>}
        {sessions !== null && pourVous.length === 0 && (
          <div className="flex items-center gap-3 text-[12px] text-muted py-3">
            <Inbox size={16} className="shrink-0" />
            {interest.length > 0
              ? 'Aucune séance pour vos modules d’intérêt pour l’instant — vos prochaines séances ingérées apparaîtront ici.'
              : 'Aucune séance ingérée pour l’instant — elles apparaîtront ici dès la première ingestion.'}
          </div>
        )}
        {pourVous.length > 0 && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 mt-1">
            {pourVous.map(s => (
              <button key={s.id} onClick={() => go('/sessions')} className="text-left rounded-xl border border-border hover:border-amber/30 bg-base/60 p-3 transition-colors group">
                <span className="text-[10px] font-bold text-amber bg-amber/10 border border-amber/25 rounded-md px-1.5 py-0.5">{s.module_code || '—'}</span>
                <span className="block text-[12px] text-text font-medium leading-snug mt-1.5 line-clamp-2 group-hover:text-amber transition-colors">{s.title || 'Séance'}</span>
                <span className="block text-[10px] text-muted mt-1">{fmtDate(s.date)}{s.status && <> · {s.status}</>}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-5 gap-4">
        {/* assistant CTA */}
        <div className="card p-5 lg:col-span-2 flex flex-col">
          <div className="section-label mb-2">Ask the Teacher</div>
          <div className="text-lg font-display font-semibold text-text leading-snug">Une question sur le cours ?</div>
          <p className="text-[13px] text-muted mt-1.5 leading-6">L’assistant a assisté à vos séances. Chaque réponse cite la séance et le timestamp — jamais le web.</p>
          <button onClick={() => go('/ask')} className="mt-5 flex items-center justify-center gap-2 text-sm font-semibold text-[#000000] bg-amber rounded-xl py-2.5 hover:brightness-110 transition-colors">
            Poser ma question <ArrowRight size={15} />
          </button>
          <button onClick={() => go('/revision')} className="mt-2 flex items-center justify-center gap-2 text-sm text-amber border border-amber/30 rounded-xl py-2.5 hover:bg-amber/10 transition-colors">
            Réviser avec un quiz <ChevronRight size={15} />
          </button>
        </div>

        {/* latest summaries / pipeline */}
        <div className="card p-5 lg:col-span-3">
          <div className="flex items-center justify-between mb-2 gap-2">
            <div className="section-label">Derniers résumés</div>
            <button onClick={() => go('/sessions')} className="text-[11px] text-amber hover:underline flex items-center gap-1">Tout voir <ChevronRight size={12} /></button>
          </div>
          {sessions === null && <div className="text-sm text-muted py-8 text-center">Chargement…</div>}
          {sessions !== null && latest.length === 0 && (
            <div className="flex flex-col items-center text-center gap-2 py-8">
              <Inbox size={30} className="text-muted" />
              <div className="text-sm text-text font-medium">Aucune séance ingérée</div>
              <p className="text-[12px] text-muted max-w-xs leading-5">Les imports BBB arrivent — dès qu’une séance est traitée, son résumé apparaîtra ici.</p>
            </div>
          )}
          {error && <p className="text-[11px] text-bad mt-2">{error}</p>}
          <ul className="divide-y divide-border">
            {latest.map(s => (
              <li key={s.id}>
                <button onClick={() => go('/sessions')} className="w-full flex items-center gap-3 py-2.5 text-left group">
                  <span className="text-[10px] font-bold text-amber bg-amber/10 border border-amber/25 rounded-md px-1.5 py-0.5">{s.module_code || '—'}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13px] text-text truncate group-hover:text-amber transition-colors">{s.title || 'Séance'}</span>
                    <span className="block text-[10px] text-muted">{fmtDate(s.date)}{s.duration_s != null && <> · {fmtDuration(s.duration_s)}</>}{s.status && <> · {s.status}</>}</span>
                  </span>
                  {s.score != null && <span className="text-[10px] text-muted">score <span className="text-amber font-semibold">{s.score}</span></span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
