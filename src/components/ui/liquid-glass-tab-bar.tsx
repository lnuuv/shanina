"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

/**
 * Liquid Glass bars — data-driven, responsive, theme-aware.
 *  - LiquidGlassTabBar: the primary navigation. The glass lens springs to the active item; when you pick a
 *    destination it travels across every item in between (they light up as it passes) and the page opens
 *    when it lands.
 *  - LiquidGlassActions: the same pill for the header's utility buttons (search, language, theme, account, cart);
 *    the lens follows the pointer / keyboard focus.
 * Colours come from the site's CSS variables so light and dark themes follow automatically.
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

// damped spring, ~14% overshoot, peak at 0.33 s (same curve as the original lens)
const Z = 0.53
const WN = 11.1
const WD = WN * Math.sqrt(1 - Z * Z)
const K = Z / Math.sqrt(1 - Z * Z)
const spring = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-Z * WN * t) * (Math.cos(WD * t) + K * Math.sin(WD * t)))

type Box = { x: number; w: number }

/** Measures items, owns the lens position and animates it with the spring. */
function useGlassLens() {
  const root = React.useRef<HTMLElement>(null)
  const lens = React.useRef<HTMLSpanElement>(null)
  const cur = React.useRef<Box | null>(null)
  const raf = React.useRef(0)

  const paint = (b: Box) => {
    const el = lens.current
    if (!el) return
    el.style.width = `${b.w}px`
    el.style.transform = `translate3d(${b.x}px,0,0)`
  }
  const boxOf = (key: string | null): Box | null => {
    const ul = root.current
    if (!ul || !key) return null
    const li = ul.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)
    if (!li) return null
    const a = ul.getBoundingClientRect()
    const b = li.getBoundingClientRect()
    return { x: b.left - a.left, w: b.width }
  }
  const light = (x: number, on: boolean) => {
    root.current?.querySelectorAll<HTMLElement>("[data-key]").forEach((li) => {
      const r = li.getBoundingClientRect()
      const a = root.current!.getBoundingClientRect()
      const inside = on && x >= r.left - a.left && x < r.left - a.left + r.width
      if (inside) li.setAttribute("data-lit", "")
      else li.removeAttribute("data-lit")
    })
    if (on) root.current?.setAttribute("data-travel", "")
    else root.current?.removeAttribute("data-travel")
  }

  /** Glide the lens to an item. `scale` > 1 slows the spring (long trips); `onPeak` fires once it has arrived. */
  const glide = (key: string | null, animate: boolean, scale = 1, onPeak?: () => void, passing = false) => {
    const el = lens.current
    cancelAnimationFrame(raf.current)
    if (!el) return
    const to = boxOf(key)
    if (!to) {
      el.dataset.on = "false"
      cur.current = null
      light(0, false)
      onPeak?.()
      return
    }
    el.dataset.on = "true"
    const from = cur.current
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (!from || reduce || !animate) {
      cur.current = to
      paint(to)
      light(0, false)
      onPeak?.()
      return
    }
    const t0 = performance.now()
    let fired = false
    const tick = (now: number) => {
      const t = (now - t0) / 1000 / scale
      const p = t > 1.2 ? 1 : spring(t)
      const b = { x: from.x + (to.x - from.x) * p, w: from.w + (to.w - from.w) * p }
      cur.current = b
      paint(b)
      if (passing) light(b.x + b.w / 2, true)
      if (!fired && t >= 0.34) { fired = true; onPeak?.() }
      if (p !== 1) raf.current = requestAnimationFrame(tick)
      else light(0, false)
    }
    raf.current = requestAnimationFrame(tick)
  }

  React.useEffect(() => () => cancelAnimationFrame(raf.current), [])
  return { root, lens, glide }
}

export interface LiquidGlassTabBarProps {
  items: GlassTabItem[]
  ariaLabel: string
  /** "dock": floating bar for phones (label on the active item only) and tablets (a label on every item).
   *  "header": inline bar for desktop headers, a label on every item. */
  variant?: "dock" | "header"
  className?: string
}

