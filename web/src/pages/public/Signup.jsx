import React, { useState } from 'react'
import { AtSign, Mail, Lock, User, ArrowRight, AlertCircle } from 'lucide-react'
import AuthLayout from './AuthLayout.jsx'
import { api, ApiError } from '../../lib/api.js'

export default function Signup({ go }) {
  const [full_name, setFullName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const emailTrim = email.trim().toLowerCase()
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)
  const supmti = /@supmti\.ac\.ma$/i.test(emailTrim)
  const usernameOk = /^[a-zA-Z0-9_.-]{3,32}$/.test(username.trim())
  const submit = async (e) => {
    e.preventDefault()
    setError(null)
    if (!full_name.trim()) return setError('Nom complet requis.')
    if (!usernameOk) return setError('Nom d’utilisateur : 3 à 32 caractères (lettres, chiffres, _ . -).')
    if (!emailOk) return setError('Email invalide.')
    if (password.length < 10) return setError('Mot de passe : au moins 10 caractères.')
    setBusy(true)
    try {
      await api.signup({ username: username.trim(), email: emailTrim, password, full_name: full_name.trim() })
      go('/login')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Création du profil impossible.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout>
      <form onSubmit={submit} className="card p-6 md:p-7">
        <h1 className="font-display font-bold text-2xl text-text">Créer votre <span className="text-amber">profil</span></h1>
        <p className="text-[12px] text-muted mt-1.5 leading-5">Un seul profil par installation. Une adresse <span className="text-amber">@supmti.ac.ma</span> est <span className="text-text font-medium">recommandée</span> — pas obligatoire.</p>
        {error && <div className="mt-4 flex items-start gap-2 text-[12px] text-bad border border-bad/30 bg-bad/5 rounded-xl px-3 py-2.5" role="alert"><AlertCircle size={14} className="mt-0.5 shrink-0" />{error}</div>}
        <label className="block mt-5">
          <span className="section-label mb-1.5 block">Nom complet</span>
          <div className="flex items-center gap-2 bg-base border border-border rounded-xl px-3 focus-within:border-amber/40">
            <User size={15} className="text-muted" />
            <input value={full_name} onChange={e => setFullName(e.target.value)} placeholder="Khadija Ziani" className="w-full bg-transparent outline-none text-sm text-text placeholder:text-muted py-3" autoComplete="name" aria-label="Nom complet" />
          </div>
        </label>
        <label className="block mt-4">
          <span className="section-label mb-1.5 block">Nom d’utilisateur</span>
          <div className="flex items-center gap-2 bg-base border border-border rounded-xl px-3 focus-within:border-amber/40">
            <AtSign size={15} className="text-muted" />
            <input value={username} onChange={e => setUsername(e.target.value)} placeholder="khadija.z" className="w-full bg-transparent outline-none text-sm text-text placeholder:text-muted py-3" autoComplete="username" autoCapitalize="none" aria-label="Nom d’utilisateur" />
          </div>
          {username && !usernameOk && <span className="text-[10px] text-bad mt-1 block">3–32 caractères : lettres, chiffres, _ . -</span>}
        </label>
        <label className="block mt-4">
          <span className="section-label mb-1.5 block">Email <span className="text-muted normal-case">(@supmti.ac.ma recommandé)</span></span>
          <div className="flex items-center gap-2 bg-base border border-border rounded-xl px-3 focus-within:border-amber/40">
            <Mail size={15} className="text-muted" />
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="prenom.nom@supmti.ac.ma" className="w-full bg-transparent outline-none text-sm text-text placeholder:text-muted py-3" autoComplete="email" aria-label="Email" />
          </div>
          {emailTrim && !emailOk && <span className="text-[10px] text-bad mt-1 block">Email invalide</span>}
          {emailOk && !supmti && <span className="text-[10px] text-warn mt-1 block">Adresse hors SupMTI — acceptée, mais @supmti.ac.ma est recommandé.</span>}
          {supmti && <span className="text-[10px] text-ok mt-1 block">Adresse SupMTI — parfait.</span>}
        </label>
        <label className="block mt-4">
          <span className="section-label mb-1.5 block">Mot de passe <span className="text-muted normal-case">(10+ caractères)</span></span>
          <div className="flex items-center gap-2 bg-base border border-border rounded-xl px-3 focus-within:border-amber/40">
            <Lock size={15} className="text-muted" />
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••••" className="w-full bg-transparent outline-none text-sm text-text placeholder:text-muted py-3" autoComplete="new-password" aria-label="Mot de passe" />
          </div>
        </label>
        <button type="submit" disabled={busy} className="w-full flex items-center justify-center gap-2 text-sm font-semibold text-[#000000] bg-amber rounded-xl py-3.5 mt-6 hover:brightness-110 transition-colors disabled:opacity-50">
          {busy ? 'Création…' : <>Créer mon profil <ArrowRight size={15} /></>}
        </button>
        <p className="text-[11px] text-muted text-center mt-4">Déjà un profil sur cette installation ? <button type="button" onClick={() => go('/login')} className="text-amber hover:underline">Se connecter</button></p>
      </form>
    </AuthLayout>
  )
}
