import React, { useEffect, useRef, useId } from 'react'

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Smooth (Catmull-Rom → cubic bezier) path through `coords` */
function smoothPath(coords) {
  if (coords.length < 2) return ''
  const pts = coords.map(c => [c[0], c[1]])
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6
    d += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`
  }
  return d
}

/** Sparkline that draws itself — now with smooth curve + gradient area glow */
export const CHART_PALETTE = ['#22D3EE', '#34D399', '#A78BFA', '#F2B880', '#FB7185', '#60A5FA']

export function Sparkline({ points, width = 180, height = 44, strokeWidth = 1.6, className = '', stroke = '#F2B880', fill = true }) {
  const ref = useRef(null)
  const fillRef = useRef(null)
  const uid = useId().replace(/:/g, '')
  const max = Math.max(...points), min = Math.min(...points), range = max - min || 1
  const step = width / (points.length - 1)
  const coords = points.map((p, i) => [i * step, height - 5 - ((p - min) / range) * (height - 10)])
  const d = smoothPath(coords)
  const area = d + ` L${width},${height} L0,${height} Z`
  useEffect(() => {
    const path = ref.current; if (!path) return
    const len = path.getTotalLength()
    const grow = (el, from, to, delay) => { el.style.transition = `stroke-dashoffset 1.5s cubic-bezier(.4,0,.2,1) ${delay}s`; el.style.strokeDasharray = String(len); el.style.strokeDashoffset = String(from); el.getBoundingClientRect(); el.style.strokeDashoffset = String(to) }
    if (reduced()) { path.style.strokeDasharray = 'none'; path.style.strokeDashoffset = '0'; if (fillRef.current) { fillRef.current.style.opacity = '1' } return }
    grow(path, len, 0, 0.15)
    if (fillRef.current) { fillRef.current.style.transition = 'opacity 1.1s ease .55s'; fillRef.current.style.opacity = '0'; fillRef.current.getBoundingClientRect(); fillRef.current.style.opacity = '1' }
  }, [d])
  const last = coords[coords.length - 1]
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={className} role="img" aria-label="Tendance" preserveAspectRatio="none">
      {fill && (
        <>
          <defs>
            <linearGradient id={`spark-fill-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity="0.45" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path ref={fillRef} d={area} fill={`url(#spark-fill-${uid})`} stroke="none" opacity="0" />
        </>
      )}
      {/* soft glow under the stroke */}
      <path d={d} fill="none" stroke={stroke} strokeWidth={strokeWidth + 3.5} strokeLinecap="round" strokeLinejoin="round" opacity="0.22" style={{ filter: 'blur(3px)' }} />
      <path ref={ref} d={d} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" opacity="0.98" />
      {/* pulsing end dot */}
      <circle className="spark-dot-halo" cx={last[0]} cy={last[1]} r="6.5" fill={stroke} opacity="0.35" />
      <circle className="spark-dot" cx={last[0]} cy={last[1]} r="2.8" fill={stroke} stroke="rgb(var(--panel))" strokeWidth="1.4" />
    </svg>
  )
}

/** Circular progress ring — gradient stroke + halo glow */
export function ProgressRing({ size = 116, stroke = 6, progress = 0.62, label, sub, compact = false }) {
  const ref = useRef(null)
  const uid = useId().replace(/:/g, '')
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  useEffect(() => {
    const el = ref.current; if (!el) return
    if (reduced()) { el.style.strokeDashoffset = String(c * (1 - progress)); return }
    el.style.strokeDasharray = String(c)
    el.style.strokeDashoffset = String(c)
    el.getBoundingClientRect()
    el.style.transition = 'stroke-dashoffset 1.6s cubic-bezier(.4,0,.2,1) .25s'
    el.style.strokeDashoffset = String(c * (1 - progress))
  }, [progress, c])
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <defs>
          <linearGradient id={`ring-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--accent)" />
            <stop offset="100%" stopColor="#FBBF24" />
          </linearGradient>
        </defs>
        <circle cx={size/2} cy={size/2} r={r} stroke="rgb(var(--border))" strokeWidth={stroke} fill="none" strokeDasharray="2.5 4" opacity="0.8" />
        <circle ref={ref} cx={size/2} cy={size/2} r={r} stroke={`url(#ring-grad-${uid})`} strokeWidth={stroke} fill="none" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 6px rgb(var(--accent-rgb) / .45))' }} />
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

/** Animated bar chart — rounded-gradient bars, hover reveals the value, baseline guide */
export function BarChart({ data, height = 72, className = '' }) {
  const max = Math.max(...data.map(d => d.value), 1)
  return (
    <div className={`relative flex items-end gap-1.5 ${className}`} role="img" aria-label="Activité des 7 derniers jours">
      {/* baseline */}
      <div className="absolute left-0 right-0 border-t border-border/70" style={{ bottom: '18px' }} aria-hidden="true" />
      {data.map((d, i) => (
        <div key={i} className="group flex-1 flex flex-col items-center gap-1 relative">
          {/* hover tooltip */}
          <div className="absolute -top-1 left-1/2 -translate-x-1/2 -translate-y-full pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-base border border-border rounded-md px-1.5 py-0.5 text-[9px] font-semibold text-text whitespace-nowrap z-10 shadow-lg">{d.value} séance{d.value !== 1 ? 's' : ''}</div>
          <div className="w-full flex items-end justify-center" style={{ height }}>
            <div
              className="w-full max-w-[26px] rounded-t-md bar-draw transition-[filter] duration-300 group-hover:brightness-110"
              style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value > 0 ? '3px' : '0', animationDelay: `${i * 90 + 150}ms`, transformOrigin: 'bottom', background: `linear-gradient(180deg, ${CHART_PALETTE[i % CHART_PALETTE.length]} 0%, ${CHART_PALETTE[i % CHART_PALETTE.length]}66 100%)`, boxShadow: `0 0 14px -2px ${CHART_PALETTE[i % CHART_PALETTE.length]}55` }}
            />
          </div>
          <span className="text-[8px] uppercase tracking-wider text-muted group-hover:text-text transition-colors">{d.label}</span>
        </div>
      ))}
    </div>
  )
}
