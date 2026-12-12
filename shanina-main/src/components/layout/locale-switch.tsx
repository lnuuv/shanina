'use client'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useLocale } from '@/components/providers/locale'
import { otherLocale } from '@/lib/i18n/config'

/** Same page in the other language (keeps the query string). */
export function useAlternatePath() {
  const pathname = usePathname() || '/'
  const search = useSearchParams()
  const { locale } = useLocale()
  const target = otherLocale(locale)
  const rest = pathname.replace(/^\/(ar|en)(?=\/|$)/, '')
  const qs = search?.toString()
  return `/${target}${rest}${qs ? `?${qs}` : ''}`
}

export function LocaleSwitch({ className = '', full = false }: { className?: string; full?: boolean }) {
  const { dict, locale } = useLocale()
  const to = useAlternatePath()
  const target = otherLocale(locale)
  return (
    <Link href={to} hrefLang={target} className={`${full ? 'btn btn-secondary' : 'icon-btn text-sm font-semibold'} ${className}`} title={dict.meta.switchToLabel} prefetch={false}>
      {full
        ? <span lang={target}>{dict.meta.switchTo}</span>
        : <><span aria-hidden lang={target}>{locale === 'ar' ? 'EN' : 'ع'}</span><span className="sr-only">{dict.meta.switchToLabel}</span></>}
    </Link>
  )
}
