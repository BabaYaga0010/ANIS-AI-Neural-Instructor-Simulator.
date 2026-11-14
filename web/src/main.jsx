import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

// Apply cached accent + theme before first paint (accent server-side after login; theme local-only)
try {
  const saved = JSON.parse(localStorage.getItem('vt2-accent') || 'null')
  if (saved) {
    const root = document.documentElement.style
    root.setProperty('--accent', saved.value)
    root.setProperty('--accent-rgb', saved.rgb)
  }
} catch {}
try {
  const theme = localStorage.getItem('vt2-theme') || 'black'
  const valid = ['white']; if (valid.includes(theme)) document.documentElement.dataset.theme = theme; else try { localStorage.removeItem('vt2-theme') } catch {}
} catch {}

ReactDOM.createRoot(document.getElementById('root')).render(<App />)
