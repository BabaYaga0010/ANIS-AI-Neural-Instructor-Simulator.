import React, { useEffect, useState } from 'react'
import { ChevronRight, RotateCw, CheckCircle2, XCircle, Sparkles, Trophy, GraduationCap, AlertCircle, FileDown } from 'lucide-react'
import PillGroup from '../components/PillGroup.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { useToast } from '../components/Toast.jsx'
import { api, ApiError } from '../lib/api.js'

export default function Revision() {
  const toast = useToast()
  const [tab, setTab] = useState('quiz')
  const [sessions, setSessions] = useState(null)
  const [sessionId, setSessionId] = useState('')
  const [quiz, setQuiz] = useState(null) // null | {loading} | {questions}
  const [error, setError] = useState(null)
  const [qi, setQi] = useState(0)
  const [picked, setPicked] = useState(null)
  const [answers, setAnswers] = useState([])
  const [quizDone, setQuizDone] = useState(false)

  useEffect(() => {
    api.sessions({ status: 'ready', limit: 50 }).then(d => {
      const items = d?.items || []
      setSessions(items)
      if (items[0]) setSessionId(String(items[0].id))
    }).catch(e => { setSessions([]); setError(e.message) })
  }, [])

  const generate = async () => {
    if (!sessionId) return
    setQuiz({ loading: true }); setError(null)
    setQi(0); setPicked(null); setAnswers([]); setQuizDone(false)
    try {
      const res = await api.revisionQuiz({ session_id: Number(sessionId) || sessionId, n: 4 })
      const questions = res?.quiz || []
      if (questions.length === 0) setError('Aucun quiz disponible pour cette séance.')
      setQuiz({ questions })
    } catch (e) {
      setQuiz(null)
      setError(e instanceof ApiError ? e.message : 'Génération impossible.')
    }
  }

  const questions = quiz?.questions || []
  const score = answers.filter((a, i) => a === questions[i]?.answer_idx).length
  const pick = (opt) => {
    if (picked !== null) return
    setPicked(opt)
    setAnswers(a => [...a, opt])
  }
  const nextQ = () => {
    if (qi + 1 < questions.length) { setQi(qi + 1); setPicked(null) } else { setQuizDone(true); toast('Quiz terminé — résultat calculé') }
  }
  const resetQuiz = () => { setQi(0); setPicked(null); setAnswers([]); setQuizDone(false) }

  const downloadAnki = async () => {
    if (!sessionId) return
    try { await api.downloadAnkiExport(sessionId); toast('Fiche .txt téléchargée — importez dans Anki / Quizlet.') } catch (e) { toast('Téléchargement impossible.') }
  }

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto">
      <h1 className="font-display font-bold text-3xl md:text-4xl text-text">Révision</h1>
      <p className="text-sm text-muted mt-1 mb-5">Quiz et fiche Anki.txt générés depuis vos séances ingérées — le tout gratuit, à télécharger.</p>
      <PillGroup ariaLabel="Mode de révision" items={[{ key: 'quiz', label: 'Quiz' }, { key: 'cards', label: 'Flashcards — Bientôt' }]} active={tab} onSelect={(k) => k === 'quiz' ? setTab('quiz') : toast('Flashcards — Bientôt')} itemClass="px-4 py-2" pillClass="rounded-full" />

      {tab === 'quiz' && (
        <div className="card p-6 mt-5">
          {!quiz?.questions && (
            <div className="flex flex-col items-center text-center gap-3 py-4">
              <GraduationCap size={36} className="text-amber" />
              <div className="font-display font-semibold text-lg text-text">Générer un quiz depuis une séance</div>
              {error && <div className="flex items-center gap-2 text-[12px] text-bad border border-bad/30 bg-bad/5 rounded-xl px-3 py-2.5"><AlertCircle size={14} />{error}</div>}
              {sessions === null && <div className="text-sm text-muted">Chargement des séances…</div>}
              {sessions !== null && sessions.length === 0 && !error && (
                <p className="text-[13px] text-muted max-w-sm">Aucune séance « ready » disponible — le quiz apparaîtra dès que votre première séance sera ingérée.</p>
              )}
              {sessions?.length > 0 && (
                <>
                  <select value={sessionId} onChange={e => setSessionId(e.target.value)} aria-label="Séance source" className="w-full max-w-md bg-base border border-border rounded-xl px-3 py-2.5 text-sm text-text outline-none">
                    {sessions.map(s => <option key={s.id} value={s.id}>{s.module_code} — {s.title}</option>)}
                  </select>
                  <div className="flex flex-wrap gap-2 justify-center">
                    <button onClick={generate} disabled={quiz?.loading || !sessionId} className="flex items-center gap-2 text-sm font-semibold text-[#000000] bg-amber rounded-xl px-6 py-3 hover:brightness-110 transition-colors disabled:opacity-50">
                      {quiz?.loading ? 'Génération…' : <><Sparkles size={15} /> Générer le quiz</>}
                    </button>
                    <button onClick={downloadAnki} className="flex items-center gap-2 text-sm text-amber border border-amber/30 rounded-xl px-6 py-3 hover:bg-amber/10 transition-colors">
                      <FileDown size={15} /> Anki .txt
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
          {quiz?.questions && !quizDone && (
            <>
              <div className="flex items-center justify-between mb-1">
                <span className="section-label">Question {qi + 1} / {questions.length}</span>
                <span className="text-[10px] text-muted">{answers.length} répondue{answers.length > 1 ? 's' : ''}</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/5 overflow-hidden mb-4"><div className="h-full bg-amber transition-all duration-500" style={{ width: `${(qi / questions.length) * 100}%` }} /></div>
              <h2 className="font-display font-semibold text-lg text-text mb-4">{questions[qi].q}</h2>
              <div className="grid sm:grid-cols-2 gap-2">
                {(questions[qi].choices || []).map((opt, i) => {
                  const isAnswer = i === questions[qi].answer_idx
                  const isPicked = i === picked
                  let cls = 'border-border text-text hover:border-amber/40'
                  if (picked !== null) cls = isAnswer ? 'border-ok/50 bg-ok/10 text-ok' : isPicked ? 'border-bad/50 bg-bad/10 text-bad' : 'border-border text-muted'
                  return <button key={i} onClick={() => pick(i)} className={`text-left text-sm border rounded-xl px-4 py-3 transition-colors flex items-center gap-2 ${cls}`}>{picked !== null && (isAnswer ? <CheckCircle2 size={15} /> : isPicked ? <XCircle size={15} /> : null)}{opt}</button>
                })}
              </div>
              {picked !== null && questions[qi].explanation && <p className="text-[12px] text-muted border-l-2 border-amber/30 pl-3 mt-3 leading-5">{questions[qi].explanation}</p>}
              <div className="flex justify-end mt-4">
                <button onClick={nextQ} disabled={picked === null} className="flex items-center gap-2 text-sm font-semibold text-[#000000] bg-amber rounded-xl px-5 py-2.5 disabled:opacity-40 hover:brightness-110 transition-colors">{qi + 1 === questions.length ? 'Terminer' : 'Suivante'} <ChevronRight size={15} /></button>
              </div>
            </>
          )}
          {quiz?.questions && quizDone && (
            <div className="text-center py-6">
              <Trophy size={44} className="mx-auto text-amber mb-3" />
              <div className="font-display font-bold text-4xl text-amber">{score}<span className="text-muted text-2xl"> / {questions.length}</span></div>
              <p className="text-sm text-muted mt-2">{score === questions.length ? 'Parfait.' : score >= Math.ceil(questions.length / 2) ? 'Solide — revois les explications.' : 'On revoit le cours ensemble ?'}</p>
              <div className="flex items-center justify-center gap-3 mt-5">
                <button onClick={resetQuiz} className="flex items-center gap-2 text-sm text-amber border border-amber/30 rounded-xl px-5 py-2.5 hover:bg-amber/10 transition-colors"><RotateCw size={14} /> Recommencer</button>
                <button onClick={() => setQuiz(null)} className="text-sm text-muted hover:text-text border border-border rounded-xl px-5 py-2.5">Autre séance</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
