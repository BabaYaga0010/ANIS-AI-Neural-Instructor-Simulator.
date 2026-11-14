import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { LayoutDashboard, Layers, CalendarDays, FileText, Sparkles, Inbox, Settings, HelpCircle, MessagesSquare, Radio, GraduationCap } from 'lucide-react'
import { ToastProvider, useToast } from './components/Toast.jsx'
import { AuthProvider, useAuth } from './lib/auth.jsx'
import Sidebar from './components/Sidebar.jsx'
import SoundFlash from './components/SoundFlash.jsx'
import TopBar from './components/TopBar.jsx'
import Intro from './components/Intro.jsx'
import CommandPalette from './components/CommandPalette.jsx'
import Landing from './pages/public/Landing.jsx'
import Signup from './pages/public/Signup.jsx'
import Login from './pages/public/Login.jsx'
import VerifyPending from './pages/public/VerifyPending.jsx'
import Onboarding from './pages/public/Onboarding.jsx'
import Overview from './pages/Overview.jsx'
import Modules from './pages/Modules.jsx'
import ModuleDetail from './pages/ModuleDetail.jsx'
import Sessions from './pages/Sessions.jsx'
import Documents from './pages/Documents.jsx'
import AskTeacher from './pages/AskTeacher.jsx'
import Revision from './pages/Revision.jsx'
import Pipeline from './pages/Pipeline.jsx'
import SettingsPage from './pages/Settings.jsx'
import InboxPage from './pages/Inbox.jsx'
import Help from './pages/Help.jsx'
import { api, getToken } from './lib/api.js'

const PUBLIC_PATHS = ['/', '/login', '/signup', '/inscription', '/verify-pending']
const CRUMBS = {
  '/overview': ['Accueil', 'Overview'],
  '/modules': ['Accueil', 'Modules'],
  '/sessions': ['Module', 'Sessions'],
  '/documents': ['Module', 'Documents'],
  '/revision': ['Étude', 'Revision'],
  '/pipeline': ['Assistant', 'Pipeline'],
  '/settings': ['Support', 'Settings'],
  '/inbox': ['Support', 'Inbox'],
  '/help': ['Support', 'Aide'],
  '/ask': ['Module', 'Ask the Teacher'],
  '/teacher': ['Teacher'],
}

