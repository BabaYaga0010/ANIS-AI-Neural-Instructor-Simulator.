import React, { useLayoutEffect, useRef, useEffect } from 'react'
import gsap from 'gsap'

const prefersReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * One shared sliding pill. Leading edge animates first (0.35s), trailing edge follows (0.55s), power3 ease.
 * Implemented via left/right (or top/bottom) so the two edges can move independently.
 */
export default function PillGroup({ items, active, onSelect, orientation = 'horizontal', pillClass = '', itemClass = '', ariaLabel }) {
  const containerRef = useRef(null)
  const pillRef = useRef(null)
  const itemRefs = useRef({})
  const lastRect = useRef(null)

  const measure = (key) => {
    const el = itemRefs.current[key]
    if (!el) return null
    return { left: el.offsetLeft, top: el.offsetTop, right: el.offsetLeft + el.offsetWidth, bottom: el.offsetTop + el.offsetHeight, width: el.offsetWidth, height: el.offsetHeight }
  }

  const setEdges = (r) => gsap.set(pillRef.current, { left: r.left, right: 'auto', width: r.width, top: r.top, height: r.height, opacity: 1 })

  const place = (animate = true) => {
    const pill = pillRef.current; const r = measure(active)
    if (!pill || !r) return
    const prev = lastRect.current
    lastRect.current = r
    if (!animate || !prev || prefersReduced()) { setEdges(r); return }
    const ease = 'power3.out'
    gsap.killTweensOf(pill)
    // freeze current geometry explicitly on left/right before tweening edges
    const cur = { left: prev.left, right: prev.left + prev.width, top: prev.top, bottom: prev.top + prev.height }
    gsap.set(pill, { left: cur.left, width: 'auto', right: containerRef.current.offsetWidth - cur.right, top: cur.top, height: cur.height, opacity: 1 })
    const apply = (toRight, toBottom) => gsap.set(pill, { right: containerRef.current.offsetWidth - toRight, bottom: 'auto' })
    if (orientation === 'horizontal') {
      const movingRight = r.left >= prev.left
      const lead = { duration: 0.35, ease }, trail = { duration: 0.55, ease, delay: 0.08 }
      if (movingRight) {
        gsap.to(pill, { right: containerRef.current.offsetWidth - (r.left + r.width), ...lead })
        gsap.to(pill, { left: r.left, ...trail })
      } else {
        gsap.to(pill, { left: r.left, ...lead })
        gsap.to(pill, { right: containerRef.current.offsetWidth - (r.left + r.width), ...trail })
      }
      gsap.to(pill, { top: r.top, height: r.height, duration: 0.3, ease })
    } else {
      const movingDown = r.top >= prev.top
      // reset horizontal anchoring for vertical mode
      gsap.set(pill, { left: r.left, width: r.width, right: 'auto' })
      gsap.set(pill, { top: cur.top, height: 'auto', bottom: containerRef.current.offsetHeight - cur.bottom })
      const lead = { duration: 0.35, ease }, trail = { duration: 0.55, ease, delay: 0.08 }
      if (movingDown) {
        gsap.to(pill, { bottom: containerRef.current.offsetHeight - (r.top + r.height), ...lead })
        gsap.to(pill, { top: r.top, ...trail })
      } else {
        gsap.to(pill, { top: r.top, ...lead })
        gsap.to(pill, { bottom: containerRef.current.offsetHeight - (r.top + r.height), ...trail })
      }
    }
  }

  useLayoutEffect(() => { place(true) }, [active]) // eslint-disable-line
  useEffect(() => {
    const onResize = () => place(false)
    place(false)
    window.addEventListener('resize', onResize)
    const t = setTimeout(() => place(false), 400)
    return () => { window.removeEventListener('resize', onResize); clearTimeout(t) }
  }, []) // eslint-disable-line

  return (
    <div ref={containerRef} role="tablist" aria-label={ariaLabel} className={`relative ${orientation === 'horizontal' ? 'flex flex-wrap items-center gap-1' : 'flex flex-col gap-1'}`}>
      <div ref={pillRef} aria-hidden="true" className={`absolute rounded-xl pointer-events-none opacity-0 ${pillClass}`} style={{ background: 'rgb(var(--accent-rgb) / 0.14)', border: '1px solid rgb(var(--accent-rgb) / 0.35)', boxShadow: '0 0 18px -2px rgb(var(--accent-rgb) / 0.28), inset 0 0 12px rgb(var(--accent-rgb) / 0.08)' }} />
      {items.map(item => (
        <button
          key={item.key}
          ref={el => (itemRefs.current[item.key] = el)}
          role="tab"
          aria-selected={active === item.key}
          onClick={() => onSelect(item.key)}
          className={`relative z-10 flex items-center gap-2 rounded-xl text-sm transition-colors duration-200 ${active === item.key ? 'text-amber' : 'text-muted hover:text-text'} ${itemClass}`}
        >
          {item.icon}
          <span className="flex-1 text-left">{item.label}</span>
          {orientation === 'vertical' && active === item.key && (
            <span className="flex items-end gap-[2.5px] h-3.5 ml-1" aria-hidden="true">
              <span className="eq-bar eq-1 h-full" /><span className="eq-bar eq-2 h-full" /><span className="eq-bar eq-3 h-full" />
            </span>
          )}
          {item.count != null && (
            <span className={`text-[10px] font-semibold tabular-nums rounded-full px-1.5 py-0.5 min-w-[20px] text-center ${active === item.key ? 'bg-amber/20 text-amber' : 'bg-white/5 text-muted'}`}>{item.count}</span>
          )}
        </button>
      ))}
    </div>
  )
}
