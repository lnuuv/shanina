'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search, X } from 'lucide-react'
import { useLocale } from '@/components/providers/locale'
import { TrackForm } from './track-form'

/** "Track another order": a small button that opens the reference + phone form. */
export function OtherOrder({ initialRef, defaultOpen, canHide }: { initialRef: string; defaultOpen: boolean; canHide: boolean }) {
  const { dict } = useLocale()
  const [open, setOpen] = useState(defaultOpen)
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn btn-secondary btn-sm" aria-expanded="false">
        <Search size={15} aria-hidden /> {dict.track.other}
      </button>
    )
  }
  if (!canHide) return <TrackForm initialRef={initialRef} />
  return (
    <section aria-labelledby="other-h" className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <h2 id="other-h" className="font-display text-2xl">{dict.track.other}</h2>
        <button type="button" onClick={() => setOpen(false)} className="btn btn-ghost btn-sm" aria-expanded="true">
          <X size={15} aria-hidden /> {dict.track.hideOther}
        </button>
      </div>
      <TrackForm initialRef={initialRef} />
    </section>
  )
}

/** Keeps open orders fresh while the page is visible (status changes appear without reloading). */
export function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter()
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible') router.refresh() }
    const id = window.setInterval(tick, seconds * 1000)
    document.addEventListener('visibilitychange', tick)
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [router, seconds])
  return null
}
