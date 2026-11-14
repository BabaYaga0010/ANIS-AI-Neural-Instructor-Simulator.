import React, { useEffect, useState } from 'react'
import { Check, Languages, Palette, Sparkles, LogOut, User, KeyRound, MessagesSquare, ScanEye, BrainCircuit } from 'lucide-react'
import AiKeyCard, { AiKeysNote } from '../components/AiKeyCard.jsx'
import { useToast } from '../components/Toast.jsx'
import { useAuth } from '../lib/auth.jsx'
import { ACCENTS, applyAccent, cacheAccent } from '../lib/accents.js'
import { THEMES, applyTheme, cacheTheme, loadTheme } from '../lib/theme.js'
import { Check as CheckIcon, Monitor } from 'lucide-react'
import { api, ApiError } from '../lib/api.js'

export default function Settings() {
  const toast = useToast()
  const { user, patchUser, logout } = useAuth()
  const [accent, setAccent] = useState(() => ACCENTS.find(a => a.value === user?.accent)?.value || ACCENTS[0].value)
  const [theme, setTheme] = useState(() => loadTheme())
  const [lang, setLang] = useState(user?.lang || 'fr')
  const [saving, setSaving] = useState(false)
  const [memory, setMemory] = useState('')
  const [memoryLoaded, setMemoryLoaded] = useState(false)
  const [memorySaving, setMemorySaving] = useState(false)
  useEffect(() => {
    api.memory().then(r => { setMemory(r?.content || ''); setMemoryLoaded(true) }).catch(() => setMemoryLoaded(true))
  }, [])
  const saveMemory = async () => {
    setMemorySaving(true)
    try { await api.saveMemory(memory); toast('Mémoire enregistrée — injectée dans chaque réponse') }
    catch { toast('Enregistrement impossible') }
    finally { setMemorySaving(false) }
  }

  const saveMe = async (patch, msg) => {
    setSaving(true)
    try {
      const u = await api.patchMe(patch)
      patchUser(u?.user || u || { ...user, ...patch })
      toast(msg)
      return true
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Enregistrement impossible')
      return false
    } finally {
      setSaving(false)
    }
  }

  const applyAccentChoice = async (a) => {
    setAccent(a.value); applyAccent(a); cacheAccent(a)
    await saveMe({ accent: a.value }, `Accent : ${a.name}`)
  }
  const applyThemeChoice = (id) => {
    setTheme(id); applyTheme(id); cacheTheme(id)
    const t = THEMES.find(x => x.id === id)
    toast(`Thème : ${t?.name || id}`)
  }

  const applyLang = async (l) => {
    setLang(l)
    await saveMe({ lang: l }, l === 'fr' ? 'Langue : Français' : 'Language: English')
  }

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto">
      <h1 className="font-display font-bold text-3xl md:text-4xl text-text">Settings</h1>
      <p className="text-sm text-muted mt-1 mb-6">Préférences de votre compte — enregistrées côté serveur.</p>

      <section className="card p-5 mb-4 flex items-center gap-4">
        <div className="w-12 h-12 rounded-full bg-amber/15 border border-amber/30 flex items-center justify-center"><User size={20} className="text-amber" /></div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-text truncate">{user?.full_name}</div>
          <div className="text-[11px] text-muted truncate">{user?.email}{user?.role && <> · {user.role}</>}</div>
        </div>
        <button onClick={logout} className="flex items-center gap-2 text-[11px] text-bad border border-bad/30 rounded-xl px-3 py-2 hover:bg-bad/10 transition-colors"><LogOut size={13} />Se déconnecter</button>
      </section>

      <section className="card p-5 mb-4">
        <div className="section-label mb-3 flex items-center gap-1.5"><Palette size={12} className="text-amber" />Accent de couleur</div>
        <div className="flex gap-3 flex-wrap">
          {ACCENTS.map(a => (
            <button key={a.value} onClick={() => applyAccentChoice(a)} disabled={saving} aria-label={`Accent ${a.name}`} aria-pressed={accent === a.value}
              className={`flex flex-col items-center gap-1.5 p-2 rounded-2xl border transition-all ${accent === a.value ? 'border-amber/60 bg-amber/5' : 'border-border hover:border-border'}`}
              style={accent === a.value ? { boxShadow: `0 0 18px -4px ${a.value}66` } : undefined}>
              <span className="w-10 h-10 rounded-full flex items-center justify-center border border-black/30" style={{ background: a.value }}>{accent === a.value && <Check size={18} strokeWidth={3} className="text-[#050505]" />}</span>
              <span className="text-[10px] text-muted">{a.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="card p-5 mb-4">
        <div className="section-label mb-3 flex items-center gap-1.5"><Monitor size={12} className="text-amber" />Thème de l’interface</div>
        <p className="text-[11px] text-muted mb-3">Change le fond de toute l’application — le logo s’adapte automatiquement (bulle corail sur fond sombre, encre sur fond clair). Enregistré sur cet appareil.</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {THEMES.map(t => (
            <button key={t.id} onClick={() => applyThemeChoice(t.id)} aria-pressed={theme === t.id} aria-label={`Thème ${t.name}`}
              className={`flex flex-col items-stretch gap-2 p-2.5 rounded-2xl border text-left transition-all ${theme === t.id ? 'border-amber/60 bg-amber/5' : 'border-border hover:border-border'}`}>
              <span className="h-16 rounded-xl border border-black/20 overflow-hidden flex" aria-hidden="true">
                <span className="flex-1" style={{ background: t.swatch[0] }} />
                <span className="flex-1" style={{ background: t.swatch[1], borderLeft: '1px solid rgba(0,0,0,.08)' }} />
                <span className="w-6" style={{ background: t.swatch[2] }} />
              </span>
              <span className="text-[10px] font-semibold text-text flex items-center justify-between gap-1">{t.name}{theme === t.id && <CheckIcon size={12} className="text-amber" strokeWidth={3} />}</span>
              <span className="text-[9px] text-muted leading-tight">{t.desc}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="card p-5 mb-4">
        <div className="section-label mb-1 flex items-center gap-1.5"><KeyRound size={12} className="text-amber" />Clés IA</div>
        <p className="text-[11px] text-muted mb-3">Vos propres clés pour l’assistant et la lecture d’écran — prioritaires sur la configuration serveur.</p>
        <div className="grid md:grid-cols-2 gap-3">
          <AiKeyCard which="assistant" title="Assistant" desc="Chat RAG — répond à vos questions depuis vos cours et documents." icon={<MessagesSquare size={17} />} />
          <AiKeyCard which="vlm" title="Lecture d’écran (VLM)" desc="Vision — lit les slides partagés pendant les séances BBB." icon={<ScanEye size={17} />} />
        </div>
        <AiKeysNote />
      </section>

      <section className="card p-5 mb-4">
        <div className="section-label mb-1 flex items-center gap-1.5"><BrainCircuit size={12} className="text-amber" />Mémoire de l'assistant</div>
        <p className="text-xs text-muted mb-2">Markdown libre — prénom, année d'études, objectifs, faiblesses… injecté dans chaque réponse. Tapez « souviens-toi : … » dans Ask the Teacher pour l'alimenter.</p>
        <textarea value={memory} onChange={e => setMemory(e.target.value)} disabled={!memoryLoaded}
          rows={6} className="w-full bg-panel2 border border-border rounded-xl p-3 text-sm font-mono text-text placeholder-muted focus:outline-none focus:border-amber"
          placeholder={'# Mémoire Virtual Teacher\n\n- Je suis en 4A Administration réseaux\n- Je prépare CC2 (janvier)…'} />
        <div className="flex justify-end mt-2"><button onClick={saveMemory} disabled={memorySaving} className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-amber text-black hover:brightness-110">{memorySaving ? 'Enregistrement…' : 'Enregistrer la mémoire'}</button></div>
      </section>

      <section className="card p-5 mb-4">
        <div className="section-label mb-3 flex items-center gap-1.5"><Languages size={12} className="text-amber" />Langue / Language</div>
        <div className="inline-flex rounded-xl border border-border p-1 bg-base">
          {['fr', 'en'].map(l => (
            <button key={l} onClick={() => applyLang(l)} disabled={saving} aria-pressed={lang === l}
              className={`px-6 py-2 text-sm rounded-lg font-semibold transition-colors ${lang === l ? 'bg-amber text-[#000000]' : 'text-muted hover:text-text'}`}>{l === 'fr' ? 'Français' : 'English'}</button>
          ))}
        </div>
      </section>

      <section className="card p-5">
        <div className="section-label mb-1 flex items-center gap-1.5"><Sparkles size={12} className="text-amber" />Notifications <span className="text-[8px] uppercase border border-border text-muted rounded px-1.5 py-0.5 ml-1">Bientôt</span></div>
        <p className="text-[12px] text-muted leading-6 mt-2">Les notifications (résumé prêt, devoirs, digest hebdomadaire) arriveront avec le service de notification — rien n’est envoyé pour l’instant.</p>
        <div className="mt-3 flex items-center gap-2 text-[11px] text-muted"><Sparkles size={12} className="text-amber" />Astuce : Ctrl+K ouvre la palette de commandes partout.</div>
      </section>
    </div>
  )
}
