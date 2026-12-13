'use client'
import { Suspense } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useLocale } from '@/components/providers/locale'
import { otherLocale } from '@/lib/i18n/config'

type Props = { className?: string; full?: boolean }

/** Same page in the other language, without the query string (what a cached page knows on the server). */
function useAlternatePath() {
  const pathname = usePathname() || '/'
  const { locale } = useLocale()
  return `/${otherLocale(locale)}${pathname.replace(/^\/(ar|en)(?=\/|$)/, '')}`
}

function SwitchLink({ to, className = '', full = false }: Props & { to: string }) {
  const { dict, locale } = useLocale()
  const target = otherLocale(locale)
  return (
    <Link href={to} hrefLang={target} className={`${full ? 'btn btn-secondary' : 'icon-btn text-sm font-semibold'} ${className}`} title={dict.meta.switchToLabel} prefetch={false}>
      {full
        ? <span lang={target}>{dict.meta.switchTo}</span>
        : <><span aria-hidden lang={target}>{locale === 'ar' ? 'EN' : 'ع'}</span><span className="sr-only">{dict.meta.switchToLabel}</span></>}
    </Link>
  )
}

/** Keeps the query string (shop filters, search). Reading it needs the browser, hence the Suspense boundary. */
function WithQuery(props: Props) {
  const base = useAlternatePath()
  const { locale } = useLocale()
  const params = new URLSearchParams(useSearchParams()?.toString())
  // "next" (where login sends you back to) is a path in the current language: switch it too.
  const next = params.get('next')
  if (next) params.set('next', next.replace(/^\/(ar|en)(?=\/|$|\?)/, `/${otherLocale(locale)}`))
  const qs = params.toString()
  return <SwitchLink {...props} to={qs ? `${base}?${qs}` : base} />
}

/** Link to the same page in the other language (keeps the query string). */
export function LocaleSwitch(props: Props) {
  const base = useAlternatePath()
  return (
    <Suspense fallback={<SwitchLink {...props} to={base} />}>
      <WithQuery {...props} />
    </Suspense>
  )
}
