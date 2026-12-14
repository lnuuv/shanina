import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'

export async function generateMetadata({ params }: PageProps<'/[locale]/[...rest]'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  return { title: getDictionary(locale).states.notFound, robots: { index: false, follow: true } }
}

// Unknown paths under a locale render the localized 404 inside the store layout.
export default function CatchAll() {
  notFound()
}
