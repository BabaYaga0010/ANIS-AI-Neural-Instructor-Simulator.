import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { GraduationCap, Check, ArrowRight, ArrowLeft, Layers, Palette, Rocket, AlertCircle } from 'lucide-react'
import { api, ApiError } from '../../lib/api.js'
import { useAuth } from '../../lib/auth.jsx'
import { ACCENTS, applyAccent, cacheAccent } from '../../lib/accents.js'

const STEPS = ['Modules', 'Accent', 'Prêt']

export default function Onboarding({ go }) {
  const { user, patchUser } = useAuth()
  const [step, setStep] = useState(0)
  const [modules, setModules] = useState([])
  const [loadErr, setLoadErr] = useState(null)
  const [picked, setPicked] = useState([])
  const [accent, setAccent] = useState(user?.accent || ACCENTS[0].value)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    api.modules().then(setModules).catch(e => setLoadErr(e instanceof ApiError ? e.message : 'Modules injoignables.'))
  }, [])

  const toggle = (id) => setPicked(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id])
  const pickAccent = (a) => { setAccent(a.value); applyAccent(a); cacheAccent(a) }

  const finish = async () => {
    setBusy(true); setError(null)
    try {
      await api.patchMe({ accent, lang: user?.lang || 'fr' })
      const u = await api.onboard(picked)
      patchUser({ ...(u?.user || u || user), accent, onboarded: true })
      window.location.assign('/overview')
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
          <GraduationCap size={22} className="text-amber" />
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
            <motion.section key="m" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} className="card p-6 md:p-7">
              <div className="flex items-center gap-2 mb-1"><Layers size={16} className="text-amber" /><h1 className="font-display font-bold text-xl">Vos <span className="text-amber">modules</span></h1></div>
              <p className="text-[12px] text-muted mb-4">Sélectionnez les modules que vous suivez — l’assistant vous préparera séances, documents et révisions pour chacun.</p>
              {loadErr && <div className="flex items-center gap-2 text-[12px] text-bad border border-bad/30 bg-bad/5 rounded-xl px-3 py-2.5 mb-3"><AlertCircle size={14} />{loadErr}</div>}
              {!loadErr && modules.length === 0 && <div className="text-sm text-muted py-6 text-center">Chargement des modules…</div>}
              <div className="grid sm:grid-cols-2 gap-2 max-h-[46vh] overflow-y-auto pr-1">
                {modules.map(m => {
                  const on = picked.includes(m.id)
                  return (
                    <button key={m.id} onClick={() => toggle(m.id)} aria-pressed={on}
                      className={`text-left rounded-xl border px-3 py-2.5 transition-all flex items-start gap-2.5 ${on ? 'border-amber/50 bg-amber/10' : 'border-border hover:border-white/20'}`}>
                      <span className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${on ? 'bg-amber border-amber' : 'border-border'}`}>{on && <Check size={11} strokeWidth={3} className="text-[#000]" />}</span>
                      <span>
                        <span className="flex items-center gap-2"><span className="text-[10px] font-bold text-muted border border-border rounded px-1.5 py-0.5">{m.code}</span><span className="w-2 h-2 rounded-full" style={{ background: m.color || '#F2B880' }} /></span>
                        <span className="block text-[13px] text-text font-medium leading-snug mt-1">{m.name}</span>
                        {m.professor && <span className="block text-[10px] text-muted mt-0.5">{m.professor}</span>}
                      </span>
                    </button>
                  )
                })}
              </div>
              <div className="flex items-center justify-between mt-5">
                <span className="text-[11px] text-muted">{picked.length} module{picked.length > 1 ? 's' : ''} sélectionné{picked.length > 1 ? 's' : ''}</span>
                <button onClick={() => setStep(1)} disabled={picked.length === 0} className="flex items-center gap-2 text-sm font-semibold text-[#000000] bg-amber rounded-xl px-5 py-2.5 disabled:opacity-40 hover:brightness-110 transition-colors">Continuer <ArrowRight size={15} /></button>
              </div>
            </motion.section>
          )}
          {step === 1 && (
            <motion.section key="a" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} className="card p-6 md:p-7">
              <div className="flex items-center gap-2 mb-1"><Palette size={16} className="text-amber" /><h1 className="font-display font-bold text-xl">Votre <span className="text-amber">accent</span></h1></div>
              <p className="text-[12px] text-muted mb-4">La couleur signature de votre espace. Modifiable à tout moment dans Settings — enregistrée sur votre compte.</p>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 justify-items-center">
                {ACCENTS.map(a => (
                  <button key={a.value} onClick={() => pickAccent(a)} aria-label={`Accent ${a.name}`} aria-pressed={accent === a.value} title={a.name}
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
            <motion.section key="r" initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="card p-8 text-center">
              <Rocket size={44} className="mx-auto text-amber mb-3" />
              <h1 className="font-display font-bold text-2xl text-text">C’est <span className="text-amber">prêt</span> 🎓</h1>
              <p className="text-sm text-muted mt-2 max-w-md mx-auto leading-6">Votre espace est configuré pour {picked.length} module{picked.length > 1 ? 's' : ''}. Dès que votre première séance BBB sera ingérée, le résumé apparaîtra ici.</p>
              {error && <div className="mt-4 flex items-center gap-2 text-[12px] text-bad border border-bad/30 bg-bad/5 rounded-xl px-3 py-2.5 text-left"><AlertCircle size={14} />{error}</div>}
              <div className="flex items-center justify-center gap-3 mt-6">
                <button onClick={() => setStep(1)} className="flex items-center gap-2 text-sm text-muted hover:text-text border border-border rounded-xl px-4 py-2.5"><ArrowLeft size={15} /> Retour</button>
                <button onClick={finish} disabled={busy} className="flex items-center gap-2 text-sm font-semibold text-[#000000] bg-amber rounded-xl px-6 py-3 hover:brightness-110 transition-colors disabled:opacity-50">{busy ? 'Finalisation…' : <>Ouvrir mon espace <ArrowRight size={15} /></>}</button>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
