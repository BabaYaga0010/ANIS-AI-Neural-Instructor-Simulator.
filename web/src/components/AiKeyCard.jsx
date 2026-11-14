import React, { useEffect, useState } from 'react'
import { Check, KeyRound, Trash2, FlaskConical, Loader2, AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react'
import { api, ApiError } from '../lib/api.js'

// One card per AI provider slot (Assistant chat / VLM lecture d'écran).
// Wired to /api/settings/ai — key never leaves the server in clear.
export default function AiKeyCard({ which, title, desc, icon }) {
  const [endpoint, setEndpoint] = useState('')
  const [model, setModel] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [hasKey, setHasKey] = useState(false)
  const [keyHint, setKeyHint] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [testBusy, setTestBusy] = useState(false)
  const [testResult, setTestResult] = useState(null) // { ok: bool, error?: string }
  const [models, setModels] = useState([])
  const [modelsBusy, setModelsBusy] = useState(false)
  const [modelsMsg, setModelsMsg] = useState(null)
  const [customMode, setCustomMode] = useState(false)
  const [msg, setMsg] = useState(null)

  useEffect(() => {
    let alive = true
    api.aiSettings()
      .then(d => {
        if (!alive) return
        const slot = d?.[which] || {}
        setEndpoint(slot.endpoint || '')
        setModel(slot.model || '')
        setHasKey(!!slot.has_key)
        setKeyHint(slot.key_hint || null)
      })
      .catch(e => { if (alive) setMsg({ kind: 'err', text: e instanceof ApiError ? e.message : 'Lecture des clés impossible.' }) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [which])

  const save = async () => {
    setBusy(true); setMsg(null); setTestResult(null)
    try {
      const patch = { [which]: { endpoint: endpoint.trim(), model: model.trim() } }
      if (apiKey.trim()) patch[which].api_key = apiKey.trim()
      const d = await api.saveAiSettings(patch)
      const slot = d?.[which]
      if (slot) { setHasKey(!!slot.has_key); setKeyHint(slot.key_hint || null); if (slot.endpoint !== undefined) setEndpoint(slot.endpoint || ''); if (slot.model !== undefined) setModel(slot.model || '') }
      else if (apiKey.trim()) { setHasKey(true); setKeyHint(apiKey.trim().slice(0, 4) + '…' + apiKey.trim().slice(-4)) }
      setApiKey('')
      setMsg({ kind: 'ok', text: 'Enregistré — clé chiffrée côté serveur.' })
    } catch (e) {
      setMsg({ kind: 'err', text: e instanceof ApiError ? e.message : 'Enregistrement impossible.' })
    } finally {
      setBusy(false)
    }
  }

  const clearKey = async () => {
    setBusy(true); setMsg(null); setTestResult(null)
    try {
      await api.saveAiSettings({ [which]: { api_key: '' } })
      setHasKey(false); setKeyHint(null); setApiKey('')
      setMsg({ kind: 'ok', text: 'Clé effacée.' })
    } catch (e) {
      setMsg({ kind: 'err', text: e instanceof ApiError ? e.message : 'Effacement impossible.' })
    } finally {
      setBusy(false)
    }
  }

  const test = async () => {
    setTestBusy(true); setTestResult(null)
    try {
      const d = await api.testAiKey(which)
      setTestResult({ ok: !!d?.ok, error: d?.error || null })
    } catch (e) {
      setTestResult({ ok: false, error: e instanceof ApiError ? e.message : 'Test impossible.' })
    } finally {
      setTestBusy(false)
    }
  }

  const loadModels = async () => {
    setModelsBusy(true); setModelsMsg(null)
    try {
      // save what’s on screen first so the list reflects the entered key/endpoint
      const patch = { [which]: { endpoint: endpoint.trim(), model: model.trim() } }
      if (apiKey.trim()) patch[which].api_key = apiKey.trim()
      const saved = await api.saveAiSettings(patch)
      const slot = saved?.[which]
      if (slot) { setHasKey(!!slot.has_key); setKeyHint(slot.key_hint || null) }
      setApiKey('')
      const d = await api.listModels(which)
      if (d?.ok && Array.isArray(d.models) && d.models.length) {
        setModels(d.models)
        setModelsMsg({ kind: 'ok', text: `${d.models.length} modèles trouvés.` })
        setCustomMode(false)
        if (!model.trim() && d.models.length === 1) setModel(d.models[0])
      } else {
        setModels([])
        setModelsMsg({ kind: 'err', text: d?.error ? `Échec du chargement : ${d.error}` : 'Aucun modèle retourné par le provider.' })
      }
    } catch (e) {
      setModels([])
      setModelsMsg({ kind: 'err', text: e instanceof ApiError ? e.message : 'Chargement des modèles impossible.' })
    } finally {
      setModelsBusy(false)
    }
  }

  const inputCls = 'w-full bg-base border border-border rounded-xl px-3 py-2.5 text-sm text-text placeholder:text-muted outline-none focus:border-amber/40 font-mono'

  return (
    <div className="rounded-2xl border border-border bg-base/50 p-4 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber/10 border border-amber/25 flex items-center justify-center text-amber shrink-0">{icon}</div>
          <div>
            <div className="text-sm font-semibold text-text">{title}</div>
            <p className="text-[11px] text-muted leading-5 mt-0.5">{desc}</p>
          </div>
        </div>
        {hasKey
          ? <span className="text-[10px] text-ok border border-ok/30 bg-ok/5 rounded-full px-2 py-1 whitespace-nowrap flex items-center gap-1"><CheckCircle2 size={11} />Clé enregistrée</span>
          : <span className="text-[10px] text-muted border border-border rounded-full px-2 py-1 whitespace-nowrap">Aucune clé</span>}
      </div>

      {loading ? (
        <div className="text-[12px] text-muted py-3 text-center">Chargement…</div>
      ) : (
        <>
          <label className="block">
            <span className="section-label mb-1 block">Endpoint URL</span>
            <input value={endpoint} onChange={e => setEndpoint(e.target.value)} placeholder="https://api.example.com/v1" className={inputCls} aria-label={`${title} — endpoint`} autoCapitalize="none" spellCheck={false} />
          </label>
          <div className="block">
            <span className="section-label mb-1 flex items-center justify-between gap-2">{which === 'assistant' ? 'Modèle — défaut du Teacher' : 'Modèle'}
              <button type="button" onClick={loadModels} disabled={modelsBusy || (!hasKey && !apiKey.trim())} className="text-[10px] normal-case font-sans text-amber border border-amber/30 rounded-full px-2 py-0.5 hover:bg-amber/10 transition-colors disabled:opacity-40 flex items-center gap-1" title={!hasKey && !apiKey.trim() ? 'Enregistrez une clé d’abord' : 'GET {endpoint}/models'}>
                {modelsBusy ? <Loader2 size={10} className="animate-spin" /> : null}Charger les modèles
              </button>
            </span>
            {/* True dropdown — replaces manual typing once models are loaded */}
            {customMode || models.length === 0
              ? <input value={model} onChange={e => setModel(e.target.value)} placeholder="ex. gpt-4o-mini / qwen2.5-vl-7b" className={inputCls} aria-label={`${title} — modèle`} autoCapitalize="none" spellCheck={false} />
              : (
                <select value={model} onChange={e => { if (e.target.value === '__custom__') { setCustomMode(true) } else { setModel(e.target.value) } }} className={inputCls + ' cursor-pointer'} aria-label={`${title} — modèle`}>
                  <option value={model}>{model || '(non renseigné)'}</option>
                  {models.filter(m => m !== model).map(m => <option key={m} value={m}>{m}</option>)}
                  <option value="__custom__">✏️ Saisir un autre modèle…</option>
                </select>
              )}
            {customMode && <button type="button" onClick={() => setCustomMode(false)} className="text-[10px] text-amber hover:underline mt-1">← Revenir à la liste</button>}
            <p className="text-[9px] text-muted mt-1">{which === 'assistant' ? 'Ce modèle est utilisé par défaut pour le Teacher (modifiable par session).' : 'Modèle utilisé pour la lecture d’écrans.'}</p>
            {modelsMsg && <span className={`text-[10px] mt-1 block ${modelsMsg.kind === 'ok' ? 'text-ok' : 'text-bad'}`}>{modelsMsg.text}</span>}
          </div>
          <label className="block">
            <span className="section-label mb-1 block">Clé API</span>
            <input type="password" value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder="collez votre clé…" className={inputCls} aria-label={`${title} — clé API`} autoComplete="new-password" />
            {hasKey && (
              <span className="text-[10px] text-muted mt-1 flex items-center gap-1.5"><KeyRound size={11} className="text-amber" />Clé enregistrée : <code className="text-amber">{keyHint || '••••'}</code> — laissez vide pour la conserver.</span>
            )}
          </label>

          {msg && (
            <div className={`flex items-center gap-2 text-[11px] rounded-xl px-3 py-2 border ${msg.kind === 'ok' ? 'text-ok border-ok/30 bg-ok/5' : 'text-bad border-bad/30 bg-bad/5'}`} role="status">
              {msg.kind === 'ok' ? <Check size={12} /> : <AlertCircle size={12} />}{msg.text}
            </div>
          )}
          {testResult && (
            <div className={`flex items-center gap-2 text-[11px] rounded-xl px-3 py-2 border ${testResult.ok ? 'text-ok border-ok/30 bg-ok/5' : 'text-bad border-bad/30 bg-bad/5'}`} role="status">
              {testResult.ok ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
              {testResult.ok ? 'Test réussi — le provider répond.' : `Échec du test${testResult.error ? ` : ${testResult.error}` : '.'}`}
            </div>
          )}

          <div className="flex items-center gap-2 flex-wrap mt-auto pt-1">
            <button onClick={save} disabled={busy} className="flex items-center gap-2 text-[12px] font-semibold text-[#000000] bg-amber rounded-xl px-4 py-2 hover:brightness-110 transition-colors disabled:opacity-50">
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}Enregistrer
            </button>
            <button onClick={test} disabled={testBusy || (!hasKey && !apiKey.trim())} className="flex items-center gap-2 text-[12px] text-amber border border-amber/30 rounded-xl px-4 py-2 hover:bg-amber/10 transition-colors disabled:opacity-40" title={!hasKey && !apiKey.trim() ? 'Enregistrez une clé d’abord' : 'Appel 1-token au provider'}>
              {testBusy ? <Loader2 size={13} className="animate-spin" /> : <FlaskConical size={13} />}Tester
            </button>
            <button onClick={clearKey} disabled={busy || !hasKey} className="flex items-center gap-2 text-[12px] text-bad border border-bad/30 rounded-xl px-4 py-2 hover:bg-bad/10 transition-colors disabled:opacity-40">
              <Trash2 size={13} />Effacer
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export function AiKeysNote() {
  return (
    <div className="flex items-start gap-2 text-[11px] text-muted leading-5 border border-amber/20 bg-amber/5 rounded-xl px-3 py-2.5 mt-3">
      <ShieldCheck size={13} className="text-amber mt-0.5 shrink-0" />
      <span>Vos clés restent <strong className="text-text">chiffrées sur ce serveur</strong> ; elles ne sont jamais envoyées ailleurs qu’à votre provider. L’app les utilise pour le chat (Assistant) et la lecture d’écrans (VLM).</span>
    </div>
  )
}
