'use client'
import dynamic from 'next/dynamic'
import { Component, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useMediaQuery } from '@/lib/client-hooks'
import { useTheme } from '@/components/providers/theme'
import { markSceneReady } from '@/lib/boot'

const loadScene = () => import('./scene')
const HeroScene = dynamic(loadScene, { ssr: false })

function webglAvailable() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

// Probed once per page load (creating GL contexts is not free). Without WebGL the stage stays empty.
let sceneCapable: boolean | null = null
function canRenderScene() {
  if (sceneCapable === null) sceneCapable = webglAvailable()
  return sceneCapable
}

// The scene chunk (three.js) starts downloading when the page has loaded, and the canvas mounts once the
// main thread is idle, so it never competes with the headline paint or hydration.
let settled = false
const settledListeners = new Set<() => void>()
function subscribeSettled(cb: () => void) {
  settledListeners.add(cb)
  if (!settled && settledListeners.size === 1) {
    const done = () => { settled = true; settledListeners.forEach((l) => l()) }
    if (canRenderScene()) void loadScene().then(done, done)
    else done()
  }
  return () => { settledListeners.delete(cb) }
}
const isSettled = () => settled
// Capability is unknown on the server and during hydration, so both start in the "loading" state.
const subscribeNoop = () => () => {}

/** A failed WebGL context or shader compile must never take the page down: the stage just stays empty. */
class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

/**
 * The real-time 3D scene only (no illustrated stand-in). Until its first frame is drawn the stage shows a
 * quiet loading indicator. It feeds the scene with pointer + scroll progress, and rendering stops when the
 * hero is off-screen or the tab is hidden.
 */
export function HeroStage({ label, sectionId }: { label: string; sectionId: string }) {
  const { theme } = useTheme()
  const progress = useRef(0)
  const pointer = useRef({ x: 0, y: 0 })
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [active, setActive] = useState(true)
  const mobile = useMediaQuery('(max-width: 767px)')
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const pageSettled = useSyncExternalStore(subscribeSettled, isSettled, () => false)
  const capable = useSyncExternalStore(subscribeNoop, canRenderScene, () => true)
  const showScene = pageSettled && capable && !failed
  const loading = capable && !failed && !ready
  // the opening splash waits for this: the scene is drawn (or can never be) before the site is shown
  useEffect(() => { if (!loading) markSceneReady() }, [loading])

  useEffect(() => {
    const section = document.getElementById(sectionId)
    if (!section) return
    const onScroll = () => {
      const r = section.getBoundingClientRect()
      progress.current = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height)))
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      pointer.current = { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 }
    }
    const io = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting && !document.hidden), { threshold: 0 })
    io.observe(section)
    const onVis = () => setActive(!document.hidden && section.getBoundingClientRect().bottom > 0)
    // Leaving the home page: stop drawing the scene at once so the device is free for the page change
    // (nothing is lost, the page is going away). Resumes if the click did not navigate after all.
    let resume = 0
    const onLinkClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || a.target === '_blank' || a.origin !== location.origin || a.pathname === location.pathname) return
      setActive(false)
      window.clearTimeout(resume)
      resume = window.setTimeout(() => setActive(!document.hidden && section.getBoundingClientRect().bottom > 0), 2500)
    }
    document.addEventListener('click', onLinkClick, true)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('visibilitychange', onVis)
    return () => {
      io.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('visibilitychange', onVis)
      document.removeEventListener('click', onLinkClick, true)
      window.clearTimeout(resume)
    }
  }, [sectionId])

  return (
    <div className="relative h-full w-full" role="img" aria-label={label} aria-busy={loading}>
      <div
        aria-hidden
        data-hero-loading={loading ? '' : undefined}
        className={`pointer-events-none absolute inset-0 grid place-items-center transition-opacity duration-500 ${loading ? 'opacity-100' : 'opacity-0'}`}
      >
        <span className="block size-10 rounded-full border-2 border-brand/15 border-t-brand/60 animate-spin motion-reduce:animate-none" />
      </div>
      {showScene && (
        <div className={`absolute inset-0 transition-opacity duration-1000 ease-[var(--ease-out-soft)] ${ready ? 'opacity-100' : 'opacity-0'}`}>
          <SceneBoundary onError={() => setFailed(true)}>
            <HeroScene theme={theme} mobile={mobile} reducedMotion={reduced} progress={progress} pointer={pointer} active={active} onReady={() => setReady(true)} />
          </SceneBoundary>
        </div>
      )}
    </div>
  )
}
