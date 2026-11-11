import React, { useState } from 'react'
import { ChevronDown, LifeBuoy, Mail } from 'lucide-react'
import { useToast } from '../components/Toast.jsx'

const TOPICS = [
  { q: 'Comment mon compte est-il créé ?', a: 'Inscription avec une adresse @supmti.ac.ma, puis vérification par email. Les comptes hors SupMTI sont refusés. Une fois vérifié, votre premier login vous guide à travers un court onboarding (modules + accent).' },
  { q: 'D’où viennent les résumés ?', a: 'Des enregistrements BigBlueButton publics de vos séances : transcription Whisper, lecture des écrans partagés (slides), puis notes fusionnées. Chaque séance ingérée apparaît dans « Sessions » avec son résumé, ses points clés, ses devoirs et la timeline des écrans partagés.' },
  { q: 'Ask the Teacher répond-il avec le web ?', a: 'Non. Les réponses sont générées par RAG (retrieval augmented generation) uniquement depuis vos séances et documents ingérés. Chaque affirmation porte une source cliquable — séance + timestamp, ou document + page. Si la question n’est pas couverte, la réponse le dit honnêtement.' },
  { q: 'Mes données sont-elles privées ?', a: 'Oui. Les enregistrements de classe ne sont accessibles qu’aux comptes SupMTI vérifiés et ne sont jamais publiés. Le contenu des séances reste dans l’infrastructure de l’école.' },
  { q: 'Comment sont générés les quiz ?', a: 'Depuis le résumé et les points clés d’une séance « ready » via « Révision ». Les flashcards arrivent bientôt.' },
]

export default function Help() {
  const [open, setOpen] = useState(0)
  const toast = useToast()
  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto">
      <h1 className="font-display font-bold text-3xl md:text-4xl text-text">Aide</h1>
      <p className="text-sm text-muted mt-1 mb-5">Questions fréquentes sur Virtual Teacher.</p>
      <div className="space-y-2">
        {TOPICS.map((t, i) => (
          <div key={i} className="card overflow-hidden">
            <button onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left">
              <span className="text-sm font-medium text-text">{t.q}</span>
              <ChevronDown size={16} className={`text-muted transition-transform duration-300 ${open === i ? 'rotate-180 text-amber' : ''}`} />
            </button>
            {open === i && <div className="px-4 pb-4 text-[13px] leading-6 text-muted border-t border-border pt-3">{t.a}</div>}
          </div>
        ))}
      </div>
      <div className="card p-5 mt-4 flex flex-wrap items-center gap-4">
        <LifeBuoy size={28} className="text-amber" />
        <div className="flex-1 min-w-[200px]"><div className="text-sm font-semibold text-text">Besoin d’aide humaine ?</div><div className="text-[11px] text-muted">support@supmti.ac.ma — réponse sous 24 h ouvrées.</div></div>
        <a href="mailto:support@supmti.ac.ma" className="flex items-center gap-2 text-xs font-semibold text-[#000000] bg-amber rounded-xl px-4 py-2.5 hover:brightness-110"><Mail size={13} />Écrire au support</a>
      </div>
    </div>
  )
}
