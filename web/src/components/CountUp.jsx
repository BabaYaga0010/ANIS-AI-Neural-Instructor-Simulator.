import React, { useEffect, useRef, useState } from 'react'

export default function CountUp({ value, duration = 1100, decimals = 0, suffix = '' }) {
  const [display, setDisplay] = useState(0)
  const raf = useRef()
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) { setDisplay(value); return }
    const start = performance.now()
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(2, -10 * p)
      setDisplay(p >= 1 ? value : value * eased)
      if (p < 1) raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [value, duration])
  return <span className="tabular-nums">{display.toFixed(decimals)}{suffix}</span>
}
