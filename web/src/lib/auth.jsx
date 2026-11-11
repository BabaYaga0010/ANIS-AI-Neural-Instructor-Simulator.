import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { api, getToken, setToken } from './api.js'
import { applyAccent, cacheAccent, accentByValue, DEFAULT_ACCENT } from './accents.js'

const AuthCtx = createContext(null)
export const useAuth = () => useContext(AuthCtx)

const applyUserAccent = (user) => {
  const a = accentByValue(user?.accent) || DEFAULT_ACCENT
  applyAccent(a); cacheAccent(a)
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => !!getToken())

  const refresh = useCallback(async () => {
    if (!getToken()) { setUser(null); setLoading(false); return null }
    try {
      const u = await api.me()
      setUser(u); applyUserAccent(u)
      return u
    } catch {
      setToken(null); setUser(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  const login = useCallback(async (username, password) => {
    const data = await api.login({ username, password })
    const u = data?.user || await api.me()
    setUser(u); applyUserAccent(u)
    return u
  }, [])

  const logout = useCallback(() => { api.logout(); setUser(null) }, [])

  const patchUser = useCallback((u) => { setUser(u); if (u?.accent) applyUserAccent(u) }, [])

  return (
    <AuthCtx.Provider value={{ user, loading, login, logout, refresh, patchUser, isAuthed: !!user }}>
      {children}
    </AuthCtx.Provider>
  )
}

export const initialsOf = (u) => {
  const n = (u?.full_name || u?.email || '?').trim()
  const parts = n.split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase().slice(0, 2) || '?'
}
