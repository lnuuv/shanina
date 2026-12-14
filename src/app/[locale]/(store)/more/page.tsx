import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ChevronRight, FileText, Info, LayoutGrid, MessageCircle, PackageSearch, ShieldCheck, User } from 'lucide-react'
import { href, isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { pageMetadata } from '@/lib/seo'
import { LocaleSwitch } from '@/components/layout/locale-switch'
import { ThemeSegment } from '@/components/layout/theme-segment'

export async function generateMetadata({ params }: PageProps<'/[locale]/more'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  return pageMetadata({ locale, title: getDictionary(locale).more.title, path: '/more', noindex: true })
}

/** Mobile "More" tab: secondary pages and preferences. */
export default async function MorePage({ params }: PageProps<'/[locale]/more'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const dict = getDictionary(locale)
  const links = [
    { href: '/categories', label: dict.nav.categories, icon: LayoutGrid },
    { href: '/track', label: dict.nav.track, icon: PackageSearch },
    { href: '/account', label: dict.nav.account, icon: User },
    { href: '/about', label: dict.nav.about, icon: Info },
    { href: '/contact', label: dict.nav.contact, icon: MessageCircle },
    { href: '/privacy', label: dict.nav.privacy, icon: ShieldCheck },
    { href: '/terms', label: dict.nav.terms, icon: FileText },
  ]
  return (
    <div className="container-x space-y-10 pb-16 pt-10">
      <h1 className="font-display text-[length:var(--text-display-md)]">{dict.more.title}</h1>
      <section>
        <h2 className="label mb-3">{dict.more.pages}</h2>
        <ul className="card divide-y divide-line overflow-hidden">
          {links.map(({ href: h, label, icon: Icon }) => (
            <li key={h}>
              <Link href={href(locale, h)} className="flex min-h-14 items-center gap-4 px-5 py-3 transition hover:bg-surface-2">
                <Icon size={20} aria-hidden className="text-brand" /><span className="flex-1 font-medium">{label}</span>
                <ChevronRight size={18} aria-hidden className="text-muted rtl:rotate-180" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="grid gap-6 sm:grid-cols-2">
        <div>
          <h2 className="label mb-3">{dict.more.language}</h2>
          <LocaleSwitch full className="w-full" />
        </div>
        <div>
          <h2 className="label mb-3">{dict.more.theme}</h2>
          <ThemeSegment />
        </div>
      </section>
    </div>
  )
}
