'use client'
import { useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { X } from 'lucide-react'
import { useLocale } from '@/components/providers/locale'
import { href } from '@/lib/i18n/config'
import type { Announcement } from '@/lib/types'

const DISMISS_KEY = 'mad-announce-dismissed'
let dismissedInMemory: string | null = null // when localStorage is unavailable (private mode)
const dismissListeners = new Set<() => void>()
function readDismissed() {
  try { return localStorage.getItem(DISMISS_KEY) ?? dismissedInMemory } catch { return dismissedInMemory }
}
function subscribeDismissed(cb: () => void) {
  dismissListeners.add(cb)
  const onStorage = (e: StorageEvent) => { if (e.key === DISMISS_KEY) cb() }
  window.addEventListener('storage', onStorage)
  return () => { dismissListeners.delete(cb); window.removeEventListener('storage', onStorage) }
}
function dismiss(signature: string) {
  dismissedInMemory = signature
  try { localStorage.setItem(DISMISS_KEY, signature) } catch { /* private mode */ }
  dismissListeners.forEach((l) => l())
}

/** Editable in Dashboard → Settings. Dismissal is remembered until the messages change. */
export function AnnouncementBar({ items }: { items: Announcement[] }) {
  const { locale, dict } = useLocale()
  const list = items.filter((a) => a.active && (a.text_ar || a.text_en))
  const signature = list.map((a) => `${a.id}:${a.text_en}:${a.text_ar}`).join('|')
  // Rendered on the server (no layout shift for new visitors); hidden after hydration only if dismissed.
  const hidden = useSyncExternalStore(subscribeDismissed, readDismissed, () => null) === signature
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (hidden || list.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = window.setInterval(() => setIndex((i) => (i + 1) % list.length), 5200)
    return () => window.clearInterval(t)
  }, [hidden, list.length])

  if (hidden || list.length === 0) return null
  const a = list[index % list.length]
  const text = (locale === 'ar' ? a.text_ar : a.text_en) || a.text_en || a.text_ar
  const inner = <span key={a.id} className="inline-block animate-[fade_0.6s_var(--ease-out-soft)]">{text}</span>

  return (
    <div role="region" aria-label={dict.announcement.label} className="relative z-[var(--z-header)] bg-green-950 text-cream-100 dark:bg-[#0f2519]">
      <div className="container-x flex min-h-9 items-center justify-center gap-3 py-1.5 text-center text-[0.8rem] font-medium tracking-wide">
        <span aria-live="polite">{a.href ? <Link href={href(locale, a.href)} className="link-underline">{inner}</Link> : inner}</span>
        <button type="button" onClick={() => dismiss(signature)}
          className="absolute end-2 grid h-8 w-8 place-items-center rounded-full opacity-70 transition before:absolute before:-inset-1.5 before:content-[''] hover:bg-white/10 hover:opacity-100" aria-label={dict.announcement.dismiss}>
          <X size={15} aria-hidden />
        </button>
      </div>
    </div>
  )
}
