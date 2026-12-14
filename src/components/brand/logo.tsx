import Image from 'next/image'
import Link from 'next/link'
import { href, type Locale } from '@/lib/i18n/config'

/** The official badge, untouched, with the bilingual wordmark set beside it. */
export function BrandMark({ locale, name, size = 44, wordmark = true, className = '' }: { locale: Locale; name: string; size?: number; wordmark?: boolean; className?: string }) {
  return (
    <Link href={href(locale)} className={`group inline-flex items-center gap-3 ${className}`} >
      {/* The badge carries the brand name; the wordmark beside it is visual only, so the name is read once. */}
      <Image src="/brand/logo-256.webp" alt={name} width={size} height={size} priority className="shrink-0 rounded-full transition-transform duration-700 ease-[var(--ease-out-soft)] group-hover:rotate-[-8deg]" />
      {wordmark && (
        <span aria-hidden className="flex flex-col leading-none">
          <span className="font-display text-[1.05rem] font-semibold tracking-tight text-ink sm:text-lg">{locale === 'ar' ? 'ألبان مرج الحمام' : 'Marj Alhamam'}</span>
          <span className="mt-1 text-[0.62rem] font-semibold uppercase tracking-[0.22em] text-muted rtl:tracking-normal rtl:text-[0.7rem]">{locale === 'ar' ? 'Marj Alhamam Dairy' : 'Dairy · Since 1987'}</span>
        </span>
      )}
    </Link>
  )
}
