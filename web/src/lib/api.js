// Virtual Teacher — API client. Token: localStorage 'vt-token'. 401 → /login.
const TOKEN_KEY = 'vt-token'

export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) } catch { return null } }
export const setToken = (t) => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY) } catch {} }

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message || 'Erreur')
    this.status = status; this.code = code || 'error'; this.details = details
  }
}

const goLogin = () => {
  if (window.location.pathname !== '/login') {
    window.history.pushState({}, '', '/login')
    window.dispatchEvent(new PopStateEvent('popstate'))
  }
}

async function request(path, { method = 'GET', body, formData } = {}) {
  const headers = {}
  const t = getToken()
  if (t) headers.Authorization = `Bearer ${t}`
  let payload
  if (formData) payload = formData
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body) }

  let res
  try {
    res = await fetch(`/api${path}`, { method, headers, body: payload })
  } catch {
    throw new ApiError(0, 'network', 'Serveur injoignable — vérifiez que le backend tourne sur 127.0.0.1:8010.')
  }

  if (res.status === 401) {
    setToken(null)
    if (!path.startsWith('/auth/login')) goLogin()
    throw new ApiError(401, 'unauthorized', 'Session expirée — reconnectez-vous.')
  }
  const ct = res.headers.get('content-type') || ''
  const data = ct.includes('json') ? await res.json().catch(() => null) : null
  if (!res.ok) {
    const err = data?.error || {}
    throw new ApiError(res.status, err.code || `http_${res.status}`, err.message || `Erreur ${res.status}`, err.details)
  }
  return data
}

const qs = (params = {}) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') p.set(k, v)
  const s = p.toString()
  return s ? `?${s}` : ''
}

export const api = {
  // Auth & account (single-profile install)
  status: () => request('/auth/status'),
  signup: ({ username, email, password, full_name }) => request('/auth/signup', { method: 'POST', body: { username, email, password, full_name } }),
  login: async ({ username, password }) => {
    const data = await request('/auth/login', { method: 'POST', body: { username, password } })
    if (data?.access_token) setToken(data.access_token)
    return data
  },
  logout: () => setToken(null),
  me: () => request('/auth/me'),
  patchMe: (patch) => request('/auth/me', { method: 'PATCH', body: patch }),
  onboard: ({ study, accent }) => request('/auth/onboard', { method: 'POST', body: { study, accent } }),
  // Per-user AI keys
  memory: () => request('/memory'),
  saveMemory: (content) => request('/memory', { method: 'PUT', body: { content } }),
  aiSettings: () => request('/settings/ai'),
  saveAiSettings: (patch) => request('/settings/ai', { method: 'PUT', body: patch }),
  testAiKey: (which) => request('/settings/ai/test', { method: 'POST', body: { which } }),
  listModels: (which) => request('/settings/ai/models', { method: 'POST', body: { which } }),
  // Modules
  modules: () => request('/modules'),
  createModule: (body) => request('/modules', { method: 'POST', body }),
  updateModule: (id, body) => request(`/modules/${id}`, { method: 'PATCH', body }),
  deleteModule: (id) => request(`/modules/${id}`, { method: 'DELETE' }),
  // Sessions (BBB)
  sessions: (params) => request(`/sessions${qs(params)}`),
  createSession: ({ module_id, title, date }) => request('/sessions', { method: 'POST', body: { module_id, title, date } }),
  session: (id) => request(`/sessions/${id}`),
  sessionTimeline: (id) => request(`/sessions/${id}/timeline`),
  detachSessionRecording: (id) => request(`/sessions/${id}/recording`, { method: 'DELETE' }),
  // Ingest / pipeline
  ingest: (bbb_url, force = false, session_id) => request('/ingest', { method: 'POST', body: { bbb_url, force, session_id } }),
  ingestJob: (job_id) => request(`/ingest/${job_id}`),
  ingestJobs: () => request('/ingest'),
  // Assistant (RAG)
  ask: ({ question, module_id, session_id, history }) => request('/ask', { method: 'POST', body: { question, module_id, session_id, history } }),
  // Assistant chat sessions (persistent, per-profile)
  chatSessions: (moduleId, sessionId) => { const p = []; if (moduleId) p.push(`module_id=${moduleId}`); if (sessionId) p.push(`session_id=${sessionId}`); return request(`/assistant/sessions${p.length ? `?${p.join('&')}` : ''}`) },
  createChatSession: (body) => request('/assistant/sessions', { method: 'POST', body }),
  chatSession: (id) => request(`/assistant/sessions/${id}`),
  updateChatSession: (id, body) => request(`/assistant/sessions/${id}`, { method: 'PATCH', body }),
  renameChatSession: (id, title) => request(`/assistant/sessions/${id}`, { method: 'PATCH', body: { title } }),
  deleteChatSession: (id) => request(`/assistant/sessions/${id}`, { method: 'DELETE' }),
  sendChatMessage: (id, question, model, think) => {
    const body = { question }
    if (model) body.model = model
    if (think) body.think = think
    return request(`/assistant/sessions/${id}/messages`, { method: 'POST', body })
  },
  revisionQuiz: ({ session_id, n = 4 }) => request('/revision/quiz', { method: 'POST', body: { session_id, n } }),
  search: ({ q, module_id }) => request(`/search${qs({ q, module_id })}`),
  // Documents
  documents: (params) => request(`/documents${qs(params)}`),
  uploadDocument: ({ module_id, type, session_id, file }) => {
    const fd = new FormData()
    fd.append('module_id', module_id); fd.append('type', type); fd.append('file', file)
    if (session_id) fd.append('session_id', session_id)
    return request('/documents', { method: 'POST', formData: fd })
  },
  deleteDocument: (id) => request(`/documents/${id}`, { method: 'DELETE' }),
  documentFileUrl: (id) => `/api/documents/${id}/file`,
  downloadDocument: async (id, filename) => {
    const t = getToken()
    const res = await fetch(`/api/documents/${id}/file`, { headers: t ? { Authorization: `Bearer ${t}` } : {} })
    if (!res.ok) throw new ApiError(res.status, 'download', 'Téléchargement impossible.')
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = filename || 'document'; a.click()
    URL.revokeObjectURL(url)
  },
  downloadAnkiExport: async (sessionId) => {
    const t = getToken()
    const res = await fetch(`/api/revision/anki-export?session_id=${sessionId}`, { headers: t ? { Authorization: 'Bearer ' + t } : {} })
    if (!res.ok) throw new ApiError(res.status, 'anki', 'Téléchargement impossible.')
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `seance-${sessionId}-anki.txt`; a.click()
    URL.revokeObjectURL(url)
  },
  fetchDocumentBlob: async (id) => {
    const t = getToken()
    const res = await fetch(`/api/documents/${id}/file`, { headers: t ? { Authorization: 'Bearer ' + t } : {} })
    if (!res.ok) throw new ApiError(res.status, 'preview', 'Aperçu indisponible.')
    const blob = await res.blob()
    return { url: URL.createObjectURL(blob), type: blob.type || res.headers.get('content-type') || '' }
  },
  openDocument: async (id) => {
    const t = getToken()
    const res = await fetch(`/api/documents/${id}/file`, { headers: t ? { Authorization: `Bearer ${t}` } : {} })
    if (!res.ok) throw new ApiError(res.status, 'open', 'Document inaccessible.')
    const url = URL.createObjectURL(await res.blob())
    window.open(url, '_blank', 'noopener')
  },
  health: () => request('/health'),
}
