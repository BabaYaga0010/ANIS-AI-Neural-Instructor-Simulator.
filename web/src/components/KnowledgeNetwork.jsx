import React, { useEffect, useRef } from 'react'

// Knowledge network backdrop — concept nodes, connected edges, slow pulses travelling between them.
// Designed calm: ~60 nodes, thin alpha lines, 3 pulses in flight, near-invisible until you look.
export default function KnowledgeNetwork() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let w = 0, h = 0, dpr = Math.min(2, window.devicePixelRatio || 1)
    const resize = () => {
      w = canvas.clientWidth; h = canvas.clientHeight
      canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      build()
    }

    // Seeded PRNG — stable layout between reloads
    const mulberry32 = (seed) => () => {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const rand = mulberry32(20261116)

    let nodes = [], edges = [], pulses = []

    const build = () => {
      nodes = []
      const count = Math.max(22, Math.floor((w * h) / 60000))
      for (let i = 0; i < count; i++) {
        const hub = i % 9 === 0 // ~11% of nodes are hubs (concepts)
        nodes.push({
          x: rand() * w, y: rand() * h,
          r: hub ? 1.7 + rand() * 1.0 : 0.6 + rand() * 0.9,
          hub,
          phase: rand() * Math.PI * 2,
          amp: 0.6 + rand() * 1.4,
        })
      }
      // edges: connect each node to its 1-2 nearest neighbours
      edges = []
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i]
        const dists = nodes.map((n, j) => ({ j, d: j !== i ? Math.hypot(n.x - a.x, n.y - a.y) : Infinity }))
          .sort((p, q) => p.d - q.d)
        for (const { j, d } of dists.slice(0, a.hub ? 2 : 1)) {
          if (d < Math.max(70, Math.min(w, h) * 0.12) && !edges.some(e => (e.a === i && e.b === j) || (e.a === j && e.b === i))) {
            edges.push({ a: i, b: j, len: d })
          }
        }
      }
      pulses = []
      for (let i = 0; i < 4; i++) spawnPulse(0)
    }

    const spawnPulse = (delay = 0) => {
      if (edges.length === 0) return pulses.push({ edge: 0, t: -delay, speed: 0.008 })
      const e = Math.floor(rand() * edges.length)
      pulses.push({ edge: e, t: -delay, speed: 0.006 + rand() * 0.004 })
    }

    const drawStatic = () => {
      ctx.clearRect(0, 0, w, h)
      ctx.lineWidth = 0.7
      for (const e of edges) {
        const a = nodes[e.a], b = nodes[e.b]
        ctx.strokeStyle = 'rgba(245,245,245,0.028)'
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
      }
      for (const n of nodes) {
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2)
        ctx.fillStyle = n.hub ? 'rgba(235,160,85,0.34)' : 'rgba(245,245,245,0.12)'
        ctx.fill()
      }
    }

    let raf = 0, t0 = performance.now()
    const frame = (now) => {
      const t = (now - t0) / 1000
      ctx.clearRect(0, 0, w, h)
      // edges
      ctx.lineWidth = 0.7
      for (const e of edges) {
        const a = nodes[e.a], b = nodes[e.b]
        const shimmer = 0.022 + 0.014 * Math.sin(t * 0.6 + (e.a * 1.7 + e.b))
        ctx.strokeStyle = `rgba(245,245,245,${shimmer.toFixed(3)})`
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
      }
      // nodes (gentle breathing)
      for (const n of nodes) {
        const breathe = 1 + 0.18 * Math.sin(t * 0.5 + n.phase)
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r * breathe, 0, Math.PI * 2)
        ctx.fillStyle = n.hub ? 'rgba(235,160,85,0.38)' : 'rgba(245,245,245,0.14)'
        ctx.fill()
        if (n.hub) {
          ctx.beginPath(); ctx.arc(n.x, n.y, n.r * breathe * 2.6, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(235,160,85,0.03)'
          ctx.fill()
        }
      }
      // pulses travelling edges
      ctx.fillStyle = 'rgba(242,184,128,0.5)'
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i]
        p.t += p.speed
        if (p.t >= 1) { pulses.splice(i, 1); spawnPulse(0.4 + rand() * 1.6); continue }
        if (p.t < 0) continue
        const e = edges[p.edge]; if (!e) continue
        const a = nodes[e.a], b = nodes[e.b]
        const x = a.x + (b.x - a.x) * p.t, y = a.y + (b.y - a.y) * p.t
        ctx.beginPath(); ctx.arc(x, y, 1.7, 0, Math.PI * 2); ctx.fill()
        ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(242,184,128,0.16)'; ctx.fill(); ctx.fillStyle = 'rgba(242,184,128,0.5)'
      }
      raf = requestAnimationFrame(frame)
    }

    resize()
    if (reduced) { drawStatic(); return () => window.removeEventListener('resize', resize) }
    raf = requestAnimationFrame(frame)
    window.addEventListener('resize', resize)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize) }
  }, [])

  return <canvas ref={canvasRef} className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true" />
}
