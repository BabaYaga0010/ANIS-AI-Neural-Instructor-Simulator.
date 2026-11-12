import React from 'react'
import { GraduationCap, MessagesSquare, Search, LayoutDashboard, Layers, CalendarDays, FileText, Sparkles, Inbox, Settings, HelpCircle, Plus, LogOut } from 'lucide-react'
import PillGroup from './PillGroup.jsx'
import { useAuth, initialsOf } from '../lib/auth.jsx'

export const NAV = [
  { group: 'STUDY', items: [
    { key: 'overview', label: 'Overview', icon: <LayoutDashboard size={16} /> },
    { key: 'modules', label: 'Modules', icon: <Layers size={16} /> },
    { key: 'sessions', label: 'Sessions', icon: <CalendarDays size={16} /> },
    { key: 'documents', label: 'Documents', icon: <FileText size={16} /> },
    { key: 'revision', label: 'Revision', icon: <Sparkles size={16} /> },
    { key: 'teacher', label: 'Teacher', icon: <MessagesSquare size={16} /> },
  ]},
  { group: 'SUPPORT', items: [
    { key: 'inbox', label: 'Inbox', icon: <Inbox size={16} />, badge: 'Bientôt' },
    { key: 'settings', label: 'Settings', icon: <Settings size={16} /> },
    { key: 'help', label: 'Aide', icon: <HelpCircle size={16} /> },
  ]},
]

export default function Sidebar({ route, onNavigate, onOpenPalette, mobileOpen, onCloseMobile }) {
  const { user, logout } = useAuth()
  const active = NAV.flatMap(g => g.items).some(i => i.key === route) ? route : (route === 'modules' ? 'modules' : route)
  const content = (
    <aside className="w-[248px] shrink-0 h-full bg-panel border-r border-border flex flex-col py-4 px-3">
      <div className="flex items-center gap-2.5 px-2 mb-4">
        <div className="w-9 h-9 rounded-xl bg-[#FFFFFF]/10 border border-[#FFFFFF]/30 flex items-center justify-center">
          <GraduationCap size={20} className="text-amber" strokeWidth={1.6} />
        </div>
        <div className="leading-tight">
          <div className="font-display font-bold text-[15px] text-text">Virtual <span className="text-amber">Teacher</span></div>
          <div className="text-[10px] text-muted">SupMTI</div>
        </div>
      </div>

      <button onClick={onOpenPalette} className="flex items-center gap-2 mx-1 mb-4 text-xs text-muted bg-base border border-border rounded-xl px-3 py-2 hover:border-amber/40 hover:text-text transition-colors" aria-label="Ouvrir la palette de commandes">
        <Search size={14} />
        <span className="flex-1 text-left">Rechercher…</span>
        <kbd className="text-[9px] border border-border rounded px-1.5 py-0.5 text-muted">Ctrl K</kbd>
      </button>

      <nav className="flex-1 overflow-y-auto px-1 space-y-4">
        {NAV.map(group => (
          <div key={group.group}>
            <div className="section-label px-2 mb-1.5">{group.group}</div>
            <div className="flex flex-col gap-1">
              {group.items.map(item => (
                <button key={item.key} onClick={() => { onNavigate(item.key); onCloseMobile?.() }}
                  aria-current={active === item.key ? 'page' : undefined}
                  className={`relative flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-sm transition-colors ${active === item.key ? 'text-amber bg-amber/10 border border-amber/30' : 'text-muted hover:text-text hover:bg-white/[0.03] border border-transparent'}`}>
                  {item.icon}
                  <span className="flex-1 text-left">{item.label}</span>
                  {item.badge && <span className="text-[8px] uppercase tracking-wider border border-border text-muted rounded px-1.5 py-0.5">{item.badge}</span>}
                  {active === item.key && (
                    <span className="flex items-end gap-[2.5px] h-3.5 ml-1" aria-hidden="true">
                      <span className="eq-bar eq-1 h-full" /><span className="eq-bar eq-2 h-full" /><span className="eq-bar eq-3 h-full" />
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="mx-1 mb-3">
        <button onClick={() => { onNavigate('pipeline'); onCloseMobile?.() }} className="w-full flex items-center justify-center gap-2 text-xs font-semibold text-[#050505] bg-amber hover:brightness-110 transition-colors rounded-xl py-2">
          <span className="w-5 h-5 rounded-full bg-[#050505] text-amber flex items-center justify-center"><Plus size={13} strokeWidth={3} /></span>
          Nouvelle ingestion
        </button>
      </div>

      <div className="mx-1 border border-border rounded-xl p-2.5 flex items-center gap-2.5 bg-base">
        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-amber/80 to-amber/25 text-[#050505] text-xs font-bold flex items-center justify-center">{initialsOf(user)}</div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-text truncate">{user?.full_name || user?.email}</div>
          <div className="text-[10px] text-muted truncate">{user?.email}</div>
        </div>
        <button onClick={logout} aria-label="Se déconnecter" title="Se déconnecter" className="text-muted hover:text-bad p-1.5 transition-colors"><LogOut size={16} /></button>
      </div>
    </aside>
  )
  return (
    <>
      <div className="hidden md:flex h-screen sticky top-0">{content}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={onCloseMobile} />
          <div className="absolute left-0 top-0 h-full">{content}</div>
        </div>
      )}
    </>
  )
}
