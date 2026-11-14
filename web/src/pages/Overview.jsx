import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { CalendarClock, CheckSquare, ArrowRight, Radio, ChevronRight, FileAudio, Inbox, Sparkles, BarChart3, List } from 'lucide-react'
import CountUp from '../components/CountUp.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { useAuth } from '../lib/auth.jsx'
import { api } from '../lib/api.js'
import { fmtDate, fmtDuration } from '../lib/format.js'
import { BarChart, ProgressRing, Sparkline } from '../components/widgets.jsx'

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
  const [view, setView] = useState('list') // 'list' (tableau) | 'charts'
  const activeJob = (jobs || []).find(j => j.status === 'running' || j.status === 'queued')
  const firstName = (user?.full_name || '').trim().split(/\s+/)[0] || ''

  // --- charts data (animated SVG bars, same visual language as BarChart) ---
  const byModule = (() => {
    const m = new Map()
    for (const s0 of list) { const k = s0.module_code || '—'; m.set(k, (m.get(k) || 0) + 1) }
    return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 6)
  })()
  const maxModule = Math.max(1, ...byModule.map(d => d.value))
  const weekBars = (() => {
    const days = ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim']
    const counts = [0,0,0,0,0,0,0]
    const now = new Date()
    for (const s0 of list) { const d = new Date(s0.date); if (isNaN(d)) continue; const diff = Math.floor((now - d) / 86400000); if (diff < 0 || diff >= 7) continue; counts[(d.getDay() + 6) % 7] += 1 }
    return days.map((label, i) => ({ label, value: counts[i] }))
  })()
  const weekSpark = weekBars.map(d => d.value)
  const weeklyTrend = (() => {
    const now = new Date()
    const buckets = Array.from({ length: 6 }, (_, w) => ({ label: `S-${5 - w}`, value: 0 }))
    for (const s0 of list) {
      const d = new Date(s0.date); if (isNaN(d)) continue
      const diffW = Math.floor((now - d) / (7 * 86400000))
      if (diffW >= 0 && diffW < 6) buckets[5 - diffW].value += 1
    }
    return buckets
  })()
  const statusMix = (() => {
    const ok = list.filter(s0 => s0.status === 'ready').length
    return { ready: ok, other: Math.max(0, list.length - ok), total: list.length }
  })()

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto">
      <div className="relative flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="font-display font-extrabold text-3xl md:text-4xl text-text tracking-tight">Bonjour{firstName ? <>, <span className="text-amber">{firstName}</span></> : ''} 👋</h1>
          {studyLine && <p className="text-[12px] text-amber/90 mt-1.5 font-medium">{studyLine}</p>}
          <p className="text-sm text-muted mt-0.5">Voici ce que votre assistant a préparé pour vous.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-border p-1 bg-base" role="group" aria-label="Mode d'affichage de l'aperçu">
            {[['list', <List key="l" size={12} />, 'Liste'], ['charts', <BarChart3 key="c" size={12} />, 'Graphes']].map(([k, icon, label]) => (
              <button key={k} onClick={() => setView(k)} aria-pressed={view === k} className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-[11px] font-semibold transition-colors ${view === k ? 'bg-amber text-[#000000]' : 'text-muted hover:text-text'}`}>{icon}{label}</button>
            ))}
          </div>
          <button onClick={() => go('/pipeline')} className="flex items-center gap-2 text-xs text-amber border border-amber/30 rounded-full px-3 py-2 hover:bg-amber/10 transition-colors">
            <Radio size={13} className="pulse-dot" /> {activeJob ? `Ingestion en cours — ${activeJob.step || 'traitement'}` : 'Nouvelle ingestion BBB'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        {[
          { key: 'week', label: 'Séances cette semaine', value: weekCount, icon: <CalendarClock size={16} /> },
          { key: 'ing',  label: 'Séances ingérées',     value: list.length, icon: <FileAudio size={16} /> },
          { key: 'ready',label: 'Séances prêtes',       value: readyCount,  icon: <CheckSquare size={16} /> },
        ].map((s, i) => (
          <motion.div custom={i} variants={item} initial="hidden" animate="show" key={s.key} className="card card-hover p-4">
            <div className="flex items-center justify-between text-muted mb-2"><span className="section-label !text-muted">{s.label}</span>{s.icon}</div>
            {view === 'list' ? (
              <div className="font-display font-extrabold text-3xl text-point tabular-nums">{sessions === null ? <span className="text-muted text-lg">…</span> : <CountUp value={s.value} />}</div>
            ) : (
              <div className="flex items-end justify-between gap-2 pt-1">
                <div className="font-display font-extrabold text-3xl text-point tabular-nums">{sessions === null ? <span className="text-muted text-lg">…</span> : <CountUp value={s.value} />}</div>
                {s.key === 'week' && <Sparkline points={weekSpark.length === 7 ? weekSpark : [0,0,0,0,0,0,0]} width={104} height={34} stroke="rgb(var(--accent-rgb))" className="w-[104px]" />}
                {s.key === 'ing' && <BarChart data={weeklyTrend} height={36} className="w-[128px]" />}
                {s.key === 'ready' && <ProgressRing size={40} stroke={5} progress={list.length ? readyCount / list.length : 0} compact />}
              </div>
            )}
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
        {sessions !== null && view === 'list' && pourVous.length === 0 && (
          <div className="flex items-center gap-3 text-[12px] text-muted py-3">
            <Inbox size={16} className="shrink-0" />
            {interest.length > 0
              ? 'Aucune séance pour vos modules d’intérêt pour l’instant — vos prochaines séances ingérées apparaîtront ici.'
              : 'Aucune séance ingérée pour l’instant — elles apparaîtront ici dès la première ingestion.'}
          </div>
        )}
        {view === 'charts' && byModule.length > 0 && (
          <div className="space-y-1.5 mt-1">
            {byModule.map((d, i) => (
              <div key={d.label} className="flex items-center gap-2">
                <span className="w-12 shrink-0 text-[9px] font-bold text-amber bg-amber/10 border border-amber/25 rounded-md px-1 py-0.5 text-center">{d.label}</span>
                <div className="flex-1 h-4 rounded-md bg-base border border-border overflow-hidden">
                  <div className="h-full rounded-r-md bar-h" style={{ width: `${(d.value / maxModule) * 100}%`, animationDelay: `${i * 110 + 100}ms`, background: 'linear-gradient(90deg, rgb(var(--accent-rgb) / .55), rgb(var(--accent-rgb) / .95))' }} />
                </div>
                <span className="w-5 text-right text-[10px] font-semibold text-text tabular-nums">{d.value}</span>
              </div>
            ))}
          </div>
        )}
        {view === 'list' && pourVous.length > 0 && (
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
          <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
            <div className="section-label">Derniers résumés {view === 'charts' && <span className="text-[9px] normal-case font-normal text-muted">— mode graphes (bouton en haut)</span>}</div>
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
          {view === 'charts' && (
            <div className="space-y-5">
              {/* Séances par module — animated horizontal bars */}
              <div>
                <div className="text-[10px] uppercase tracking-[.18em] text-muted mb-1.5">Séances par module</div>
                <div className="space-y-1.5">
                  {byModule.length === 0 && <p className="text-[11px] text-muted py-2">Pas encore de données.</p>}
                  {byModule.map((d, i) => (
                    <div key={d.label} className="flex items-center gap-2">
                      <span className="w-14 shrink-0 text-[9px] font-bold text-amber bg-amber/10 border border-amber/25 rounded-md px-1 py-0.5 text-center">{d.label}</span>
                      <div className="flex-1 h-5 rounded-md bg-base border border-border overflow-hidden">
                        <div className="h-full rounded-r-md bar-h" style={{ width: `${(d.value / maxModule) * 100}%`, animationDelay: `${i * 120 + 120}ms`, background: 'linear-gradient(90deg, rgb(var(--accent-rgb) / .55), rgb(var(--accent-rgb) / .95))' }} />
                      </div>
                      <span className="w-6 text-right text-[11px] font-semibold text-text tabular-nums">{d.value}</span>
                    </div>
                  ))}
                </div>
              </div>
              {/* Activité sur 7 jours — vertical bars (existing BarChart, animated on mount) */}
              <div>
                <div className="text-[10px] uppercase tracking-[.18em] text-muted mb-1.5">Activité — 7 derniers jours</div>
                <BarChart data={weekBars} height={84} />
              </div>
              {/* Statuts — donut ring */}
              {statusMix.total > 0 && (
                <div>
                  <div className="text-[10px] uppercase tracking-[.18em] text-muted mb-1.5">Prêtes vs en cours</div>
                  <div className="flex items-center gap-4">
                    <svg width="72" height="72" viewBox="0 0 72 72" className="-rotate-90" role="img" aria-label={`${statusMix.ready} prêtes sur ${statusMix.total}`}>
                      <defs>
                        <linearGradient id="ready-grad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="var(--accent)"/><stop offset="100%" stopColor="#FBBF24"/></linearGradient>
                      </defs>
                      <circle cx="36" cy="36" r="28" stroke="rgb(var(--border))" strokeWidth="9" fill="none" strokeDasharray="2 4" opacity="0.8" />
                      <circle className="status-ring" cx="36" cy="36" r="28" stroke="url(#ready-grad)" strokeWidth="9" fill="none" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 8px rgb(var(--accent-rgb) / .4))' }} strokeDasharray={`${(statusMix.ready / statusMix.total) * 175.93} 175.93`} />
                    </svg>
                    <div className="text-[11px] text-muted leading-5">
                      <div><span className="text-amber font-bold">{statusMix.ready}</span> prête{statusMix.ready > 1 ? 's' : ''}</div>
                      <div><span className="text-text font-bold">{statusMix.other}</span> en cours / autres</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
          {view === 'list' && (
          <ul className="divide-y divide-border">
            {latest.map(s => (
              <li key={s.id}>
                <button onClick={() => go('/sessions')} className="w-full flex items-center gap-3 py-2.5 text-left group">
                  <span className="text-[10px] font-bold text-amber bg-amber/10 border border-amber/25 rounded-md px-1.5 py-0.5">{s.module_code || '—'}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13px] text-text truncate group-hover:text-amber transition-colors">{s.title || 'Séance'}</span>
                    <span className="block text-[10px] text-muted">{fmtDate(s.date)}{s.duration_s != null && <> · {fmtDuration(s.duration_s)}</>}{s.status && <> · {s.status}</>}</span>
                  </span>
                  {s.score != null && <span className="text-[10px] text-muted">score <span className="text-point font-semibold">{s.score}</span></span>}
                </button>
              </li>
            ))}
          </ul>
          )}
        </div>
      </div>
    </div>
  )
}
