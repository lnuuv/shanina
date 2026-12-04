'use client'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/components/providers/theme'
import { useLocale } from '@/components/providers/locale'

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggle } = useTheme()
  const { dict } = useLocale()
  const dark = theme === 'dark'
  return (
    <button type="button" onClick={toggle} className={`icon-btn ${className}`} aria-label={dark ? dict.theme.toLight : dict.theme.toDark} title={dark ? dict.theme.toLight : dict.theme.toDark}>
      <span className="relative block h-5 w-5">
        <Sun size={20} aria-hidden className={`absolute inset-0 transition-all duration-500 ease-[var(--ease-out-soft)] ${dark ? 'rotate-90 scale-50 opacity-0' : 'rotate-0 scale-100 opacity-100'}`} />
        <Moon size={20} aria-hidden className={`absolute inset-0 transition-all duration-500 ease-[var(--ease-out-soft)] ${dark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-50 opacity-0'}`} />
      </span>
    </button>
  )
}
