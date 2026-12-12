import { useId } from 'react'
import type { Visual } from '@/lib/types'

/**
 * Art-directed packshot illustration used until real product photography is uploaded.
 * Driven by products.attributes.visual = { form, tone }. Pure SVG: crisp, tiny, theme-aware ground.
 * The label carries a plain green band — it does NOT reproduce the official logo artwork.
 */
const TONES: Record<string, { body: string; shade: string; label: string; cap: string; ground: string }> = {
  cream: { body: '#FFFDF7', shade: '#E9DFC9', label: '#005C28', cap: '#005C28', ground: '#F1E8D3' },
  sky: { body: '#FBFDFF', shade: '#DCE7EE', label: '#24618F', cap: '#1F4F75', ground: '#E3ECF1' },
  green: { body: '#FFFDF7', shade: '#E2E8D8', label: '#005C28', cap: '#023A1A', ground: '#E2ECDF' },
  honey: { body: '#FFF8E8', shade: '#EAD7AE', label: '#A87A2C', cap: '#7F5B1F', ground: '#F4E6C6' },
  olive: { body: '#FBF8EA', shade: '#DED8B4', label: '#5D6B2A', cap: '#3F4A1B', ground: '#E8E5CB' },
}

export function ProductVisual({ visual, label, className, size = 'card' }: { visual: Visual; label?: string; className?: string; size?: 'card' | 'hero' | 'thumb' }) {
  const id = useId().replace(/:/g, '')
  const form = visual?.form ?? 'bottle'
  const t = TONES[visual?.tone ?? 'cream'] ?? TONES.cream
  const showText = size !== 'thumb'

  return (
    <svg viewBox="0 0 400 400" className={className} role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true} preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id={`g${id}`} cx="50%" cy="38%" r="70%">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="1" stopColor={t.ground} stopOpacity="1" />
        </radialGradient>
        <linearGradient id={`b${id}`} x1="0" x2="1">
          <stop offset="0" stopColor={t.shade} />
          <stop offset="0.22" stopColor={t.body} />
          <stop offset="0.62" stopColor={t.body} />
          <stop offset="1" stopColor={t.shade} />
        </linearGradient>
        <linearGradient id={`s${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.18" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        <filter id={`f${id}`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="10" /></filter>
      </defs>
      <rect width="400" height="400" fill={`url(#g${id})`} />
      {/* soft contact shadow */}
      <ellipse cx="200" cy="338" rx={form === 'block' ? 120 : form === 'tub' ? 112 : 78} ry="14" fill="#1b2b20" opacity="0.18" filter={`url(#f${id})`} />

      {form === 'bottle' && (
        <g>
          <path d="M172 70h56v22c0 10 8 18 14 30 9 17 18 34 18 58v136c0 14-11 24-24 24h-72c-13 0-24-10-24-24V180c0-24 9-41 18-58 6-12 14-20 14-30z" fill={`url(#b${id})`} stroke={t.shade} strokeWidth="2" />
          <rect x="168" y="52" width="64" height="26" rx="6" fill={t.cap} />
          <rect x="168" y="70" width="64" height="5" fill="#000" opacity="0.12" />
          <rect x="140" y="210" width="120" height="78" rx="4" fill={t.label} />
          <path d="M150 128c10-14 16-28 18-40" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity="0.7" />
        </g>
      )}
      {form === 'carton' && (
        <g>
          <path d="M140 118l26-40h68l26 40v206c0 8-6 14-14 14H154c-8 0-14-6-14-14z" fill={`url(#b${id})`} stroke={t.shade} strokeWidth="2" />
          <path d="M166 78h68l-12-18h-44z" fill={t.shade} />
          <rect x="190" y="52" width="20" height="14" rx="3" fill={t.cap} />
          <path d="M140 118h120" stroke={t.shade} strokeWidth="2" />
          <rect x="140" y="196" width="120" height="86" fill={t.label} />
        </g>
      )}
      {form === 'tub' && (
        <g>
          <path d="M104 150h192l-14 170c-1 10-9 18-19 18H137c-10 0-18-8-19-18z" fill={`url(#b${id})`} stroke={t.shade} strokeWidth="2" />
          <rect x="96" y="132" width="208" height="26" rx="8" fill={t.cap} />
          <path d="M112 200h176l-6 70H118z" fill={t.label} />
        </g>
      )}
      {form === 'jar' && (
        <g>
          <rect x="130" y="112" width="140" height="34" rx="8" fill={t.cap} />
          <path d="M138 146h124c12 0 20 10 20 22v146c0 14-10 24-24 24H142c-14 0-24-10-24-24V168c0-12 8-22 20-22z" fill={`url(#b${id})`} stroke={t.shade} strokeWidth="2" />
          <rect x="118" y="204" width="164" height="80" fill={t.label} />
          <path d="M136 172v24" stroke="#fff" strokeWidth="7" strokeLinecap="round" opacity="0.7" />
        </g>
      )}
      {form === 'block' && (
        <g>
          <path d="M90 214l110-50 110 50-110 52z" fill={t.body} stroke={t.shade} strokeWidth="2" />
          <path d="M90 214v74l110 52v-74z" fill={t.shade} />
          <path d="M310 214v74l-110 52v-74z" fill={`url(#b${id})`} stroke={t.shade} strokeWidth="2" />
          <path d="M200 266v74" stroke={t.shade} strokeWidth="2" />
          <path d="M226 254l84-38v40l-84 38z" fill={t.label} opacity="0.95" />
        </g>
      )}

      {showText && (
        <g fill="#fff" fontFamily="var(--font-instrument), system-ui, sans-serif" textAnchor="middle" fontWeight="700">
          {form === 'bottle' && <><text x="200" y="244" fontSize="11.5" letterSpacing="1.4">MARJ ALHAMAM</text><text x="200" y="266" fontSize="9" letterSpacing="3" opacity="0.85">DAIRY</text></>}
          {form === 'carton' && <><text x="200" y="234" fontSize="11.5" letterSpacing="1.4">MARJ ALHAMAM</text><text x="200" y="256" fontSize="9" letterSpacing="3" opacity="0.85">DAIRY</text></>}
          {form === 'tub' && <><text x="200" y="232" fontSize="11.5" letterSpacing="1.4">MARJ ALHAMAM</text><text x="200" y="252" fontSize="9" letterSpacing="3" opacity="0.85">DAIRY</text></>}
          {form === 'jar' && <><text x="200" y="240" fontSize="11.5" letterSpacing="1.4">MARJ ALHAMAM</text><text x="200" y="262" fontSize="9" letterSpacing="3" opacity="0.85">DAIRY</text></>}
        </g>
      )}
      <rect width="400" height="400" fill={`url(#s${id})`} opacity="0.25" />
    </svg>
  )
}
