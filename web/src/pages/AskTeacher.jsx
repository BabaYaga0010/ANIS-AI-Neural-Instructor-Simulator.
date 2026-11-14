import React, { useEffect, useRef, useState } from 'react'
import { Send, Sparkles, FileText, Video, MonitorPlay, User, Plus, MessageSquare, Pencil, Trash2, X, Check, Loader2, PanelLeft, Lock, Lightbulb } from 'lucide-react'
import { useAuth } from '../lib/auth.jsx'
import { api, ApiError } from '../lib/api.js'
import SourcePanel from '../components/SourcePanel.jsx'
import VTMark from '../components/VTMark.jsx'
import { playSound } from '../lib/sounds.js'

const QUICK = ['Résume la dernière séance', 'Quels devoirs sont à rendre ?', 'Explique le point le plus difficile du cours']
function initialsOf(name) {
  if (!name) return '?'
  const parts = String(name).replace(/\./g, ' ').trim().split(/\s+/).filter(Boolean)
  return parts.slice(0, 2).map(w => w[0].toUpperCase()).join('') || name[0].toUpperCase()
}

// minimal safe markdown: paragraphs + **bold**
function Md({ text }) {
  const bold = (line) => String(line).split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    /^\*\*[^*]+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : <React.Fragment key={i}>{part}</React.Fragment>)
  return <>{String(text || '').split(/\n{2,}/).map((p, i) => <p key={i} className="mb-1.5 last:mb-0">{p.split('\n').map((l, j) => <span key={j} className="block">{bold(l)}</span>)}</p>)}</>
}

const mapServerMessages = (msgs) => msgs.map(m => ({
  id: `s${m.id}`,
  role: m.role,
  text: m.content,
  sources: m.sources || [],
  mode: m.mode || '',
}))

