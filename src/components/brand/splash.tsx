'use client'
import { useLayoutEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import dynamic from 'next/dynamic'
import { onSceneReady, sceneIsReady } from '@/lib/boot'
import { useLocale } from '@/components/providers/locale'

// The reveal (WebGL shader + the vector logo) is its own chunk, fetched only for a visitor who sees the intro.
const SplashReveal = dynamic(() => import('./splash-reveal').then((m) => m.SplashReveal), { ssr: false })

const FLAG = 'alh-splash'
/** Runs while the HTML is parsed, so a visitor who already saw the intro this session never sees it flash.
 * 'on' locks scrolling while the intro plays; 'off' hides it. Without JavaScript neither is set: the intro is
 * hidden by a noscript style and the page scrolls. */
export const splashInitScript = `try{document.documentElement.dataset.splash=sessionStorage.getItem('${FLAG}')?'off':'on'}catch(e){document.documentElement.dataset.splash='off'}`

function seenThisSession() {
  try { return !!sessionStorage.getItem(FLAG) } catch { return true }
}

/**
 * Opening screen: the logo is revealed through moving glass and then rests as the plain logo, while the page
 * (including the home page's 3D milk scene) loads underneath. The site opens only when the logo has had its
 * moment AND the scene is drawn, so nothing is still loading when it appears. Once per browser session.
 */
export function Splash() {
  const { locale, dict } = useLocale()
  const pathname = usePathname()
  const [phase, setPhase] = useState<'play' | 'out' | 'done'>('play')
  // The reveal is mounted only once this visit is known to play the intro (so returning visitors never download it).
  const [reveal, setReveal] = useState(false)

  // Before paint, so a remounted page never flashes the intro for a frame.
  useLayoutEffect(() => {
    const root = document.documentElement
    // Already seen this session. Checked in sessionStorage, not on <html>: when React rebuilds <html> (switching
    // language) the attribute is gone, and the intro must neither replay nor lock the page.
    if (seenThisSession()) {
      root.dataset.splash = 'off'
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPhase('done')
      return
    }
    root.dataset.splash = 'on'
    setReveal(true)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const hasScene = pathname === `/${locale}`
    let minDone = false, sceneDone = !hasScene || sceneIsReady(), closed = false
    const finish = () => {
      if (closed) return
      closed = true
      setPhase('out')
      window.setTimeout(() => {
        try { sessionStorage.setItem(FLAG, '1') } catch {}
        root.dataset.splash = 'off'
        setPhase('done')
      }, 700)
    }
    const check = () => { if (minDone && sceneDone) finish() }
    const t1 = window.setTimeout(() => { minDone = true; check() }, reduced ? 900 : 4000)
    const t2 = window.setTimeout(finish, 16000) // never keep a visitor out of the site
    const off = onSceneReady(() => { sceneDone = true; check() })
    check()
    return () => {
      window.clearTimeout(t1); window.clearTimeout(t2); off()
      // removed before it finished (left the store): never leave the page locked
      if (!closed && root.dataset.splash === 'on') delete root.dataset.splash
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (phase === 'done') return null
  return (
    <div role="status" aria-live="polite" aria-label={dict.splash.loading}
      className={`splash fixed inset-0 z-[var(--z-splash,200)] bg-[#025E2A] transition-opacity duration-700 ease-[var(--ease-out-soft)] ${phase === 'out' ? 'pointer-events-none opacity-0' : 'opacity-100'}`}>
      {reveal && <SplashReveal label={dict.splash.loading} />}
    </div>
  )
}
