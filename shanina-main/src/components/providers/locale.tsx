'use client'
import { createContext, useContext } from 'react'
import type { Dictionary } from '@/lib/i18n'
import type { Locale } from '@/lib/i18n/config'
import type { CurrencySettings } from '@/lib/format'

type Ctx = { locale: Locale; dict: Dictionary; currency: CurrencySettings }
const LocaleContext = createContext<Ctx | null>(null)

export function LocaleProvider({ value, children }: { value: Ctx; children: React.ReactNode }) {
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

export function useLocale() {
  const v = useContext(LocaleContext)
  if (!v) throw new Error('useLocale outside LocaleProvider')
  return v
}
