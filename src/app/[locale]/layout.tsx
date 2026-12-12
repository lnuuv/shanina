import type { Metadata, Viewport } from 'next'
import { cookies } from 'next/headers'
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
import { DEFAULT_THEME, THEME_COOKIE, parseTheme, themeInitScript } from '@/lib/theme'

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }))
}

export async function generateMetadata({ params }: LayoutProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const config = await getStoreConfig()
  return {
    metadataBase: new URL(SITE_URL),
    applicationName: locale === 'ar' ? 'ألبان مرج الحمام' : 'Marj Alhamam Dairy',
    manifest: '/manifest.webmanifest',
    formatDetection: { telephone: false },
    ...pageMetadata({ locale, settings: config?.settings }),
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
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value)
  const config = await getStoreConfig()
  const currency = config?.settings.currency ?? DEFAULT_CURRENCY

  return (
    <html lang={locale === 'ar' ? 'ar-JO' : 'en'} dir={dirOf(locale)} className={fontVariables} data-theme={theme ?? DEFAULT_THEME} suppressHydrationWarning>
      <body className="grain min-h-dvh">
        {/* Applies the saved theme (default dark) before first paint (no flash). A plain inline script runs while the
            HTML is parsed; next/script "beforeInteractive" would only run once the Next runtime has loaded. */}
        <script id="theme-init" dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <ThemeProvider initial={theme}>
          <LocaleProvider value={{ locale, dict: getDictionary(locale), currency }}>{children}</LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
