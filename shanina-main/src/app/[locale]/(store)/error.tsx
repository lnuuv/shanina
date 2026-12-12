'use client'
import { useEffect } from 'react'
import { RotateCcw } from 'lucide-react'
import { useLocale } from '@/components/providers/locale'

export default function StoreError({ error, retry }: { error: unknown; retry: () => void }) {
  const { dict } = useLocale()
  useEffect(() => { console.error(error) }, [error])
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined
  return (
    <div className="container-x grid min-h-[60dvh] place-items-center py-20 text-center" role="alert">
      <div className="max-w-lg">
        <h1 className="font-display text-[length:var(--text-display-sm)]">{dict.states.error}</h1>
        <p className="mt-3 text-ink-soft">{dict.states.errorHint}</p>
        {digest && <p className="num mt-2 text-xs text-muted">#{digest}</p>}
        <button type="button" className="btn btn-primary mt-8" onClick={() => retry()}>
          <RotateCcw size={16} aria-hidden /> {dict.actions.retry}
        </button>
      </div>
    </div>
  )
}
