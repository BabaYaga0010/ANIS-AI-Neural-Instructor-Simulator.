import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { GraduationCap, ArrowRight, Radio, FileText, Sparkles, MessagesSquare, ShieldCheck, MonitorPlay, CheckCircle2 } from 'lucide-react'
import { api } from '../../lib/api.js'

const FEATURES = [
  { icon: <MonitorPlay size={18} />, title: 'Séances BBB, résumées', desc: 'Chaque enregistrement BigBlueButton est transcrit, les écrans partagés détectés, et un résumé structuré généré automatiquement.' },
  { icon: <MessagesSquare size={18} />, title: 'Questions sourcées (RAG)', desc: 'Ask the Teacher répond depuis vos cours et documents — jamais depuis le web. Chaque affirmation porte sa source.' },
  { icon: <FileText size={18} />, title: 'Documents indexés', desc: 'Supports, TP et TD déposés une fois, indexés pour toutes vos questions et révisions.' },
  { icon: <ShieldCheck size={18} />, title: 'Pensé pour SupMTI', desc: 'Un profil par installation. Email @supmti.ac.ma recommandé, pas obligatoire. Les enregistrements restent privés.' },
]

export default function Landing({ go, user }) {
  const [hasProfile, setHasProfile] = useState(null) // null = loading → default CTA
  useEffect(() => {
    let alive = true
    api.status().then(d => { if (alive) setHasProfile(!!d?.has_profile) }).catch(() => { if (alive) setHasProfile(null) })
    return () => { alive = false }
  }, [])
  const ctaPath = user ? '/overview' : (hasProfile ? '/login' : '/inscription')
  const ctaLabel = user ? 'Ouvrir l’app' : (hasProfile ? 'Se connecter' : 'Commencer')
  return (
    <div className="min-h-screen bg-base text-text relative overflow-hidden">
      <div className="vignette-overlay" aria-hidden="true" />
      <div className="grain-overlay" aria-hidden="true" />

      {/* nav */}
      <header className="relative z-10 flex items-center justify-between px-5 md:px-10 h-16 border-b border-border/60">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#FFFFFF]/10 border border-[#FFFFFF]/30 flex items-center justify-center">
            <GraduationCap size={20} className="text-amber" strokeWidth={1.6} />
          </div>
          <div className="font-display font-bold text-[15px]">Virtual <span className="text-amber">Teacher</span></div>
        </div>
        <div className="flex items-center gap-2">
          {user ? (
            <button onClick={() => go('/overview')} className="text-xs font-semibold text-[#000000] bg-amber rounded-full px-4 py-2 hover:brightness-110 transition-colors">Ouvrir l’app <ArrowRight size={12} className="inline" /></button>
          ) : hasProfile ? (
            <button onClick={() => go('/login')} className="text-xs font-semibold text-[#000000] bg-amber rounded-full px-4 py-2 hover:brightness-110 transition-colors">Se connecter</button>
          ) : (
            <button onClick={() => go('/inscription')} className="text-xs font-semibold text-[#000000] bg-amber rounded-full px-4 py-2 hover:brightness-110 transition-colors">Commencer</button>
          )}
        </div>
      </header>

      {/* hero */}
      <section className="relative z-10 max-w-6xl mx-auto px-5 md:px-8 pt-14 md:pt-20 pb-16 grid lg:grid-cols-2 gap-10 items-center">
        <div>
          <div className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[.2em] text-amber border border-amber/30 bg-amber/5 rounded-full px-3 py-1.5 mb-5">
            <span className="w-1.5 h-1.5 rounded-full bg-ok pulse-dot" /> SupMTI · 3ème année — promotion 2026
          </div>
          <h1 className="font-display font-extrabold text-4xl sm:text-5xl xl:text-6xl leading-[1.05] tracking-tight">
            L’assistant d’étude<br />qui <span className="text-amber">a assisté</span><br />à vos cours.
          </h1>
          <p className="text-base text-muted mt-5 leading-7 max-w-lg">Virtual Teacher écoute vos séances BigBlueButton, résume, extrait vos devoirs et répond à vos questions — avec une source pour chaque affirmation. Pensé pour SupMTI — adresse @supmti.ac.ma recommandée, jamais imposée.</p>
          <div className="flex flex-wrap items-center gap-3 mt-7">
            <button onClick={() => go(ctaPath)} className="flex items-center gap-2 text-sm font-semibold text-[#000000] bg-amber rounded-2xl px-6 py-3.5 hover:brightness-110 transition-colors shadow-[0_10px_40px_-10px_rgb(var(--accent-rgb)/.45)]">
              {ctaLabel} <ArrowRight size={16} />
            </button>
            <a href="#comment" className="text-sm text-muted hover:text-text px-4 py-3 transition-colors">Comment ça marche →</a>
          </div>
          <div className="flex items-center gap-4 mt-6 text-[11px] text-muted">
            <span className="flex items-center gap-1.5"><CheckCircle2 size={12} className="text-ok" />Email @supmti.ac.ma recommandé</span>
            <span className="flex items-center gap-1.5"><CheckCircle2 size={12} className="text-ok" />Données privées</span>
            <span className="flex items-center gap-1.5"><CheckCircle2 size={12} className="text-ok" />Sources citées</span>
          </div>
        </div>

        {/* static app preview */}
        <motion.div initial={{ opacity: 0, y: 30, rotate: 1.5 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ duration: 0.7, delay: 0.15 }} className="relative" aria-hidden="true">
          <div className="card p-4 shadow-2xl border-amber/20" style={{ boxShadow: '0 30px 80px -30px rgb(var(--accent-rgb)/.25)' }}>
            <div className="flex items-center gap-2 border-b border-border pb-3 mb-3">
              <span className="w-2.5 h-2.5 rounded-full bg-bad/70" /><span className="w-2.5 h-2.5 rounded-full bg-warn/70" /><span className="w-2.5 h-2.5 rounded-full bg-ok/70" />
              <span className="text-[10px] text-muted ml-2 font-mono">virtual-teacher.app / sessions</span>
            </div>
            <div className="rounded-xl border border-border bg-base p-3 mb-2 flex items-center gap-2">
              <Radio size={13} className="text-amber pulse-dot" />
              <span className="text-[11px] text-text">Séance transcrite — <span className="text-amber">RT301 · Routage OSPF</span></span>
              <span className="ml-auto text-[9px] text-ok uppercase">Ready</span>
            </div>
            <div className="rounded-xl border border-border bg-base p-3 mb-2">
              <div className="section-label mb-1.5">Résumé IA</div>
              <div className="space-y-1.5"><div className="h-2 rounded bg-white/8 w-11/12" /><div className="h-2 rounded bg-white/8 w-10/12" /><div className="h-2 rounded bg-white/8 w-8/12" /></div>
              <div className="flex gap-1.5 mt-2"><span className="text-[9px] text-info border border-info/30 bg-info/5 rounded-full px-2 py-0.5">RT301 — 1h12</span><span className="text-[9px] text-info border border-info/30 bg-info/5 rounded-full px-2 py-0.5">ospf-ch4.pdf — p.12</span></div>
            </div>
            <div className="rounded-xl border border-amber/25 bg-amber/5 p-3">
              <div className="text-[10px] text-amber font-semibold mb-1">Ask the Teacher</div>
              <div className="text-[11px] text-text leading-5">« L’area 0 est obligatoire : toute zone non-backbone doit y être connectée. » <span className="text-muted">— Séance 3, 1h12</span></div>
            </div>
          </div>
          <div className="absolute -bottom-4 -left-4 card px-4 py-2.5 flex items-center gap-2 border-amber/30">
            <Sparkles size={14} className="text-amber" />
            <span className="text-[11px] text-text"><span className="text-amber font-semibold">12 points clés</span> extraits automatiquement</span>
          </div>
        </motion.div>
      </section>

      {/* how it works */}
      <section id="comment" className="relative z-10 border-t border-border/60 bg-panel/40">
        <div className="max-w-6xl mx-auto px-5 md:px-8 py-14">
          <div className="section-label mb-2">Comment ça marche</div>
          <h2 className="font-display font-bold text-2xl md:text-3xl text-text mb-8">De l’enregistrement <span className="text-amber">au résumé</span>, sans effort.</h2>
          <div className="grid md:grid-cols-3 gap-4">
            {[
              ['1', 'Ingestion BBB', 'Le pipeline télécharge les enregistrements publics de la séance (vidéo, écran 5 fps, métadonnées).'],
              ['2', 'Transcription & vision', 'Whisper transcrit, la détection de changement extrait les slides, le VLM les lit.'],
              ['3', 'Notes & révision', 'Notes fusionnées toutes les 5 minutes, quiz générés, questions RAG sourcées.'],
            ].map(([n, t, d]) => (
              <div key={n} className="card p-5">
                <div className="font-display font-extrabold text-3xl text-amber/30">{n}</div>
                <div className="font-display font-semibold text-text mt-1">{t}</div>
                <p className="text-[13px] text-muted mt-1.5 leading-6">{d}</p>
              </div>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-10">
            {FEATURES.map(f => (
              <div key={f.title} className="rounded-2xl border border-border p-4 hover:border-amber/30 transition-colors">
                <div className="text-amber mb-2">{f.icon}</div>
                <div className="text-sm font-semibold text-text">{f.title}</div>
                <p className="text-[11px] text-muted mt-1 leading-5">{f.desc}</p>
              </div>
            ))}
          </div>
          <div className="text-center mt-12">
            <button onClick={() => go(ctaPath)} className="inline-flex items-center gap-2 text-sm font-semibold text-[#000000] bg-amber rounded-2xl px-8 py-4 hover:brightness-110 transition-colors">
              {hasProfile && !user ? 'Se connecter' : 'Commencer'} <ArrowRight size={16} />
            </button>
            <p className="text-[11px] text-muted mt-3">Un profil par installation. Email @supmti.ac.ma recommandé — pas obligatoire.</p>
          </div>
        </div>
      </section>
      <footer className="relative z-10 border-t border-border/60 py-5 text-center text-[10px] text-muted">Virtual Teacher — SupMTI · Les enregistrements de classe restent confidentiels et ne quittent jamais l’école.</footer>
    </div>
  )
}
