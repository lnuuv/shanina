'use client'
import { useEffect, useRef } from 'react'

/**
 * Fades/rises content into view once. Progressive enhancement: the server HTML is fully visible;
 * after hydration, only elements still below the fold are hidden (data-reveal="pending") and then
 * shown when they scroll in. Nothing is hidden with reduced motion or without JavaScript.
 */
export function Reveal({ children, delay = 0, className, as = 'div', y = 20 }: { children: React.ReactNode; delay?: number; className?: string; as?: 'div' | 'section' | 'li'; y?: number }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (el.getBoundingClientRect().top < window.innerHeight * 0.88) return // already visible: never hide what the reader sees
    el.style.setProperty('--reveal-delay', `${Math.round(delay * 1000)}ms`)
    el.style.setProperty('--reveal-y', `${y}px`)
    el.dataset.reveal = 'pending'
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      el.dataset.reveal = 'shown'
      io.disconnect()
    }, { rootMargin: '0px 0px -12% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [delay, y])
  const Tag = as as 'div' // all three are plain block elements
  return <Tag ref={ref as React.RefObject<HTMLDivElement | null>} className={className}>{children}</Tag>
}
