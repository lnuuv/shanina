'use client'
import Link from 'next/link'
import { useLocale } from '@/components/providers/locale'
import { href } from '@/lib/i18n/config'

export default function NotFound() {
  const { locale, dict } = useLocale()
  return (
    <div className="container-x grid min-h-[60dvh] place-items-center py-20 text-center">
      <div className="max-w-lg">
        <p aria-hidden className="num font-display text-[length:var(--text-display-xl)] leading-none text-brand/60">404</p>
        <h1 className="mt-4 font-display text-[length:var(--text-display-sm)]">{dict.states.notFound}</h1>
        <p className="mt-3 text-ink-soft">{dict.states.notFoundHint}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href={href(locale, '/')} className="btn btn-primary">{dict.nav.home}</Link>
          <Link href={href(locale, '/shop')} className="btn btn-secondary">{dict.nav.shop}</Link>
        </div>
      </div>
    </div>
  )
}
