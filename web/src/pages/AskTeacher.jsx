import React, { useEffect, useRef, useState } from 'react'
import { Send, GraduationCap, Sparkles, FileText, Video, Ban, User, AlertCircle } from 'lucide-react'
import { useAuth } from '../lib/auth.jsx'
import { api, ApiError } from '../lib/api.js'
import SourcePanel from '../components/SourcePanel.jsx'

const QUICK = ['Résume la dernière séance', 'Quels devoirs sont à rendre ?', 'Explique le point le plus difficile du cours']
// minimal safe markdown: paragraphs + **bold**
function Md({ text }) {
  const bold = (line) => String(line).split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    /^\*\*[^*]+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : <React.Fragment key={i}>{part}</React.Fragment>)
  return <>{String(text || '').split(/\n{2,}/).map((p, i) => <p key={i} className="mb-1.5 last:mb-0">{p.split('\n').map((l, j) => <span key={j} className="block">{bold(l)}</span>)}</p>)}</>
}

export default function AskTeacher({ embedded = false, module }) {
  const { user } = useAuth()
  const firstName = (user?.full_name || '').trim().split(/\s+/)[0] || ''
  const [messages, setMessages] = useState([
    { id: 'm0', role: 'assistant', text: `Salam${firstName ? ` ${firstName}` : ''} 👋 Pose-moi une question sur ${module?.name || 'ton cours'} — je réponds uniquement depuis les séances et documents ingérés, avec les sources.`, sources: [] },
  ])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [source, setSource] = useState(null)
  const [budget, setBudget] = useState(null)
  const scrollRef = useRef()
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' }) }, [messages, busy])

  const ask = async (raw) => {
    const text = raw.trim()
    if (!text || busy) return
    const history = messages.filter(m => m.id !== 'm0').map(m => ({ role: m.role, content: m.text }))
    setMessages(m => [...m, { id: `u${Date.now()}`, role: 'user', text }])
    setInput('')
    setBusy(true)
    try {
      const res = await api.ask({ question: text, module_id: module?.id, history })
      setMessages(m => [...m, { id: `a${Date.now()}`, role: 'assistant', text: res?.answer_md || 'Pas de réponse.', sources: res?.sources || [] }])
      if (res?.remaining_budget != null) setBudget(res.remaining_budget)
    } catch (err) {
      const msg = err instanceof ApiError ? (err.status === 429 ? 'Budget mensuel atteint ou trop de requêtes — réessaie plus tard.' : err.message) : 'Erreur réseau.'
      setMessages(m => [...m, { id: `e${Date.now()}`, role: 'assistant', text: `⚠️ ${msg}`, sources: [], isError: true }])
    } finally {
      setBusy(false)
    }
  }

  const chat = (
    <div className="card h-[560px] lg:h-[640px] flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 px-4 h-14 border-b border-border bg-base/50">
        <div className="w-9 h-9 rounded-full bg-amber/15 border border-amber/30 flex items-center justify-center"><GraduationCap size={18} className="text-amber" /></div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-text">Ask the Teacher <span className="text-amber">· IA</span></div>
          <div className="text-[10px] text-ok flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-ok pulse-dot" />RAG — réponses sourcées{budget != null && <span className="text-muted"> · budget restant : {Math.round(budget).toLocaleString()} tokens</span>}</div>
        </div>
      </div>
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4" aria-live="polite">
        {messages.map(msg => (
          <div key={msg.id} className={`flex gap-2.5 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
            <div className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center ${msg.role === 'user' ? 'bg-white/10' : 'bg-amber/15'}`}>
              {msg.role === 'user' ? <User size={14} className="text-muted" /> : <GraduationCap size={14} className="text-amber" />}
            </div>
            <div className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-6 ${msg.role === 'user' ? 'bg-amber text-[#000000] rounded-tr-sm' : 'bg-base border border-border text-text rounded-tl-sm'}`}>
              {msg.role === 'user' ? msg.text : <Md text={msg.text} />}
              {msg.sources?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {msg.sources.map((s, i) => (
                    <button key={i} onClick={() => setSource(s)} className="flex items-center gap-1 text-[10px] text-info border border-info/30 bg-info/5 rounded-full px-2 py-0.5 hover:bg-info/15 transition-colors">
                      {s.kind === 'seance' ? <Video size={10} /> : <FileText size={10} />}{s.label || 'Source'}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex gap-2.5">
            <div className="w-7 h-7 rounded-full bg-amber/15 flex items-center justify-center"><GraduationCap size={14} className="text-amber" /></div>
            <div className="bg-base border border-border rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5" aria-label="L’assistant écrit…">
              {[0, 1, 2].map(i => <span key={i} className="w-1.5 h-1.5 rounded-full bg-muted animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />)}
            </div>
          </div>
        )}
      </div>
      <div className="border-t border-border p-3">
        {messages.length <= 2 && (
          <div className="flex gap-1.5 flex-wrap mb-2">
            {QUICK.map(q => <button key={q} onClick={() => ask(q)} className="text-[10px] text-amber border border-amber/25 rounded-full px-2 py-1 hover:bg-amber/10 transition-colors"><Sparkles size={9} className="inline mr-1" />{q}</button>)}
          </div>
        )}
        <form onSubmit={e => { e.preventDefault(); ask(input) }} className="flex items-center gap-2 bg-base border border-border rounded-2xl px-3 py-2 focus-within:border-amber/40">
          <input value={input} onChange={e => setInput(e.target.value)} placeholder="Posez votre question sur le cours…" className="flex-1 bg-transparent outline-none text-sm text-text placeholder:text-muted" aria-label="Votre question" />
          <button type="submit" disabled={busy || !input.trim()} aria-label="Envoyer" className="w-8 h-8 rounded-xl bg-amber text-[#000000] flex items-center justify-center disabled:opacity-40 hover:brightness-110 transition-colors"><Send size={15} /></button>
        </form>
      </div>
    </div>
  )

  return (
    <>
      {embedded ? chat : (
        <div className="p-4 md:p-6 max-w-4xl mx-auto">
          <h1 className="font-display font-bold text-3xl md:text-4xl text-text">Ask the <span className="text-amber">Teacher</span></h1>
          <p className="text-sm text-muted mt-1 mb-5">L’IA a assisté au cours avec vous. Réponses sourcées depuis la séance et les documents.</p>
          {chat}
        </div>
      )}
      <SourcePanel source={source} onClose={() => setSource(null)} />
    </>
  )
}
