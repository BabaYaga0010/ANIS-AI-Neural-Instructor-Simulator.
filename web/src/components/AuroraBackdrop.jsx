import React, { useEffect, useRef } from 'react'

// Aurora Borealis — flowing curtains of light in deep green/teal with violet fringe.
// Sinusoidal flowing axes, vertical striation rays, slow undulation. Calm, cinematic.
const CURTAINS = [
  { baseY: 0.14, amp: 0.055, amp2: 0.025, freq: 0.0042, freq2: 0.0091, phase: 0.0, speed: 0.16, color: [16, 185, 129],  peak: 0.34, rayAlpha: 0.20 },
  { baseY: 0.27, amp: 0.075, amp2: 0.030, freq: 0.0034, freq2: 0.0074, phase: 2.1, speed: 0.12, color: [45, 212, 191],  peak: 0.28, rayAlpha: 0.16 },
  { baseY: 0.09, amp: 0.045, amp2: 0.020, freq: 0.0051, freq2: 0.0111, phase: 4.4, speed: 0.20, color: [52, 211, 153],  peak: 0.26, rayAlpha: 0.14 },
  { baseY: 0.34, amp: 0.060, amp2: 0.022, freq: 0.0028, freq2: 0.0063, phase: 1.2, speed: 0.09, color: [167, 139, 250], peak: 0.10, rayAlpha: 0.07 },
]

export default function AuroraBackdrop() {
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
    const stars = Array.from({ length: 140 }, () => ({ x: rand(), y: rand() * 0.55, r: rand() * 1.15 + 0.3, tw: rand() * Math.PI * 2, sp: 0.4 + rand() * 1.2 }))

    const draw = (t) => {
      ctx.clearRect(0, 0, w, h)

      // faint horizon glow behind the curtains
      const glow = ctx.createLinearGradient(0, h * 0.45, 0, 0)
      glow.addColorStop(1, 'rgba(16,185,129,0)')
      glow.addColorStop(0.4, 'rgba(16,185,129,0.045)')
      glow.addColorStop(0, 'rgba(52,211,153,0.075)')
      ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h * 0.5)

      // starfield (only above the aurora band)
      for (const s of stars) {
        const tw = 0.3 + 0.5 * Math.abs(Math.sin(t * s.sp + s.tw))
        ctx.fillStyle = `rgba(245,245,245,${tw.toFixed(3)})`
        ctx.beginPath(); ctx.arc(s.x * w, s.y * h * 0.5, s.r, 0, Math.PI * 2); ctx.fill()
      }

      // aurora curtains
      for (const c of CURTAINS) {
        const [r, g, b] = c.color
        const y = (x) => h * c.baseY + Math.sin(x * c.freq + c.phase + t * c.speed) * h * c.amp + Math.sin(x * c.freq2 + c.phase * 1.7 - t * c.speed * 1.6) * h * c.amp2
        const step = 3
        for (let x = 0; x < w; x += step) {
          const yy = y(x)
          // curtain thickness undulates too
          const thickness = h * 0.22 * (0.75 + 0.45 * Math.sin(x * 0.006 + c.phase * 2.3 + t * (c.speed * 1.3)))
          const ray = Math.sin(x * 0.031 + c.phase * 5.1 + Math.sin(t * 0.23) * 1.7) * 0.5 + 0.5
          const rayAlpha = c.rayAlpha * (0.55 + 0.45 * ray)
          const gradient = ctx.createLinearGradient(0, yy, 0, yy + thickness)
          gradient.addColorStop(0, `rgba(${r},${g},${b},${c.peak.toFixed(3)})`)
          gradient.addColorStop(0.35, `rgba(${r},${g},${b},${(c.peak * 0.55).toFixed(3)})`)
          gradient.addColorStop(0.8, `rgba(${r},${g},${b},${(rayAlpha).toFixed(3)})`)
          gradient.addColorStop(1, `rgba(${r},${g},${b},0)`)
          ctx.fillStyle = gradient
          ctx.fillRect(x, yy, step, thickness)
          // vertical ray lines — the "curtain folds" striation
          if (ray > 0.72) {
            ctx.fillStyle = `rgba(${r},${g},${b},${(rayAlpha * 1.6).toFixed(3)})`
            ctx.fillRect(x, yy, 1.1, thickness * (0.7 + 0.3 * Math.sin(x * 0.09 + t * 0.5)))
          }
        }
      }
    }

    const frame = (now) => {
      const t = (now - t0) / 1000
      draw(t)
      if (!reduced) raf = requestAnimationFrame(frame)
    }
    const t0 = performance.now()
    let raf = 0
    if (reduced) { draw(0) } else { raf = requestAnimationFrame(frame) }
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize) }
  }, [])

  return <canvas ref={canvasRef} className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true" />
}
