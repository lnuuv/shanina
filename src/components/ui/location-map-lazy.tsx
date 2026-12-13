'use client'
import dynamic from 'next/dynamic'

/**
 * The interactive map card (and framer-motion, which only it uses) loads after the page has drawn, so the About
 * page opens without waiting for it. The placeholder has the card's resting size and colour, so nothing shifts.
 */
export const LocationMap = dynamic(() => import('./expand-map').then((m) => m.LocationMap), {
  ssr: false,
  loading: () => <div aria-hidden className="h-[140px] w-[240px] max-w-full rounded-2xl border border-white/25 bg-[#075E35]" />,
})
