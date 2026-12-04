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
import { THEME_COOKIE, ThemeProvider, themeInitScript, type Theme } from '@/components/providers/theme'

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
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FBF8F1' },
    { media: '(prefers-color-scheme: dark)', color: '#07130C' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default async function RootLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const saved = (await cookies()).get(THEME_COOKIE)?.value
  const theme: Theme | null = saved === 'dark' || saved === 'light' ? saved : null
  const config = await getStoreConfig()
  const currency = config?.settings.currency ?? DEFAULT_CURRENCY

  return (
    <html lang={locale === 'ar' ? 'ar-JO' : 'en'} dir={dirOf(locale)} data-theme={theme ?? undefined} className={fontVariables} suppressHydrationWarning>
      <body className="grain min-h-dvh">
        {/* Applies the saved/system theme before first paint (no flash). A plain inline script runs while the
            HTML is parsed; next/script "beforeInteractive" would only run once the Next runtime has loaded. */}
        <script id="theme-init" dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <ThemeProvider initial={theme}>
          <LocaleProvider value={{ locale, dict: getDictionary(locale), currency }}>{children}</LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
