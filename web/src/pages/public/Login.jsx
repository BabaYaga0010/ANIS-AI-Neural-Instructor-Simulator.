import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { AtSign, Lock, ArrowRight, AlertCircle } from 'lucide-react'
import AuthLayout from './AuthLayout.jsx'
import VTTransition from '../../components/VTTransition.jsx'
import { useAuth } from '../../lib/auth.jsx'
import { ApiError } from '../../lib/api.js'

const item = { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.5, ease: [0.25, 1, 0.5, 1] } }

export default function Login({ go }) {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [showTransition, setShowTransition] = useState(false)
  const [dest, setDest] = useState('/overview')

  const submit = async (e) => {
    e.preventDefault()
    setError(null); setBusy(true)
    try {
      const u = await login(username.trim(), password)
      setDest(u?.onboarded ? '/overview' : '/onboarding')
      setShowTransition(true) // cinematic hand-off: bubble + bars + wordmark → then navigate
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Connexion impossible.')
    } finally {
      setBusy(false)
    }
  }

  if (showTransition) return <VTTransition onDone={() => window.location.assign(dest)} duration={2100} />

  return (
    <AuthLayout>
      <motion.div variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }} initial="hidden" animate="show" transition={{ duration: 0.7 }}>
        <form onSubmit={submit} className="card p-6 md:p-7">
          <div className="mt-3 space-y-1" style={{ transitionDelay: '120ms' }}>
            <h1 className="font-display font-bold text-2xl text-text">Bon <span className="text-amber">retour</span>.</h1>
            <p className="text-[12px] text-muted mt-1.5">Connectez-vous avec le profil de cette installation.</p>
          </div>
          {error && <div className="mt-4 flex items-start gap-2 text-[12px] text-bad border border-bad/30 bg-bad/5 rounded-xl px-3 py-2.5" role="alert"><AlertCircle size={14} className="mt-0.5 shrink-0" /><span>{error}</span></div>}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.25, 1, 0.5, 1], delay: 0.2 }}>
            <label className="block mt-6 md:mt-5">
              <span className="section-label mb-1.5 block">Nom d’utilisateur</span>
              <div className="flex items-center gap-2 bg-base border border-border rounded-xl px-3 focus-within:border-amber/40">
                <AtSign size={15} className="text-muted" />
                <input value={username} onChange={e => setUsername(e.target.value)} placeholder="khadija.z" className="w-full bg-transparent outline-none text-sm text-text placeholder:text-muted py-3" autoComplete="username" autoCapitalize="none" aria-label="Nom d’utilisateur" />
              </div>
            </label>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.25, 1, 0.5, 1], delay: 0.28 }}>
            <label className="block mt-4">
              <span className="section-label mb-1.5 block">Mot de passe</span>
              <div className="flex items-center gap-2 bg-base border border-border rounded-xl px-3 focus-within:border-amber/40">
                <Lock size={15} className="text-muted" />
                <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••••" className="w-full bg-transparent outline-none text-sm text-text placeholder:text-muted py-3" autoComplete="current-password" aria-label="Mot de passe" />
              </div>
            </label>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.25, 1, 0.5, 1], delay: 0.36 }}>
            <button type="submit" disabled={busy} className="w-full flex items-center justify-center gap-2 text-sm font-semibold text-[#000000] bg-amber rounded-xl py-3.5 mt-6 hover:brightness-110 transition-colors disabled:opacity-50">
              {busy ? 'Connexion…' : <>Se connecter <ArrowRight size={15} /></>}
            </button>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.25, 1, 0.5, 1], delay: 0.44 }}>
            <p className="text-[11px] text-muted text-center mt-4">Pas encore de profil ? <button type="button" onClick={() => go('/inscription')} className="text-amber hover:underline">Créer votre profil</button></p>
          </motion.div>
        </form>
      </motion.div>
    </AuthLayout>
  )
}
