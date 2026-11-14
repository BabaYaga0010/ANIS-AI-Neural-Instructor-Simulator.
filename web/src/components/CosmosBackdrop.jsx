import React from 'react'

// The user's reference backdrop — deep space blue/violet with flowing particle waves.
// Rendered as <img> + gradient overlays so the content stays readable on top.
export default function CosmosBackdrop() {
  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden="true">
      <img src="/backdrop.avif" alt="" className="absolute inset-0 w-full h-full object-cover" style={{ filter: 'brightness(0.72) saturate(1.15)' }} />
      {/* legibility vignette — darkens edges/centre behind text, keeps the cosmic glow visible */}
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 28% 22%, rgba(5,5,5,.18) 0%, rgba(5,5,5,.42) 100%), linear-gradient(180deg, rgba(5,5,5,.30) 0%, rgba(5,5,5,.10) 30%, rgba(5,5,5,.35) 100%)' }} />
    </div>
  )
}
