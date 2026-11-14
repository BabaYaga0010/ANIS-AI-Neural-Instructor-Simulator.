import React, { useEffect, useRef } from 'react'

// Hologram backdrop — calm sci-fi projection: perspective grid floor, rotating hologram rings,
// vertical projection beam, orbiting specks, a slow scan sweep. Restrained, not neon.
export default function HologramBackdrop() {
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
    }
    resize()
    window.addEventListener('resize', resize)

    const seeded = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
    const rand = seeded(20261116)
    const stars = Array.from({ length: 110 }, () => ({ x: rand(), y: rand(), r: rand() * 1.1 + 0.3, tw: rand() * Math.PI * 2, sp: 0.5 + rand() * 1.1 }))

    const CYAN = (a) => `rgba(94,234,212,${a})`
    const GREEN = (a) => `rgba(52,211,153,${a})`
    const GOLD = (a) => `rgba(251,191,36,${a})`

    const drawStatic = () => {
      ctx.clearRect(0, 0, w, h)
      grid(0); holo(0); beam(0); starfield(0)
    }
    const grid = (t) => {
      // perspective floor — horizon at 62% of height
      const horizon = h * 0.62
      const cx = w * 0.5
      // longitudinal lines fan to vanishing point
      ctx.lineWidth = 1
      for (let i = -12; i <= 12; i++) {
        const xTop = cx + i * (w * 0.018)
        const xBot = cx + i * (w * 0.085)
        ctx.strokeStyle = CYAN(0.10)
        ctx.beginPath(); ctx.moveTo(xTop, horizon); ctx.lineTo(xBot, h); ctx.stroke()
      }
      // horizontal lines with perspective spacing, drift toward viewer
      const rows = 14
      const offset = reduced ? 0 : (t * 0.35) % 1
      for (let i = 0; i < rows; i++) {
        const p = ((i + offset) / rows)
        const y = horizon + Math.pow(p, 1.9) * (h - horizon)
        const alpha = 0.05 + 0.16 * Math.pow(p, 1.6)
        ctx.strokeStyle = CYAN(alpha)
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke()
      }
      // horizon glow line
      const grad = ctx.createLinearGradient(0, horizon - 2, 0, horizon + 2)
      grad.addColorStop(0, CYAN(0)); grad.addColorStop(0.5, CYAN(0.32)); grad.addColorStop(1, CYAN(0))
      ctx.fillStyle = grad; ctx.fillRect(0, horizon - 2, w, 4)
    }

    const holo = (t) => {
      // three concentric arc rings rotating slowly around a center-left node
      const cx = w * 0.30, cy = h * 0.30
      const rings = [
        { r: Math.min(w, h) * 0.16, arcs: 3, gap: 0.5, speed: 0.10, alpha: 0.42 },
        { r: Math.min(w, h) * 0.115, arcs: 2, gap: 0.9, speed: -0.16, alpha: 0.30 },
        { r: Math.min(w, h) * 0.07, arcs: 4, gap: 0.32, speed: 0.22, alpha: 0.22 },
      ]
      rings.forEach((ring, ri) => {
        const rot = reduced ? 0 : t * ring.speed
        ctx.lineWidth = ri === 0 ? 1.6 : 1.1
        for (let k = 0; k < ring.arcs; k++) {
          const a0 = rot + (k * Math.PI * 2) / ring.arcs
          const a1 = a0 + (Math.PI * 2) / ring.arcs - ring.gap
          ctx.strokeStyle = CYAN(ring.alpha)
          ctx.beginPath(); ctx.arc(cx, cy, ring.r, a0, a1); ctx.stroke()
        }
        // orbiting specks on ring
        const specks = ri === 2 ? 2 : 1
        for (let s = 0; s < specks; s++) {
          const a = rot * 1.7 + s * Math.PI + ri
          const x = cx + Math.cos(a) * ring.r, y = cy + Math.sin(a) * ring.r
          ctx.fillStyle = GOLD(0.7)
          ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill()
        }
      })
      // core dot
      ctx.fillStyle = CYAN(0.85); ctx.beginPath(); ctx.arc(cx, cy, 2.2, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = CYAN(0.10); ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.fill()
    }

    const beam = (t) => {
      // vertical projection beam from top to the hologram center — soft light pillar
      const cx = w * 0.30
      const grad = ctx.createLinearGradient(0, 0, 0, h * 0.62)
      grad.addColorStop(0, CYAN(0.10)); grad.addColorStop(0.6, CYAN(0.05)); grad.addColorStop(1, CYAN(0))
      ctx.fillStyle = grad
      ctx.beginPath(); ctx.moveTo(cx - 34, 0); ctx.lineTo(cx + 34, 0); ctx.lineTo(cx + 12, h * 0.62); ctx.lineTo(cx - 12, h * 0.62); ctx.closePath(); ctx.fill()
      // descending scan line inside beam
      const scanY = reduced ? h * 0.2 : ((t * 60) % (h * 0.6))
      ctx.fillStyle = CYAN(0.35); ctx.fillRect(cx - 24, scanY, 48, 1.4)
    }

    const starfield = (t) => {
      for (const s of stars) {
        const tw = 0.35 + 0.4 * Math.abs(Math.sin(t * s.sp + s.tw))
        ctx.fillStyle = `rgba(245,245,245,${tw})`
        ctx.beginPath(); ctx.arc(s.x * w, s.y * h * 0.6, s.r, 0, Math.PI * 2); ctx.fill()
      }
    }

    const frame = (now) => {
      const t = (now - t0) / 1000
      ctx.clearRect(0, 0, w, h)
      // ambient green glow top-left
      const ambient = ctx.createRadialGradient(w * 0.18, h * 0.12, 10, w * 0.18, h * 0.12, Math.max(w, h) * 0.75)
      ambient.addColorStop(0, GREEN(0.075)); ambient.addColorStop(1, GREEN(0))
      ctx.fillStyle = ambient; ctx.fillRect(0, 0, w, h)
      grid(t); holo(t); beam(t); starfield(t)
      if (!reduced) raf = requestAnimationFrame(frame)
    }

    const t0 = performance.now()
    let raf = 0
    if (reduced) { drawStatic() } else { raf = requestAnimationFrame(frame) }
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize) }
  }, [])

  return <canvas ref={canvasRef} className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true" />
}
