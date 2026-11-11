import React, { useState } from 'react'
import { GraduationCap, Mail, Lock, User, ArrowRight, AlertCircle } from 'lucide-react'
import AuthLayout from './AuthLayout.jsx'
import { api, ApiError } from '../../lib/api.js'

export default function Signup({ go }) {
  const [full_name, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const emailOk = /^[^\s@]+@supmti\.ac\.ma$/i.test(email.trim())
  const submit = async (e) => {
    e.preventDefault()
    setError(null)
    if (!full_name.trim()) return setError('Nom complet requis.')
    if (!emailOk) return setError('Adresse @supmti.ac.ma requise.')
    if (password.length < 10) return setError('Mot de passe : au moins 10 caractères.')
    setBusy(true)
    try {
      await api.signup({ email: email.trim().toLowerCase(), password, full_name: full_name.trim() })
      go('/verify-pending')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Inscription impossible.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout>
      <form onSubmit={submit} className="card p-6 md:p-7">
        <h1 className="font-display font-bold text-2xl text-text">Créer votre compte <span className="text-amber">SupMTI</span></h1>
        <p className="text-[12px] text-muted mt-1.5 leading-5">Réservé aux étudiants et enseignants SupMTI — adresse <span className="text-amber">@supmti.ac.ma</span> requise.</p>
        {error && <div className="mt-4 flex items-start gap-2 text-[12px] text-bad border border-bad/30 bg-bad/5 rounded-xl px-3 py-2.5" role="alert"><AlertCircle size={14} className="mt-0.5 shrink-0" />{error}</div>}
        <label className="block mt-5">
          <span className="section-label mb-1.5 block">Nom complet</span>
          <div className="flex items-center gap-2 bg-base border border-border rounded-xl px-3 focus-within:border-amber/40">
            <User size={15} className="text-muted" />
            <input value={full_name} onChange={e => setFullName(e.target.value)} placeholder="Khadija Ziani" className="w-full bg-transparent outline-none text-sm text-text placeholder:text-muted py-3" autoComplete="name" aria-label="Nom complet" />
          </div>
        </label>
        <label className="block mt-4">
          <span className="section-label mb-1.5 block">Email SupMTI</span>
          <div className="flex items-center gap-2 bg-base border border-border rounded-xl px-3 focus-within:border-amber/40">
            <Mail size={15} className="text-muted" />
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="prenom.nom@supmti.ac.ma" className="w-full bg-transparent outline-none text-sm text-text placeholder:text-muted py-3" autoComplete="email" aria-label="Email SupMTI" />
          </div>
          {email && !emailOk && <span className="text-[10px] text-bad mt-1 block">Doit être une adresse @supmti.ac.ma</span>}
        </label>
        <label className="block mt-4">
          <span className="section-label mb-1.5 block">Mot de passe <span className="text-muted normal-case">(10+ caractères)</span></span>
          <div className="flex items-center gap-2 bg-base border border-border rounded-xl px-3 focus-within:border-amber/40">
            <Lock size={15} className="text-muted" />
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••••" className="w-full bg-transparent outline-none text-sm text-text placeholder:text-muted py-3" autoComplete="new-password" aria-label="Mot de passe" />
          </div>
        </label>
        <button type="submit" disabled={busy} className="w-full flex items-center justify-center gap-2 text-sm font-semibold text-[#000000] bg-amber rounded-xl py-3.5 mt-6 hover:brightness-110 transition-colors disabled:opacity-50">
          {busy ? 'Création…' : <>Créer mon compte <ArrowRight size={15} /></>}
        </button>
        <p className="text-[11px] text-muted text-center mt-4">Déjà un compte ? <button type="button" onClick={() => go('/login')} className="text-amber hover:underline">Se connecter</button></p>
      </form>
    </AuthLayout>
  )
}
