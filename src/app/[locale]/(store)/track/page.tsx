import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { LogIn } from 'lucide-react'
import { href, isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { pageMetadata } from '@/lib/seo'
import { getStoreConfig } from '@/lib/data/catalog'
import { createClient } from '@/lib/supabase/server'
import type { PublicOrder } from '@/lib/types'
import { OrderHistory } from '@/components/orders/order-history'
import { AutoRefresh, OtherOrder } from '@/components/orders/track-extras'

export async function generateMetadata({ params }: PageProps<'/[locale]/track'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const dict = getDictionary(locale)
  return pageMetadata({ locale, settings: (await getStoreConfig())?.settings, title: dict.track.title, description: dict.track.lede, path: '/track' })
}

export default async function TrackPage({ params, searchParams }: PageProps<'/[locale]/track'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const dict = getDictionary(locale)
  const ref = (await searchParams).ref
  const initialRef = typeof ref === 'string' ? ref.slice(0, 40) : ''

  // Signed in: every order on the account, straight from the database (no number or phone needed).
  const supabase = await createClient().catch(() => null)
  const user = supabase ? (await supabase.auth.getUser().catch(() => null))?.data.user ?? null : null
  const orders = user && supabase ? (((await supabase.rpc('my_order_history', { p_limit: 30 })).data ?? []) as PublicOrder[]) : null
  const live = orders?.some((o) => !o.is_final && !o.is_cancelled) ?? false

  return (
    <div className="container-x pb-16 pt-10 md:pt-16">
      <header className="mb-10 flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-2xl">
          <p className="eyebrow mb-3">{dict.nav.track}</p>
          <h1 className="font-display text-[length:var(--text-display-lg)] leading-[1.02]">{orders ? dict.track.history : dict.track.title}</h1>
          <p className="mt-4 text-lg text-ink-soft">{orders ? dict.track.historyLede : dict.track.lede}</p>
        </div>
      </header>

      {orders ? (
        <div className="space-y-12">
          <OtherOrder initialRef={initialRef} defaultOpen={!!initialRef} canHide />
          <OrderHistory orders={orders} locale={locale} dict={dict} />
          {live && <AutoRefresh />}
        </div>
      ) : (
        <div className="space-y-10">
          <div className="card flex max-w-3xl flex-wrap items-center justify-between gap-4 p-5 md:p-6">
            <p className="text-ink-soft">{dict.track.signInPrompt}</p>
            <Link href={href(locale, `/login?next=${encodeURIComponent(`/${locale}/track`)}`)} className="btn btn-primary btn-sm">
              <LogIn size={16} aria-hidden className="rtl:rotate-180" /> {dict.account.signIn}
            </Link>
          </div>
          <OtherOrder initialRef={initialRef} defaultOpen canHide={false} />
        </div>
      )}
    </div>
  )
}
