import React from 'react'
import { Inbox as InboxIcon } from 'lucide-react'
export default function Inbox() {
  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto">
      <h1 className="font-display font-bold text-3xl md:text-4xl text-text">Inbox <span className="text-[10px] align-middle uppercase tracking-[.2em] text-muted border border-border rounded px-2 py-1 ml-2">Bientôt</span></h1>
      <p className="text-sm text-muted mt-1 mb-6">Notifications de votre assistant.</p>
      <div className="card p-10 flex flex-col items-center text-center gap-3">
        <InboxIcon size={40} className="text-muted" />
        <div className="font-display font-bold text-lg text-text">Pas encore de notifications</div>
        <p className="text-sm text-muted max-w-md leading-6">Le centre de notifications (résumés prêts, devoirs, séances signalées) arrive avec le service de notification. En attendant, chaque séance ingérée apparaît dans « Sessions ».</p>
      </div>
    </div>
  )
}