const navigateTo = (path) => {
  window.history.pushState({}, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

function usePath() {
  const [path, setPath] = useState(() => window.location.pathname)
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  return path
}

function Router() {
  const path = usePath()
  const { user, loading, isAuthed } = useAuth()
  const go = useCallback((p) => navigateTo(p), [])

  if (loading) {
    return <div className="min-h-screen bg-base flex items-center justify-center text-muted text-sm">Chargement…</div>
  }

  // Public vitrine + auth pages
  if (PUBLIC_PATHS.includes(path)) {
    if (path === '/') return <Landing go={go} user={user} />
    if (path === '/signup' || path === '/inscription') return <Signup go={go} />
    if (path === '/login') return <Login go={go} />
    return <VerifyPending go={go} />
  }

  // Guard: everything below requires auth + onboarding.
  // Transient: token set but user state not yet flushed → splash, not a bounce to /login.
  if (!isAuthed) {
    if (getToken()) return <div className="min-h-screen bg-base flex items-center justify-center text-muted text-sm">Connexion…</div>
    navigateTo('/login'); return null
  }
  if (path === '/app') { navigateTo('/overview'); return null }
  if (!user.onboarded && path !== '/onboarding') { navigateTo('/onboarding'); return null }
  if (path === '/onboarding') return <Onboarding go={go} />

  return <Shell path={path} go={go} />
}

function Shell({ path, go }) {
  const [introDone, setIntroDone] = useState(() => sessionStorage.getItem('vt2-intro') === 'done')
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [modules, setModules] = useState([])
  const toast = useToast()

  const loadModules = () => api.modules().then(setModules).catch(() => setModules([]))
  useEffect(() => { loadModules() }, [])

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); setPaletteOpen(o => !o) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const commands = useMemo(() => [
    { id: 'overview', label: 'Aller à Overview', icon: <LayoutDashboard size={15} />, hint: 'Page', run: () => go('/overview'), toast: 'Overview' },
    { id: 'modules', label: 'Aller à Modules', icon: <Layers size={15} />, hint: 'Page', run: () => go('/modules'), toast: 'Modules' },
    { id: 'sessions', label: 'Aller à Sessions', icon: <CalendarDays size={15} />, hint: 'Page', run: () => go('/sessions'), toast: 'Sessions' },
    { id: 'documents', label: 'Aller à Documents', icon: <FileText size={15} />, hint: 'Page', run: () => go('/documents'), toast: 'Documents' },
    { id: 'revision', label: 'Aller à Revision', icon: <Sparkles size={15} />, hint: 'Page', run: () => go('/revision'), toast: 'Revision' },
    { id: 'ask', label: 'Demander au Teacher (IA)', icon: <MessagesSquare size={15} />, hint: 'Page', run: () => go('/ask'), toast: 'Ask the Teacher' },
    { id: 'teacher', label: 'Ouvrir Teacher (chat IA)', icon: <GraduationCap size={15} />, hint: 'Page', run: () => go('/teacher'), toast: 'Teacher' },
    { id: 'pipeline', label: 'Voir le pipeline', icon: <Radio size={15} />, hint: 'Page', run: () => go('/pipeline'), toast: 'Pipeline' },
    { id: 'settings', label: 'Ouvrir Settings', icon: <Settings size={15} />, hint: 'Page', run: () => go('/settings'), toast: 'Settings' },
    { id: 'help', label: 'Ouvrir Aide', icon: <HelpCircle size={15} />, hint: 'Page', run: () => go('/help'), toast: 'Aide' },
    ...modules.slice(0, 12).map(m => ({ id: `mod-${m.id}`, label: `Module ${m.code} — ${m.name}`, icon: <Layers size={15} />, hint: 'Module', run: () => go(`/modules/${m.id}`), toast: `${m.code} ouvert` })),
  ], [go, modules])

  let crumbs = CRUMBS[path] || ['Accueil']
  let page
  const moduleMatch = path.match(/^\/modules\/([^/]+)$/)
  if (moduleMatch) {
    const mod = modules.find(m => String(m.id) === moduleMatch[1])
    crumbs = ['Modules', mod?.code || 'Module']
    page = <ModuleDetail moduleId={moduleMatch[1]} go={go} onChanged={loadModules} />
  } else {
    switch (path) {
      case '/overview': page = <Overview go={go} />; break
      case '/modules': page = <Modules go={go} onChanged={loadModules} />; break
      case '/sessions': page = <Sessions />; break
      case '/documents': page = <Documents />; break
      case '/ask': page = <AskTeacher />; break
      case '/teacher': page = <AskTeacher variant="teacher" fullScreen />; break
      case '/revision': page = <Revision />; break
      case '/pipeline': page = <Pipeline />; break
      case '/settings': page = <SettingsPage />; break
      case '/inbox': page = <InboxPage />; break
      case '/help': page = <Help />; break
      default: page = <Overview go={go} />
    }
  }

  const activeKey = path === '/' ? 'overview' : path.split('/')[1] || 'overview'

  return (
    <div className="min-h-screen bg-base text-text flex relative">
      <div className="aurora-layer" aria-hidden="true">
        <div className="aurora-blob aurora-1" />
        <div className="aurora-blob aurora-2" />
        <div className="aurora-blob aurora-3" />
        <div className="aurora-blob aurora-4" />
        <div className="aurora-ribbon" />
      </div>
      <div className="vignette-overlay" aria-hidden="true" />
      <div className="grain-overlay" aria-hidden="true" />
      {!introDone && <Intro onDone={() => { sessionStorage.setItem('vt2-intro', 'done'); setIntroDone(true) }} />}
      <Sidebar route={activeKey} onNavigate={(k) => go(`/${k}`)} onOpenPalette={() => setPaletteOpen(true)} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
      <SoundFlash />
      <div className="flex-1 min-w-0 flex flex-col relative z-[1]">
        <TopBar crumbs={crumbs} onMenu={() => setMobileOpen(true)} />
        <main className="flex-1">
          <AnimatePresence mode="wait">
            <motion.div key={path} initial={{ opacity: 0, scale: 0.97, filter: 'blur(6px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, scale: 0.96, filter: 'blur(6px)' }} transition={{ duration: 0.5, ease: [0.25, 1, 0.5, 1] }}>
              {page}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} />
    </div>
  )
}

export default function App() {
  return <ToastProvider><AuthProvider><Router /></AuthProvider></ToastProvider>
}
