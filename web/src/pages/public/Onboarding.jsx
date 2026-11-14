import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Check, ArrowRight, ArrowLeft, Palette, Rocket, AlertCircle, BookOpen, Target } from 'lucide-react'
import { api, ApiError } from '../../lib/api.js'
import { useAuth } from '../../lib/auth.jsx'
import { ACCENTS, applyAccent, cacheAccent } from '../../lib/accents.js'
import VTMark from '../../components/VTMark.jsx'

const STEPS = ['Études', 'Accent', 'Prêt']
const YEARS = ['1A', '2A', '3A', '4A', '5A']
const FIELDS = ['Administration des réseaux', 'Développement Mobile', 'Génie Logiciel', 'Data/IA', 'Cybersécurité', 'Management IT', 'Autre']
const GOALS = ['Réussir CC1/CC2', 'PFA/PFE', 'Révisions', 'Vie pro', 'Autre']

export default function Onboarding({ go }) {
  const { user, patchUser } = useAuth()
  const [step, setStep] = useState(0)
  const [modules, setModules] = useState([])
  const [loadErr, setLoadErr] = useState(null)
  // Step 1 — study questionnaire
  const [year, setYear] = useState('')
  const [field, setField] = useState('')
  const [fieldOther, setFieldOther] = useState('')
  const [interestIds, setInterestIds] = useState([])
  const [goals, setGoals] = useState([])
  const [goalOther, setGoalOther] = useState('')
  // Step 2 — accent
  const [accent, setAccent] = useState(user?.accent || ACCENTS[0].value)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    api.modules().then(setModules).catch(e => setLoadErr(e instanceof ApiError ? e.message : 'Modules injoignables.'))
  }, [])

  const toggleId = (id) => setInterestIds(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id])
  const toggleGoal = (g) => setGoals(p => p.includes(g) ? p.filter(x => x !== g) : [...p, g])
  const pickAccent = (a) => { setAccent(a.value); applyAccent(a); cacheAccent(a) }

  const effectiveField = field === 'Autre' ? (fieldOther.trim() || 'Autre') : field
  const effectiveGoals = [...goals.filter(g => g !== 'Autre'), ...(goals.includes('Autre') && goalOther.trim() ? [goalOther.trim()] : [])]
  const step1Valid = year && effectiveField && interestIds.length > 0 && effectiveGoals.length > 0
  const pickedModules = modules.filter(m => interestIds.includes(m.id))

  const saveAccent = async (a) => {
    pickAccent(a)
    try { await api.patchMe({ accent: a.value }) } catch { /* non bloquant — ré-essayé à la fin */ }
  }

  const finish = async () => {
    setBusy(true); setError(null)
    const study = { year, field: effectiveField, modules: interestIds, goals: effectiveGoals }
    try {
      await api.patchMe({ accent, lang: user?.lang || 'fr' })
      const u = await api.onboard({ study, accent })
      patchUser({ ...(u?.user || u || user), accent, onboarded: true, study })
      window.location.assign('/app')
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Finalisation impossible.')
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-base text-text relative flex flex-col items-center justify-center px-4 py-10 overflow-hidden">
      <div className="vignette-overlay" aria-hidden="true" />
      <div className="grain-overlay" aria-hidden="true" />
      <div className="relative z-10 w-full max-w-2xl">
        <div className="flex items-center gap-2.5 justify-center mb-6">
          <VTMark size={26} />
          <span className="font-display font-bold">Virtual <span className="text-amber">Teacher</span></span>
        </div>
        {/* stepper */}
        <div className="flex items-center justify-center gap-2 mb-6" role="list" aria-label="Étapes">
          {STEPS.map((label, i) => (
            <React.Fragment key={label}>
              {i > 0 && <div className={`h-px w-8 sm:w-14 ${i <= step ? 'bg-amber/60' : 'bg-border'}`} />}
              <div className={`flex items-center gap-2 text-[11px] font-semibold rounded-full border px-3 py-1.5 ${i < step ? 'border-ok/40 text-ok' : i === step ? 'border-amber/50 text-amber bg-amber/10' : 'border-border text-muted'}`} role="listitem" aria-current={i === step ? 'step' : undefined}>
                {i < step ? <Check size={12} /> : <span className="tabular-nums">{i + 1}</span>}{label}
              </div>
            </React.Fragment>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {step === 0 && (
            <motion.section key="q" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} className="card p-6 md:p-7 max-h-[78vh] overflow-y-auto">
              <div className="flex items-center gap-2 mb-1"><BookOpen size={16} className="text-amber" /><h1 className="font-display font-bold text-xl">Vos <span className="text-amber">études</span></h1></div>
              <p className="text-[12px] text-muted mb-4">Quelques questions pour personnaliser votre espace — séances, documents et révisions adaptés à votre parcours.</p>
              {loadErr && <div className="flex items-center gap-2 text-[12px] text-bad border border-bad/30 bg-bad/5 rounded-xl px-3 py-2.5 mb-3"><AlertCircle size={14} />{loadErr}</div>}

              {/* Année */}
              <div className="section-label mb-1.5 mt-2">Année</div>
              <div className="flex gap-2 flex-wrap" role="group" aria-label="Année">
                {YEARS.map(y => (
                  <button key={y} onClick={() => setYear(y)} aria-pressed={year === y}
                    className={`w-12 h-10 rounded-xl border text-sm font-bold transition-all ${year === y ? 'border-amber/60 bg-amber/15 text-amber' : 'border-border text-muted hover:border-white/20 hover:text-text'}`}>{y}</button>
                ))}
              </div>

              {/* Filière */}
              <div className="section-label mb-1.5 mt-4">Filière</div>
              <div className="flex gap-2 flex-wrap" role="group" aria-label="Filière">
                {FIELDS.map(f => (
                  <button key={f} onClick={() => setField(f)} aria-pressed={field === f}
                    className={`text-[12px] rounded-full border px-3 py-2 transition-all ${field === f ? 'border-amber/60 bg-amber/15 text-amber' : 'border-border text-muted hover:border-white/20 hover:text-text'}`}>{f}</button>
                ))}
              </div>
              {field === 'Autre' && (
                <input value={fieldOther} onChange={e => setFieldOther(e.target.value)} placeholder="Précisez votre filière…" aria-label="Autre filière"
                  className="mt-2 w-full bg-base border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-amber/40 placeholder:text-muted" />
              )}

              {/* Modules d'intérêt */}
              <div className="section-label mb-1.5 mt-4">Modules d’intérêt</div>
              {!loadErr && modules.length === 0 && <div className="text-sm text-muted py-3 text-center">Chargement des modules…</div>}
              <div className="flex gap-2 flex-wrap max-h-40 overflow-y-auto pr-1" role="group" aria-label="Modules d’intérêt">
                {modules.map(m => {
                  const on = interestIds.includes(m.id)
                  return (
                    <button key={m.id} onClick={() => toggleId(m.id)} aria-pressed={on} title={m.name}
                      className={`text-[11px] rounded-full border px-3 py-1.5 transition-all flex items-center gap-1.5 ${on ? 'border-amber/60 bg-amber/15 text-amber' : 'border-border text-muted hover:border-white/20 hover:text-text'}`}>
                      <span className="font-bold">{m.code}</span>
                      <span className="max-w-[10rem] truncate">{m.name}</span>
                      {on && <Check size={11} strokeWidth={3} />}
                    </button>
                  )
                })}
              </div>

              {/* Objectifs */}
              <div className="section-label mb-1.5 mt-4 flex items-center gap-1.5"><Target size={12} className="text-amber" />Objectifs</div>
              <div className="flex gap-2 flex-wrap" role="group" aria-label="Objectifs">
                {GOALS.map(g => {
                  const on = goals.includes(g)
                  return (
                    <button key={g} onClick={() => toggleGoal(g)} aria-pressed={on}
                      className={`text-[12px] rounded-xl border px-3 py-2 transition-all flex items-center gap-2 ${on ? 'border-amber/60 bg-amber/15 text-amber' : 'border-border text-muted hover:border-white/20 hover:text-text'}`}>
                      <span className={`w-4 h-4 rounded border flex items-center justify-center ${on ? 'bg-amber border-amber' : 'border-border'}`}>{on && <Check size={11} strokeWidth={3} className="text-[#000]" />}</span>{g}
                    </button>
                  )
                })}
              </div>
              {goals.includes('Autre') && (
                <input value={goalOther} onChange={e => setGoalOther(e.target.value)} placeholder="Votre objectif…" aria-label="Autre objectif"
                  className="mt-2 w-full bg-base border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-amber/40 placeholder:text-muted" />
              )}

              <div className="flex items-center justify-between mt-5">
                <span className="text-[11px] text-muted">{interestIds.length} module{interestIds.length > 1 ? 's' : ''} · {effectiveGoals.length} objectif{effectiveGoals.length > 1 ? 's' : ''}</span>
                <button onClick={() => setStep(1)} disabled={!step1Valid} className="flex items-center gap-2 text-sm font-semibold text-[#000000] bg-amber rounded-xl px-5 py-2.5 disabled:opacity-40 hover:brightness-110 transition-colors">Continuer <ArrowRight size={15} /></button>
              </div>
            </motion.section>
          )}
          {step === 1 && (
            <motion.section key="a" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} className="card p-6 md:p-7">
              <div className="flex items-center gap-2 mb-1"><Palette size={16} className="text-amber" /><h1 className="font-display font-bold text-xl">Votre <span className="text-amber">accent</span></h1></div>
              <p className="text-[12px] text-muted mb-4">La couleur signature de votre espace. Modifiable à tout moment dans Settings — enregistrée sur votre compte.</p>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 justify-items-center">
                {ACCENTS.map(a => (
                  <button key={a.value} onClick={() => saveAccent(a)} aria-label={`Accent ${a.name}`} aria-pressed={accent === a.value} title={a.name}
                    className={`w-11 h-11 rounded-full border transition-all flex items-center justify-center ${accent === a.value ? 'border-white/60 scale-110' : 'border-black/40 hover:scale-105'}`}
                    style={{ background: a.value, boxShadow: accent === a.value ? `0 0 18px -2px ${a.value}88` : undefined }}>
                    {accent === a.value && <Check size={16} strokeWidth={3} className="text-[#050505]" />}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between mt-6">
                <button onClick={() => setStep(0)} className="flex items-center gap-2 text-sm text-muted hover:text-text border border-border rounded-xl px-4 py-2.5"><ArrowLeft size={15} /> Retour</button>
                <button onClick={() => setStep(2)} className="flex items-center gap-2 text-sm font-semibold text-[#000000] bg-amber rounded-xl px-5 py-2.5 hover:brightness-110 transition-colors">Continuer <ArrowRight size={15} /></button>
              </div>
            </motion.section>
          )}
          {step === 2 && (
            <motion.section key="r" initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="card p-6 md:p-8">
              <div className="text-center">
                <Rocket size={40} className="mx-auto text-amber mb-3" />
                <h1 className="font-display font-bold text-2xl text-text">Votre <span className="text-amber">profil</span></h1>
                <p className="text-[12px] text-muted mt-1">Vérifiez — tout est modifiable ensuite dans Settings.</p>
              </div>
              <dl className="mt-5 space-y-3 text-sm">
                <div className="flex items-start justify-between gap-4 border-b border-border pb-3">
                  <dt className="text-muted">Nom</dt><dd className="text-text font-medium text-right">{user?.full_name || '—'}</dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-border pb-3">
                  <dt className="text-muted">Année</dt><dd className="text-text font-medium">{year}</dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-border pb-3">
                  <dt className="text-muted">Filière</dt><dd className="text-text font-medium text-right">{effectiveField}</dd>
                </div>
                <div className="border-b border-border pb-3">
                  <dt className="text-muted mb-1.5">Modules d’intérêt</dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {pickedModules.map(m => <span key={m.id} className="text-[11px] text-amber bg-amber/10 border border-amber/25 rounded-full px-2.5 py-1">{m.code} — {m.name}</span>)}
                  </dd>
                </div>
                <div className="border-b border-border pb-3">
                  <dt className="text-muted mb-1.5">Objectifs</dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {effectiveGoals.map(g => <span key={g} className="text-[11px] text-info border border-info/30 bg-info/5 rounded-full px-2.5 py-1">{g}</span>)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted">Accent</dt>
                  <dd className="flex items-center gap-2"><span className="w-5 h-5 rounded-full border border-black/40" style={{ background: accent }} /><span className="text-[12px] text-text">{ACCENTS.find(a => a.value === accent)?.name || accent}</span></dd>
                </div>
              </dl>
              {error && <div className="mt-4 flex items-center gap-2 text-[12px] text-bad border border-bad/30 bg-bad/5 rounded-xl px-3 py-2.5"><AlertCircle size={14} />{error}</div>}
              <div className="flex items-center justify-between mt-6">
                <button onClick={() => setStep(1)} className="flex items-center gap-2 text-sm text-muted hover:text-text border border-border rounded-xl px-4 py-2.5"><ArrowLeft size={15} /> Retour</button>
                <button onClick={finish} disabled={busy} className="flex items-center gap-2 text-sm font-semibold text-[#000000] bg-amber rounded-xl px-6 py-3 hover:brightness-110 transition-colors disabled:opacity-50">{busy ? 'Finalisation…' : <>Entrer dans Virtual Teacher <ArrowRight size={15} /></>}</button>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
