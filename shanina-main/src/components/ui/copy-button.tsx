'use client'
import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { useLocale } from '@/components/providers/locale'

export function CopyButton({ value }: { value: string }) {
  const { dict } = useLocale()
  const [done, setDone] = useState(false)
  return (
    <button type="button" className="btn btn-secondary" onClick={async () => {
      try { await navigator.clipboard.writeText(value); setDone(true); window.setTimeout(() => setDone(false), 1500) } catch { /* clipboard blocked */ }
    }}>
      {done ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
      <span aria-live="polite">{done ? dict.actions.copied : dict.actions.copy}</span>
    </button>
  )
}
