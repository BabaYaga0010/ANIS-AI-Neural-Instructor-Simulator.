import React from 'react'
import { MailCheck, Inbox } from 'lucide-react'
import AuthLayout from './AuthLayout.jsx'

export default function VerifyPending({ go }) {
  return (
    <AuthLayout>
      <div className="card p-6 md:p-8 text-center flex flex-col items-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-amber/10 border border-amber/30 flex items-center justify-center">
          <MailCheck size={30} className="text-amber" />
        </div>
        <h1 className="font-display font-bold text-2xl text-text">Vérifiez votre <span className="text-amber">inbox SupMTI</span></h1>
        <p className="text-sm text-muted leading-6 max-w-sm">Un email de vérification vient d’être envoyé à votre adresse <span className="text-text">@supmti.ac.ma</span>. Cliquez le lien qu’il contient pour activer votre compte.</p>
        <div className="w-full border border-dashed border-amber/30 bg-amber/5 rounded-xl px-4 py-3 text-[11px] text-amber/90 flex items-start gap-2 text-left">
          <Inbox size={14} className="mt-0.5 shrink-0" />
          <span><strong>Dev :</strong> l’email n’est pas réellement envoyé — le lien de vérification est écrit dans <code>backend/dev-inbox.log</code> (ou loggé dans la console du backend).</span>
        </div>
        <button onClick={() => go('/login')} className="text-sm font-semibold text-[#000000] bg-amber rounded-xl px-6 py-3 hover:brightness-110 transition-colors mt-1">J’ai vérifié — me connecter</button>
        <button onClick={() => go('/signup')} className="text-[11px] text-muted hover:text-text transition-colors">Mauvaise adresse ? Recommencer l’inscription</button>
      </div>
    </AuthLayout>
  )
}