export default function AskTeacher({ embedded = false, module, variant = 'ask', sessionScope }) {
  const { user } = useAuth()
  const firstName = (user?.full_name || '').trim().split(/\s+/)[0] || ''
  const [sessions, setSessions] = useState([])
  const [currentId, setCurrentId] = useState(null)
  const [messages, setMessages] = useState([])
  const [modules, setModules] = useState([])       // standalone scope picker (new sessions)
  const [seances, setSeances] = useState([])       // séances of the chosen module
  const [modelOverride, setModelOverride] = useState('')        // '' = default from Settings
  const [thinkLevel, setThinkLevel] = useState('')              // '' off | low | medium | high
  const [modelChoices, setModelChoices] = useState([])
  const [defaultModel, setDefaultModel] = useState('')
  const [modelsLoading, setModelsLoading] = useState(false)
  const [newModule, setNewModule] = useState('general')
  const activeModule = newModule !== 'general' ? modules.find(m => String(m.id) === newModule) : null
  const [newSession, setNewSession] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [editTitle, setEditTitle] = useState('')
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [loadingSessions, setLoadingSessions] = useState(true)
  const [source, setSource] = useState(null)
  const [budget, setBudget] = useState(null)
  const [sessionsOpen, setSessionsOpen] = useState(false)
  const fullScreen = !embedded && variant === 'teacher'
  const scrollRef = useRef()
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' }) }, [messages, busy])

  const scopeModuleId = embedded ? module?.id : undefined
  // séances of the chosen module for the cascade
  useEffect(() => {
    if (embedded || newModule === 'general') { setSeances([]); return }
    api.sessions({ module_id: Number(newModule), status: 'ready', limit: 50 })
      .then(d => setSeances(Array.isArray(d?.items) ? d.items : (Array.isArray(d) ? d : [])))
      .catch(() => setSeances([]))
  }, [embedded, newModule])
  // deep link: /teacher?module=ID&seance=ID preselects the scope for new chats
  useEffect(() => {
    if (embedded || variant !== 'teacher') return
    try {
      const p = new URLSearchParams(window.location.search)
      const m = p.get('module'); const sc = p.get('seance')
      if (m) { setNewModule(String(m)); if (sc) setNewSession(String(sc)) }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const refreshSessions = async () => {
    try {
      const list = await api.chatSessions(scopeModuleId, sessionScope)
      setSessions(list || [])
      return list || []
    } catch { return [] } finally { setLoadingSessions(false) }
  }

  const openSession = async (id) => {
    try {
      const d = await api.chatSession(id)
      setCurrentId(id)
      setModelOverride(d?.session?.model_override || '')
      setThinkLevel(d?.session?.think_level || '')
      setSessionsOpen(false)
      setMessages(mapServerMessages(d?.messages || []))
    } catch (err) {
      console.error('open session failed', err)
    }
  }

  // initial load: most recent session opened; empty state otherwise
  useEffect(() => {
    let alive = true
    ;(async () => {
      if (!embedded) api.modules().then(m => { if (alive) setModules(Array.isArray(m) ? m : []) }).catch(() => {})
      api.aiSettings().then(d => { if (alive) setDefaultModel(d?.assistant?.model || '') }).catch(() => {})
      setModelsLoading(true)
      api.listModels('assistant').then(d => { if (alive && d?.ok && Array.isArray(d.models)) setModelChoices(d.models) }).catch(() => {}).finally(() => { if (alive) setModelsLoading(false) })
      const list = await refreshSessions()
      if (alive && list.length > 0) await openSession(list[0].id)
    })()
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const changeModel = async (v) => {
    setModelOverride(v)
    if (currentId) { try { await api.updateChatSession(currentId, { model: v }) } catch {} }
  }
  const changeThink = async (v) => {
    setThinkLevel(v)
    if (currentId) { try { await api.updateChatSession(currentId, { think: v }) } catch {} }
  }
  const newConversation = () => { setCurrentId(null); setMessages([]); setInput(''); setModelOverride(''); setThinkLevel('') }

  const ensureSession = async () => {
    if (currentId) return currentId
    const body = embedded
      ? (sessionScope ? { module_id: module?.id, session_id: sessionScope } : { module_id: module?.id })
      : (newModule === 'general' ? {} : (newSession ? { module_id: Number(newModule), session_id: Number(newSession) } : { module_id: Number(newModule) }))
    const payload = { ...body }
    if (modelOverride.trim()) payload.model = modelOverride.trim()
    if (thinkLevel) payload.think = thinkLevel
    const cs = await api.createChatSession(payload)
    setCurrentId(cs.id)
    return cs.id
  }

  const ask = async (raw) => {
    const text = raw.trim()
    if (!text || busy) return
    setMessages(m => [...m, { id: `u${Date.now()}`, role: 'user', text, sources: [] }])
    setInput('')
    playSound('send')
    setBusy(true)
    try {
      const id = await ensureSession()
      const res = await api.sendChatMessage(id, text, modelOverride.trim() ? modelOverride.trim() : undefined, thinkLevel || undefined)
      const isErr = res?.mode === 'error'
      setMessages(m => [...m, { id: `a${Date.now()}`, role: 'assistant', text: res?.answer_md || (isErr ? 'Erreur.' : 'Pas de réponse.'), sources: res?.sources || [], mode: res?.mode || '', isError: isErr }])
      playSound(isErr ? 'error' : 'answer')
      if (res?.remaining_budget != null) setBudget(res.remaining_budget)
      refreshSessions()
    } catch (err) {
      const msg = err instanceof ApiError ? (err.status === 429 ? 'Budget mensuel atteint ou trop de requêtes — réessaie plus tard.' : err.message) : 'Erreur réseau.'
      setMessages(m => [...m, { id: `e${Date.now()}`, role: 'assistant', text: `⚠️ ${msg}`, sources: [], isError: true }])
      playSound('error')
    } finally {
      setBusy(false)
    }
  }

  const startRename = (s) => { setEditingId(s.id); setEditTitle(s.title) }
  const commitRename = async () => {
    const t = editTitle.trim()
    if (t && editingId) { try { await api.renameChatSession(editingId, t) } catch {} }
    setEditingId(null)
    refreshSessions()
  }
  const removeSession = async (s) => {
    if (!window.confirm(`Supprimer « ${s.title} » ?`)) return
    try { await api.deleteChatSession(s.id) } catch {}
    if (currentId === s.id) { setCurrentId(null); setMessages([]) }
    refreshSessions()
  }

  const fmtDate = (iso) => { try { const d = new Date(iso); return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) } catch { return '' } }
  const groupSessions = (list) => {
    const sod = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
    const today = sod(new Date())
    const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1)
    const week = new Date(today); week.setDate(today.getDate() - 6)
    const buckets = [
      { key: 'today', label: "Aujourd'hui", items: [] },
      { key: 'yesterday', label: 'Hier', items: [] },
      { key: 'week', label: 'Cette semaine', items: [] },
      { key: 'older', label: 'Plus anciennes', items: [] },
    ]
    for (const sess of list) {
      const d = sod(new Date(sess.updated_at))
      if (d >= today) buckets[0].items.push(sess)
      else if (d >= yesterday) buckets[1].items.push(sess)
      else if (d >= week) buckets[2].items.push(sess)
      else buckets[3].items.push(sess)
    }
    // items within a bucket sorted module -> seance -> recency, so same-module chats sit together
    for (const b of buckets) {
      b.items.sort((a, b2) => {
        const ma = a.scope_module_code || '', mb = b2.scope_module_code || ''
        if (ma !== mb) return ma.localeCompare(mb)
        const ta = a.scope_session_title || '', tb = b2.scope_session_title || ''
        if (ta !== tb) return ta.localeCompare(tb)
        return new Date(b2.updated_at) - new Date(a.updated_at)
      })
    }
    return buckets.filter(b => b.items.length > 0)
  }

  const current = sessions.find(s => s.id === currentId) || null

  const chat = (
    <div className={`flex flex-col overflow-hidden h-full ${fullScreen ? 'border-0 border-l border-border bg-card/60' : 'card h-[560px] lg:h-[640px]'}`}>
      {fullScreen && activeModule && (
        <div className="flex items-center gap-3 px-4 py-2 border-b border-amber/30 bg-amber/[0.06]">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-amber to-amber-sharp flex items-center justify-center text-[#000000] text-xs font-bold shrink-0">{initialsOf(activeModule.professor)}</div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold text-text leading-4">{activeModule.persona_ready ? <>Version virtuelle de <span className="text-amber">{activeModule.professor}</span></> : <>La salle — <span className="text-amber">à côté de {activeModule.professor || 'votre professeur'}</span></>}</div>
            <div className="text-[9px] text-muted leading-3">{activeModule.persona_ready ? `${activeModule.professor} — version virtuelle, extraite de ses séances BBB` : `AI répond comme ${activeModule.professor || 'le prof'} — depuis l’enregistrement BBB`}</div>
          </div>
          <div className="hidden sm:flex flex-col items-end shrink-0">
            <span className="text-[9px] text-amber/80 font-semibold uppercase tracking-wider">Reproduisant</span>
            <span className="text-[10px] text-muted">{activeModule.code} · {activeModule.name}</span>
          </div>
        </div>
      )}
            <div className="flex items-center gap-3 px-4 h-14 border-b border-border bg-base/50">
        <div className="w-9 h-9 rounded-full bg-amber/15 border border-amber/30 flex items-center justify-center"><VTMark size={22} /></div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-text">{fullScreen ? <>Tea<span className="text-amber">cher</span> <span className="text-amber">· IA</span></> : <>Ask the Teacher <span className="text-amber">· IA</span></>}</div>
          <div className="text-[10px] text-ok flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-ok pulse-dot" />RAG — réponses sourcées{budget != null && <span className="text-muted"> · budget restant : {Math.round(budget).toLocaleString()} tokens</span>}</div>
        </div>
        {embedded && (
          <select value={currentId ?? 'new'} onChange={e => e.target.value === 'new' ? newConversation() : openSession(Number(e.target.value))} className="ml-auto bg-base border border-border rounded-lg text-[11px] text-muted px-2 py-1.5 outline-none max-w-[160px]" aria-label="Conversation">
            <option value="new">+ Nouvelle</option>
            {sessions.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
        )}
        {fullScreen && (
          <>
            {current && <div className="ml-auto hidden sm:block text-[10px] text-muted border border-border rounded-full px-2 py-1 whitespace-nowrap max-w-[240px] truncate" title={current.scope_label}>{current.scope_label}</div>}
            <button onClick={() => setSessionsOpen(true)} aria-label="Conversations" title="Conversations" className="ml-auto sm:ml-0 p-2 text-muted hover:text-text border border-border rounded-xl transition-colors"><PanelLeft size={16} /></button>
          </>
        )}
        {current && !embedded && !fullScreen && <div className="ml-auto text-[10px] text-muted border border-border rounded-full px-2 py-1 whitespace-nowrap">{current.scope_label}</div>}
      </div>
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4" aria-live="polite">
        {messages.length === 0 && (
          <div className="text-center text-muted text-[12px] pt-8">
            <VTMark size={46} className="mx-auto mb-3 opacity-90" />
            Salam{firstName ? ` ${firstName}` : ''} 👋<br />Pose-moi une question sur {module?.name || 'ton cours'} —<br />je réponds uniquement depuis les séances et documents ingérés, avec les sources.
          </div>
        )}
        {messages.map(msg => (
          <div key={msg.id} className={`flex gap-2.5 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
            <div className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center ${msg.role === 'user' ? 'bg-text/10' : 'bg-amber/15'}`}>
              {msg.role === 'user' ? <User size={14} className="text-muted" /> : <VTMark size={14} />}
            </div>
            <div className="max-w-[78%]">
              {msg.role === 'assistant' && activeModule?.persona_ready && <div className="text-[8px] uppercase tracking-[.18em] text-amber/70 mb-1 pl-0.5">{activeModule.professor} · version virtuelle</div>}
              <div className={`rounded-2xl px-3.5 py-2.5 text-[13px] leading-6 ${msg.role === 'user' ? 'bg-amber text-[#000000] rounded-tr-sm' : 'bg-base border border-border text-text rounded-tl-sm'}`}>
              {msg.role === 'user' ? msg.text : <Md text={msg.text} />}
              {msg.sources?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {msg.sources.map((s, i) => (
                    <button key={i} onClick={() => setSource(s)} className="flex items-center gap-1 text-[10px] text-info border border-info/30 bg-info/5 rounded-full px-2 py-0.5 hover:bg-info/15 transition-colors">
                      {s.kind === 'seance' ? <Video size={10} /> : s.kind === 'screen' ? <MonitorPlay size={10} /> : <FileText size={10} />}{s.label || 'Source'}
                    </button>
                  ))}
                </div>
              )}
              </div>
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex gap-2.5">
            <div className="w-7 h-7 rounded-full bg-amber/15 flex items-center justify-center"><VTMark size={14} /></div>
            <div className="bg-base border border-border rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5" aria-label="L’assistant écrit…">
              {[0, 1, 2].map(i => <span key={i} className="w-1.5 h-1.5 rounded-full bg-muted animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />)}
            </div>
          </div>
        )}
      </div>
      <div className="border-t border-border p-3">
        {fullScreen && messages.length === 0 && (
          <div className="flex flex-col sm:flex-row gap-2 mb-2">
            <select value={newModule} onChange={e => { setNewModule(e.target.value); setNewSession('') }} aria-label="Module" className="flex-1 min-w-0 bg-base border border-border rounded-xl px-3 py-2 text-[12px] text-text outline-none focus:border-amber/40">
              <option value="general">Module : Général (tous)</option>
              {modules.map(m => <option key={m.id} value={m.id}>{m.code} · {m.name}</option>)}
            </select>
            {newModule !== 'general' && (
              <select value={newSession} onChange={e => setNewSession(e.target.value)} aria-label="Séance" className="flex-1 min-w-0 bg-base border border-amber/30 rounded-xl px-3 py-2 text-[12px] text-text outline-none focus:border-amber/40">
                <option value="">Séance : tout le module</option>
                {seances.map(sc => <option key={sc.id} value={sc.id}>{sc.has_bbb === false ? '⚠ ' : ''}{sc.title}{sc.date ? ` · ${sc.date}` : ''}</option>)}
              </select>
            )}
            {newSession && (() => {
              const sc = seances.find(x => x.id === Number(newSession))
              if (sc && sc.has_bbb === false) {
                return (
                  <div className="flex items-start gap-2 rounded-xl border border-warn/40 bg-warn/[0.08] px-3 py-2 mb-1.5 text-[10px] text-warn leading-4">
                    <span className="font-bold">!</span>
                    <span><span className="font-semibold">« {sc.title} » n'a pas encore de contenu BBB.</span> Le Teacher répondra à partir des documents déposés, sans connaître le cours. Déposez le lien BBB d'abord pour activer les réponses de la séance.</span>
                  </div>
                )
              }
              return null
            })()}
          </div>
        )}
        {fullScreen && messages.length > 0 && current && (
          <div className="flex items-center gap-1.5 text-[9px] text-muted mb-1.5"><Lock size={9} />Contexte verrouillé : <span className="text-amber/80">{current.scope_label}</span></div>
        )}
        {messages.length === 0 && (
          <div className="flex gap-1.5 flex-wrap mb-2">
            {QUICK.map(q => <button key={q} onClick={() => ask(q)} className="text-[10px] text-amber border border-amber/25 rounded-full px-2 py-1 hover:bg-amber/10 transition-colors"><Sparkles size={9} className="inline mr-1" />{q}</button>)}
          </div>
        )}
        {/* AI model picker + Reflection switch — defaults follow Settings; saved per conversation */}
        <div className="flex items-center gap-2 mb-2 text-[10px] text-muted flex-wrap">
          <span className="shrink-0">IA</span>
          <select value={modelOverride} onChange={e => changeModel(e.target.value)} aria-label="Modèle IA de cette conversation" className="min-w-0 flex-1 max-w-[300px] bg-base border border-border rounded-lg px-2 py-1.5 text-[10px] text-text outline-none focus:border-amber/40">
            <option value="">Défaut (Settings){defaultModel ? ` — ${defaultModel}` : ''}</option>
            {!modelChoices.includes(modelOverride) && modelOverride && <option value={modelOverride}>{modelOverride} (perso)</option>}
            {modelChoices.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          {modelsLoading && <Loader2 size={11} className="animate-spin shrink-0" />}
          {/* Reflection switch */}
          <button role="switch" aria-checked={!!thinkLevel} onClick={() => changeThink(thinkLevel ? '' : 'medium')}
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 transition-colors ${thinkLevel ? 'border-amber/50 bg-amber/10 text-amber' : 'border-border text-muted hover:text-text'}`}
            aria-label="Réflexion">
            <Lightbulb size={11} className={thinkLevel ? 'text-amber' : ''} />Réflexion
            <span className={`w-6 h-3 rounded-full relative transition-colors ${thinkLevel ? 'bg-amber/80' : 'bg-border'}`}>
              <span className={`absolute top-0.5 w-2 h-2 rounded-full bg-white transition-all ${thinkLevel ? 'left-3.5' : 'left-0.5'}`} />
            </span>
          </button>
          {thinkLevel && (
            <select value={thinkLevel} onChange={e => changeThink(e.target.value)} aria-label="Intensité de réflexion" className="bg-base border border-amber/40 rounded-lg px-2 py-1.5 text-[10px] text-text outline-none focus:border-amber/60">
              <option value="low">Réflexion : minimum</option>
              <option value="medium">Réflexion : faible</option>
              <option value="high">Réflexion : high</option>
            </select>
          )}
        </div>
                <form onSubmit={e => { e.preventDefault(); ask(input) }} className="flex items-center gap-2 bg-base border border-border rounded-2xl px-3 py-2 focus-within:border-amber/40">
          <input value={input} onChange={e => setInput(e.target.value)} placeholder="Posez votre question sur le cours…" className="flex-1 bg-transparent outline-none text-sm text-text placeholder:text-muted" aria-label="Votre question" />
          <button type="submit" disabled={busy || !input.trim()} aria-label="Envoyer" className="w-8 h-8 rounded-xl bg-amber text-[#000000] flex items-center justify-center disabled:opacity-40 hover:brightness-110 transition-colors"><Send size={15} /></button>
        </form>
      </div>
    </div>
  )

  const scopeSelects = (
    <>
      <label className="block">
        <span className="section-label mb-1 block">Module</span>
        <select value={newModule} onChange={e => { setNewModule(e.target.value); setNewSession('') }} className="w-full bg-base border border-border rounded-xl px-2.5 py-2 text-[12px] text-text outline-none">
          <option value="general">Général (tous les modules)</option>
          {modules.map(m => <option key={m.id} value={m.id}>{m.code} · {m.name}</option>)}
        </select>
      </label>
      {newModule !== 'general' && (
        <label className="block">
          <span className="section-label mb-1 block">Séance</span>
          <select value={newSession} onChange={e => setNewSession(e.target.value)} className="w-full bg-base border border-border rounded-xl px-2.5 py-2 text-[12px] text-text outline-none">
            <option value="">Tout le module</option>
            {seances.map(sc => <option key={sc.id} value={sc.id}>{sc.has_bbb === false ? '⚠ ' : ''}{sc.title}{sc.date ? ` · ${sc.date}` : ''}</option>)}
          </select>
        </label>
      )}
    </>
  )
  const sessionsList = (
    <div className="flex flex-col gap-2">
      <button onClick={newConversation} className="flex items-center justify-center gap-2 text-[12px] font-semibold text-[#000000] bg-amber rounded-xl px-3 py-2.5 hover:brightness-110 transition-colors"><Plus size={14} />Nouvelle conversation</button>
      <div className="overflow-y-auto flex flex-col gap-1 min-h-0 flex-1">
        {loadingSessions && <div className="text-[11px] text-muted text-center py-4 flex items-center justify-center gap-2"><Loader2 size={12} className="animate-spin" />Chargement…</div>}
        {!loadingSessions && sessions.length === 0 && <div className="text-[11px] text-muted text-center py-6">Aucune conversation pour l’instant.</div>}
        {groupSessions(sessions).map(bucket => (
          <div key={bucket.key}>
            <div className="flex items-center gap-2 pt-1 pb-1">
              <span className="text-[9px] uppercase tracking-widest text-muted/80 font-semibold">{bucket.label}</span>
              <span className="text-[9px] text-muted/50">{bucket.items.length}</span>
              <span className="flex-1 h-px bg-border/50" />
            </div>
            {bucket.items.map(s => (
          <div key={s.id} className={`group rounded-xl border px-2.5 py-2 cursor-pointer transition-colors ${s.id === currentId ? 'border-amber/40 bg-amber/5' : 'border-transparent hover:border-border hover:bg-base'}`} onClick={() => openSession(s.id)}>
            {editingId === s.id ? (
              <div className="flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
                <input autoFocus value={editTitle} onChange={e => setEditTitle(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setEditingId(null) }} className="flex-1 min-w-0 bg-base border border-amber/40 rounded-lg px-2 py-1 text-[11px] text-text outline-none" />
                <button onClick={commitRename} aria-label="Valider" className="text-ok p-1"><Check size={12} /></button>
                <button onClick={() => setEditingId(null)} aria-label="Annuler" className="text-muted p-1"><X size={12} /></button>
              </div>
            ) : (
              <div className="flex items-start gap-2">
                <MessageSquare size={13} className="text-muted mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium text-text leading-4 line-clamp-2">{s.title}</div>
                  <div className="flex items-center gap-1 mt-1 flex-wrap">
                    {s.scope_module_code
                      ? <span className="text-[8px] font-semibold text-amber/85 bg-amber/10 border border-amber/20 rounded px-1.5 py-0.5 leading-none">{s.scope_module_code}{s.scope_module_name ? <span className="font-normal text-muted"> · {s.scope_module_name}</span> : null}</span>
                      : <span className="text-[8px] font-medium text-muted bg-base border border-border rounded px-1.5 py-0.5 leading-none">Général</span>}
                    {s.scope_session_title && <span className="text-[8px] text-text/80 bg-base border border-border rounded px-1.5 py-0.5 leading-none max-w-[150px] truncate">{s.scope_session_title}</span>}
                    <span className="text-[8px] text-muted/80">{fmtDate(s.updated_at)}{s.message_count ? ` · ${s.message_count} msg` : ''}</span>
                  </div>
                </div>
                <div className="hidden group-hover:flex flex-col gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                  <button onClick={() => startRename(s)} aria-label="Renommer" className="text-muted hover:text-text p-0.5"><Pencil size={11} /></button>
                  <button onClick={() => removeSession(s)} aria-label="Supprimer" className="text-muted hover:text-bad p-0.5"><Trash2 size={11} /></button>
                </div>
              </div>
            )}
          </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
  const sidebar = (
    <aside className="card p-3 flex flex-col gap-2 max-h-[640px]">
      {scopeSelects}
      {sessionsList}
    </aside>
  )

  const drawer = fullScreen && sessionsOpen && (
    <div className="absolute inset-0 z-20">
      <div className="absolute inset-0 bg-black/60" onClick={() => setSessionsOpen(false)} />
      <div className="absolute left-0 top-0 h-full w-80 max-w-[85vw] bg-panel border-r border-border p-3 flex flex-col gap-2 shadow-2xl" style={{ animation: 'slideInLeft .25s ease' }}>
        <div className="flex items-center justify-between">
          <span className="section-label">Conversations</span>
          <button onClick={() => setSessionsOpen(false)} aria-label="Fermer" className="text-muted hover:text-text p-1.5"><X size={16} /></button>
        </div>
        {sessionsList}
        <style>{`@keyframes slideInLeft { from { transform: translateX(-40px); opacity: .4 } to { transform: none; opacity: 1 } }`}</style>
      </div>
    </div>
  )

  return (
    <>
      {fullScreen ? (
        <div className="h-[calc(100vh-4.5rem)] min-h-[520px] w-full flex flex-col">
          <div className="relative flex-1 min-h-0">
            {chat}
            {drawer}
          </div>
        </div>
      ) : embedded ? chat : (
        <div className="p-4 md:p-6 max-w-6xl mx-auto">
          <h1 className="font-display font-bold text-3xl md:text-4xl text-text">{variant === 'teacher' ? <>Tea<span className="text-amber">cher</span></> : <>Ask the <span className="text-amber">Teacher</span></>}</h1>
          <p className="text-sm text-muted mt-1 mb-5">{variant === 'teacher' ? 'Ton chat IA sourcé : choisis le module (ou Général), écris — une session est créée automatiquement.' : 'Des conversations persistantes, sourcées depuis la séance et les documents. Chaque session garde son contexte.'}</p>
          <div className="grid lg:grid-cols-[300px_1fr] gap-4 items-start">{sidebar}{chat}</div>
        </div>
      )}
      <SourcePanel source={source} onClose={() => setSource(null)} />
    </>
  )
}
