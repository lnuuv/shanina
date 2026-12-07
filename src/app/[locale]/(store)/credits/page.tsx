import Image from 'next/image'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { getStoreConfig } from '@/lib/data/catalog'
import { mediaUrl } from '@/lib/env'
import { pageMetadata } from '@/lib/seo'
import { IMAGE_CREDITS } from '@/lib/image-credits'

export async function generateMetadata({ params }: PageProps<'/[locale]/credits'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const dict = getDictionary(locale)
  return pageMetadata({ locale, settings: (await getStoreConfig())?.settings, title: dict.credits.title, description: dict.credits.lede, path: '/credits' })
}

/** Attribution for the free-licensed product photos (CC BY / CC BY-SA require it). */
export default async function CreditsPage({ params }: PageProps<'/[locale]/credits'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const dict = getDictionary(locale)
  const seen = new Set<string>()
  const credits = IMAGE_CREDITS.filter((c) => !seen.has(c.source) && seen.add(c.source))

  return (
    <div className="container-x pb-20 pt-10 md:pt-16">
      <header className="mb-10 max-w-2xl">
        <h1 className="font-display text-[length:var(--text-display-md)] leading-[1.05]">{dict.credits.title}</h1>
        <p className="mt-4 text-ink-soft">{dict.credits.lede}</p>
      </header>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {credits.map((c) => {
          const src = mediaUrl(c.file)
          return (
            <li key={c.file} className="card flex items-center gap-4 p-3">
              <div className="relative size-16 shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-surface-2">
                {src && <Image src={src} alt="" fill sizes="64px" className="object-cover" />}
              </div>
              <div dir="ltr" className="min-w-0 text-start text-sm">
                <a href={c.source} target="_blank" rel="noopener noreferrer" className="link-underline line-clamp-2 font-medium">{c.title}</a>
                <p className="mt-1 truncate text-muted">{c.author}</p>
                <p className="text-muted">
                  {c.licenseUrl
                    ? <a href={c.licenseUrl} target="_blank" rel="noopener noreferrer license" className="link-underline">{c.license}</a>
                    : c.license}
                </p>
              </div>
            </li>
          )
        })}
      </ul>
      <p className="mt-8 max-w-2xl text-sm text-muted">{dict.credits.note}</p>
    </div>
  )
}
