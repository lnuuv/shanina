"use client"

import * as React from "react"
import Link from "next/link"

/**
 * Liquid Glass tab bar — data-driven, responsive, theme-aware.
 * Keeps the character of the supplied component (a brand pill with a clear glass lens that springs to the
 * active item with a little overshoot, rim highlights, a glowing active icon), but items are real links
 * generated from data, the lens is measured from the DOM (any number of items, LTR or RTL) and every colour
 * comes from the site's CSS variables so light and dark themes follow automatically.
 */
export interface GlassTabItem {
  key: string
  href: string
  label: string
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; "aria-hidden"?: boolean; className?: string }>
  active: boolean
  /** Small counter on the icon (the cart). */
  badge?: number
  /** Extra text for screen readers, e.g. "3 items". */
  hint?: string
}

export interface LiquidGlassTabBarProps {
  items: GlassTabItem[]
  ariaLabel: string
  /** "dock": compact floating bar for phones, labels only on the active item.
   *  "header": inline bar for desktop headers, label on the active item and (xl+) on every item. */
  variant?: "dock" | "header"
  className?: string
}

// damped spring, ~14% overshoot, peak at 0.33 s (same curve as the original lens)
const Z = 0.53
const WN = 11.1
const WD = WN * Math.sqrt(1 - Z * Z)
const K = Z / Math.sqrt(1 - Z * Z)
const spring = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-Z * WN * t) * (Math.cos(WD * t) + K * Math.sin(WD * t)))

type Box = { x: number; w: number }

export function LiquidGlassTabBar({ items, ariaLabel, variant = "dock", className = "" }: LiquidGlassTabBarProps) {
  const root = React.useRef<HTMLUListElement>(null)
  const lens = React.useRef<HTMLSpanElement>(null)
  const cur = React.useRef<Box | null>(null)
  const raf = React.useRef(0)
  const activeKey = items.find((i) => i.active)?.key ?? null

  const paint = React.useCallback((b: Box) => {
    const el = lens.current
    if (!el) return
    el.style.width = `${b.w}px`
    el.style.transform = `translate3d(${b.x}px,0,0)`
  }, [])

  // Where the lens should sit: the active item's box, relative to the list (works in RTL too).
  const target = React.useCallback((): Box | null => {
    const ul = root.current
    if (!ul || !activeKey) return null
    const li = ul.querySelector<HTMLElement>(`[data-key="${CSS.escape(activeKey)}"]`)
    if (!li) return null
    const a = ul.getBoundingClientRect()
    const b = li.getBoundingClientRect()
    return { x: b.left - a.left, w: b.width }
  }, [activeKey])

  const move = React.useCallback((animate: boolean) => {
    const to = target()
    const el = lens.current
    if (!el) return
    cancelAnimationFrame(raf.current)
    if (!to) {
      el.dataset.on = "false"
      cur.current = null
      return
    }
    const from = cur.current
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    el.dataset.on = "true"
    if (!from || reduce || !animate) {
      cur.current = to
      paint(to)
      return
    }
    // spring from wherever the lens is now, so a click mid-move retargets smoothly
    const t0 = performance.now()
    const tick = (now: number) => {
      const t = (now - t0) / 1000
      const p = t > 1.2 ? 1 : spring(t)
      const b = { x: from.x + (to.x - from.x) * p, w: from.w + (to.w - from.w) * p }
      cur.current = b
      paint(b)
      if (p !== 1) raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
  }, [paint, target])

  // follow the active item
  React.useEffect(() => {
    move(true)
    return () => cancelAnimationFrame(raf.current)
  }, [move])

  // re-measure on resize / font load / label changes without animating
  React.useEffect(() => {
    const ul = root.current
    if (!ul) return
    const ro = new ResizeObserver(() => move(false))
    ro.observe(ul)
    ul.querySelectorAll("li").forEach((li) => ro.observe(li))
    return () => ro.disconnect()
  }, [move, items.length])

  return (
    <nav aria-label={ariaLabel} className={`lgt lgt-${variant} ${className}`}>
      <ul ref={root} className="lgt-list">
        <span ref={lens} aria-hidden data-on="false" className="lgt-lens"><i className="lgt-lens-sheen" /></span>
        {items.map(({ key, href, label, icon: Icon, active, badge, hint }) => (
          <li key={key} data-key={key} className="lgt-li" data-active={active || undefined}>
            <Link href={href} aria-current={active ? "page" : undefined} className="lgt-item" title={label}>
              <span className="lgt-ic">
                <Icon size={variant === "dock" ? 22 : 20} strokeWidth={active ? 2.2 : 1.8} aria-hidden />
                {!!badge && badge > 0 && <span aria-hidden className="lgt-badge num">{badge > 99 ? "99+" : badge}</span>}
              </span>
              <span className="lgt-lbl">{label}</span>
              {(hint || (!!badge && badge > 0)) && <span className="sr-only">{hint ?? `(${badge})`}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export default LiquidGlassTabBar
