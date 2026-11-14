// Virtual Teacher — brand mark (speech bubble + audio wave). Source of truth = this file.
// colors: bubble #EBA055 (deeper peach from brand sheet), bars #0C0C0E on dark sheets.
export default function VTMark({ size = 96, bubble = 'var(--vt-bubble)', bars = 'var(--vt-bars)', className = '', animated = false }) {
  const barCls = (i) => (animated ? `vt-bar vt-bar-${i}` : undefined)
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Virtual Teacher" className={className}>
      {/* bubble */}
      <rect x="7" y="10" width="86" height="57" rx="26" fill={bubble} className={animated ? 'vt-bubble' : undefined} />
      {/* tail — down-left, like the brand sheet */}
      <path d="M27 63 L17 83 L40 67 Z" fill={bubble} className={animated ? 'vt-tail' : undefined} />
      {/* wave bars: dot · tall · medium · dot · dot  (bar 2 tallest) */}
      <rect className={barCls(1)} x="27.5" y="42.5" width="5.6" height="12.5" rx="2.8" fill={bars} />
      <rect className={barCls(2)} x="38.5" y="30.5" width="6" height="36"  rx="3"   fill={bars} />
      <rect className={barCls(3)} x="50"   y="37"   width="5.6" height="19"  rx="2.8" fill={bars} />
      <rect className={barCls(4)} x="61"   y="44"   width="5.4" height="8"   rx="2.7" fill={bars} />
      <rect className={barCls(5)} x="71.5" y="45.5" width="4.6" height="5"   rx="2.3" fill={bars} />
    </svg>
  )
}
