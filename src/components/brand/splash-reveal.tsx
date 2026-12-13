'use client'
import { GlassReveal21st } from '@/components/ui/liquid-glass-logo-reveal'
import { LOGO_SVG } from './logo-svg'

/** The glass logo reveal of the opening screen. A separate chunk: downloaded only when the intro actually plays. */
export function SplashReveal({ label }: { label: string }) {
  return (
    <GlassReveal21st logo={LOGO_SVG} originalColors={false} logoColor="#fbf8f1" background="#025E2A" label={label}
      loop={false} tileSize={340} logoScale={0.62} finalScale={0.86} tuning={{ startZoom: 2.3, present: 1.8, glide: 1.6 }} className="h-full w-full" />
  )
}
