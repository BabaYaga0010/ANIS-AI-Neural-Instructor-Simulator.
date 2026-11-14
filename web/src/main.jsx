import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

// Apply cached accent before first paint (server accent is source of truth after login)
try {
  const saved = JSON.parse(localStorage.getItem('vt2-accent') || 'null')
  if (saved) {
    const root = document.documentElement.style
    root.setProperty('--accent', saved.value)
    root.setProperty('--accent-rgb', saved.rgb)
  }
} catch {}

ReactDOM.createRoot(document.getElementById('root')).render(<App />)
