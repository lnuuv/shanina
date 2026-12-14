import type { Metadata, Viewport } from 'next'
import { notFound } from 'next/navigation'
import '../globals.css'
import { fontVariables } from '@/lib/fonts'
import { dirOf, isLocale, locales } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { getStoreConfig } from '@/lib/data/catalog'
import { SITE_URL } from '@/lib/env'
import { DEFAULT_CURRENCY } from '@/lib/format'
import { pageMetadata } from '@/lib/seo'
import { LocaleProvider } from '@/components/providers/locale'
import { ThemeProvider } from '@/components/providers/theme'
import { themeInitScript } from '@/lib/theme'

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }))
}

export async function generateMetadata({ params }: LayoutProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const config = await getStoreConfig()
  // Shared defaults only: canonical / hreflang / og:url are set by each page, so a page that sets none (a 404)
  // never claims to be the home page.
  const { alternates: _alternates, openGraph, ...defaults } = pageMetadata({ locale, settings: config?.settings })
  void _alternates
  return {
    metadataBase: new URL(SITE_URL),
    applicationName: locale === 'ar' ? 'ألبان مرج الحمام' : 'Marj Alhamam Dairy',
    manifest: '/manifest.webmanifest',
    formatDetection: { telephone: false },
    // Google Search Console ownership (URL-prefix property for this site). Public by design; remove only together
    // with the property, or Search Console loses access.
    verification: { google: '27ipw-mzYGyNeID9MjFlB8J9gUuxOF4tj4tuuo4r7l4' },
    ...defaults,
    openGraph: { ...openGraph, url: undefined },
  }
}

export const viewport: Viewport = {
  // One tag, updated by the theme script and toggle (dark is the default).
  themeColor: '#07130C',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default async function RootLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const config = await getStoreConfig()
  const currency = config?.settings.currency ?? DEFAULT_CURRENCY

  return (
    <html lang={locale === 'ar' ? 'ar-JO' : 'en'} dir={dirOf(locale)} className={fontVariables} suppressHydrationWarning>
      <body className="grain min-h-dvh">
        {/* Applies the saved theme (default dark) before first paint (no flash). A plain inline script runs while the
            HTML is parsed; next/script "beforeInteractive" would only run once the Next runtime has loaded.
            The server never reads the theme cookie, so every store page can be cached and served instantly. */}
        <script id="theme-init" dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <ThemeProvider initial={null}>
          <LocaleProvider value={{ locale, dict: getDictionary(locale), currency }}>{children}</LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