export function LiquidGlassTabBar({ items, ariaLabel, variant = "dock", className = "" }: LiquidGlassTabBarProps) {
  const router = useRouter()
  const { root, lens, glide } = useGlassLens()
  const activeKey = items.find((i) => i.active)?.key ?? null
  const travelling = React.useRef(false)

  // follow the active item (route changes, including back/forward)
  React.useEffect(() => {
    if (travelling.current) { travelling.current = false; return }
    glide(activeKey, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey])

  // re-measure on resize / font load / label changes without animating
  React.useEffect(() => {
    const ul = root.current
    if (!ul) return
    const ro = new ResizeObserver(() => glide(activeKey, false))
    ro.observe(ul)
    ul.querySelectorAll("li").forEach((li) => ro.observe(li))
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey, items.length])

  const go = (e: React.MouseEvent, it: GlassTabItem) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || it.active) return
    e.preventDefault()
    const from = items.findIndex((x) => x.key === activeKey)
    const to = items.findIndex((x) => x.key === it.key)
    const steps = Math.max(1, from < 0 ? 1 : Math.abs(to - from))
    // The page starts loading at once (it is usually prefetched, so it opens immediately) while the lens
    // crosses every item in between, slower the further it goes. `travelling` stops the route change from
    // restarting the glide when the new page arrives mid-way.
    travelling.current = true
    router.push(it.href)
    glide(it.key, true, 1 + 0.45 * (steps - 1), undefined, true)
  }

  return (
    <nav aria-label={ariaLabel} className={`lgt lgt-${variant} ${className}`}>
      <ul ref={root as React.RefObject<HTMLUListElement>} className="lgt-list">
        <span ref={lens} aria-hidden data-on="false" className="lgt-lens"><i className="lgt-lens-sheen" /></span>
        {items.map((it) => {
          const { key, href, label, icon: Icon, active, badge, hint } = it
          return (
            <li key={key} data-key={key} className="lgt-li" data-active={active || undefined}>
              <Link href={href} aria-current={active ? "page" : undefined} className="lgt-item" title={label} onClick={(e) => go(e, it)}>
                <span className="lgt-ic">
                  <Icon size={variant === "dock" ? 22 : 20} strokeWidth={active ? 2.2 : 1.8} aria-hidden />
                  {!!badge && badge > 0 && <span aria-hidden className="lgt-badge num">{badge > 99 ? "99+" : badge}</span>}
                </span>
                <span className="lgt-lbl">{label}</span>
                {(hint || (!!badge && badge > 0)) && <span className="sr-only">{hint ?? `(${badge})`}</span>}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export interface GlassAction {
  key: string
  node: React.ReactNode
  /** Rests under the lens while true (e.g. the account page). */
  active?: boolean
}

/** The glass pill for utility buttons. The lens glides to whichever button is hovered, focused or pressed. */
export function LiquidGlassActions({ actions, ariaLabel, className = "" }: { actions: GlassAction[]; ariaLabel: string; className?: string }) {
  const { root, lens, glide } = useGlassLens()
  const activeKey = actions.find((a) => a.active)?.key ?? null
  const rest = React.useRef<string | null>(activeKey)
  React.useEffect(() => {
    rest.current = activeKey
    glide(activeKey, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey])
  React.useEffect(() => {
    const el = root.current
    if (!el) return
    const ro = new ResizeObserver(() => glide(rest.current, false))
    ro.observe(el)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const keyOf = (t: EventTarget | null) => (t as HTMLElement | null)?.closest<HTMLElement>("[data-key]")?.dataset.key ?? null
  return (
    <div role="group" aria-label={ariaLabel} className={`lgt lgt-header lgt-actions ${className}`}>
      <div
        ref={root as React.RefObject<HTMLDivElement>}
        className="lgt-list"
        onPointerOver={(e) => { if (e.pointerType !== "touch") { const k = keyOf(e.target); if (k) glide(k, true) } }}
        onPointerDown={(e) => { const k = keyOf(e.target); if (k) glide(k, true) }}
        onFocus={(e) => { const k = keyOf(e.target); if (k && e.target.matches(":focus-visible")) glide(k, true) }}
        onPointerLeave={() => glide(rest.current, true)}
        onBlur={() => glide(rest.current, true)}
      >
        <span ref={lens} aria-hidden data-on="false" className="lgt-lens"><i className="lgt-lens-sheen" /></span>
        {actions.map((a) => (
          <div key={a.key} data-key={a.key} className="lgt-li lgt-act" data-active={a.active || undefined}>{a.node}</div>
        ))}
      </div>
    </div>
  )
}

export default LiquidGlassTabBar
