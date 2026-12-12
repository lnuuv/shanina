'use client'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/components/providers/theme'
import { useLocale } from '@/components/providers/locale'

export function ThemeSegment() {
  const { theme, toggle } = useTheme()
  const { dict } = useLocale()
  return (
    <div role="radiogroup" aria-label={dict.theme.label} className="grid grid-cols-2 gap-1 rounded-full border border-line-strong bg-surface p-1">
      {(['light', 'dark'] as const).map((t) => (
        <button key={t} type="button" role="radio" aria-checked={theme === t} onClick={() => theme !== t && toggle()}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold transition ${theme === t ? 'bg-ink text-bg' : 'text-ink-soft hover:bg-surface-2'}`}>
          {t === 'light' ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}{dict.theme[t]}
        </button>
      ))}
    </div>
  )
}
