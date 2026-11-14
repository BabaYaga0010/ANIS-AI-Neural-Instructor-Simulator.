import React, { useEffect, useRef } from 'react'

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Sparkline that draws itself (stroke-dashoffset animation) */
export const CHART_PALETTE = ['#22D3EE', '#34D399', '#A78BFA', '#F2B880', '#FB7185', '#60A5FA']

export function Sparkline({ points, width = 180, height = 44, strokeWidth = 1.6, className = '', stroke = '#F2B880' }) {
  const ref = useRef(null)
  const max = Math.max(...points), min = Math.min(...points), range = max - min || 1
  const step = width / (points.length - 1)
  const coords = points.map((p, i) => [i * step, height - 4 - ((p - min) / range) * (height - 8)])
  const d = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  useEffect(() => {
    const path = ref.current; if (!path) return
    const len = path.getTotalLength()
    if (reduced()) { path.style.strokeDasharray = 'none'; path.style.strokeDashoffset = '0'; return }
    path.style.strokeDasharray = String(len)
    path.style.strokeDashoffset = String(len)
    path.getBoundingClientRect()
    path.style.transition = 'stroke-dashoffset 1.4s cubic-bezier(.4,0,.2,1) .15s'
    path.style.strokeDashoffset = '0'
  }, [d])
  const last = coords[coords.length - 1]
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={className} role="img" aria-label="Tendance" preserveAspectRatio="none">
      <path ref={ref} d={d} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
      <circle cx={last[0]} cy={last[1]} r="2.4" fill={stroke} />
    </svg>
  )
}

/** Circular progress ring that animates its stroke on mount */
export function ProgressRing({ size = 116, stroke = 6, progress = 0.62, label, sub, compact = false }) {
  const ref = useRef(null)
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  useEffect(() => {
    const el = ref.current; if (!el) return
    if (reduced()) { el.style.strokeDashoffset = String(c * (1 - progress)); return }
    el.style.strokeDasharray = String(c)
    el.style.strokeDashoffset = String(c)
    el.getBoundingClientRect()
    el.style.transition = 'stroke-dashoffset 1.6s cubic-bezier(.4,0,.2,1) .2s'
    el.style.strokeDashoffset = String(c * (1 - progress))
  }, [progress, c])
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size/2} cy={size/2} r={r} stroke="rgb(var(--border))" strokeWidth={stroke} fill="none" />
        <circle ref={ref} cx={size/2} cy={size/2} r={r} stroke="var(--accent)" strokeWidth={stroke} fill="none" strokeLinecap="round" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`font-display font-bold text-text leading-none tabular-nums ${compact ? 'text-[10px]' : 'text-lg'}`}>{Math.round(progress * 100)}<span className={`text-muted ${compact ? 'text-[6px]' : 'text-[11px]'}`}>%</span></span>
        {!compact && sub && <span className="text-[8px] uppercase tracking-[.18em] text-muted mt-1">{sub}</span>}
      </div>
    </div>
  )
}

/** Mini live waveform canvas */
export function MiniWaveform({ width = 260, height = 40, className = '' }) {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current; if (!canvas) return
    if (reduced()) return
    const ctx = canvas.getContext('2d')
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#F2B880'
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = width * dpr; canvas.height = height * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    let raf, t = 0
    const draw = () => {
      t += 0.05
      ctx.clearRect(0, 0, width, height)
      const bars = 56
      const bw = width / bars
      for (let i = 0; i < bars; i++) {
        const n = Math.sin(i * 0.35 + t * 1.6) * 0.5 + Math.sin(i * 0.13 - t * 0.9 + 1.7) * 0.35 + Math.sin(i * 0.71 + t * 2.3) * 0.15
        const amp = (0.18 + Math.abs(n) * 0.78) * (height / 2 - 2)
        ctx.fillStyle = accent
        ctx.globalAlpha = 0.3 + Math.abs(n) * 0.6
        ctx.fillRect(i * bw + bw * 0.22, height / 2 - amp, bw * 0.56, amp * 2)
        ctx.globalAlpha = 1
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [width, height])
  return <canvas ref={ref} style={{ width, height }} className={className} aria-hidden="true" />
}

/** Animated bar chart, bars draw in with stagger */
export function BarChart({ data, height = 72, className = '' }) {
  const max = Math.max(...data.map(d => d.value), 1)
  return (
    <div className={`flex items-end gap-1.5 ${className}`} role="img" aria-label="Activité des 7 derniers jours">
      {data.map((d, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1">
          <div className="w-full flex items-end justify-center" style={{ height }}>
            <div
              className="w-full max-w-[26px] rounded-t-[4px] bar-draw"
              style={{ height: `${(d.value / max) * 100}%`, animationDelay: `${i * 90 + 150}ms`, transformOrigin: 'bottom', background: `linear-gradient(180deg, ${CHART_PALETTE[i % CHART_PALETTE.length]}, ${CHART_PALETTE[i % CHART_PALETTE.length]}55)` }}
            />
          </div>
          <span className="text-[8px] uppercase tracking-wider text-muted">{d.label}</span>
        </div>
      ))}
    </div>
  )
}
