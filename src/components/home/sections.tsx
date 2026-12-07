import Link from 'next/link'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { Dictionary } from '@/lib/i18n'
import { fmt } from '@/lib/i18n'
import { href, pick, type Locale } from '@/lib/i18n/config'
import { formatDate, formatMoney, type CurrencySettings } from '@/lib/format'
import type { Category, ProductCard as Card, Promotion, StoreSettings } from '@/lib/types'
import { ProductCard } from '@/components/product/product-card'
import { ProductMedia } from '@/components/product/product-media'
import { ProductVisual } from '@/components/product/product-visual'
import { Reveal } from '@/components/ui/reveal'

export function SectionHeading({ eyebrow, title, lede, link, locale }: { eyebrow?: string; title: string; lede?: string; link?: { href: string; label: string }; locale: Locale }) {
  const Arrow = locale === 'ar' ? ArrowLeft : ArrowRight
  return (
    <div className="mb-10 flex flex-col gap-4 md:mb-12 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
        <h2 className="font-display text-[length:var(--text-display-md)] leading-[1.05]">{title}</h2>
        {lede && <p className="mt-3 text-lg text-ink-soft">{lede}</p>}
      </div>
      {link && (
        <Link href={href(locale, link.href)} className="group inline-flex items-center gap-2 font-semibold text-brand">
          <span className="link-underline">{link.label}</span>
          <Arrow size={18} aria-hidden className="transition-transform duration-300 group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
        </Link>
      )}
    </div>
  )
}

export function ProductRail({ products, locale, dict, ranked }: { products: Card[]; locale: Locale; dict: Dictionary; ranked?: boolean }) {
  return (
    <ul className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-x-6 sm:gap-y-12 sm:overflow-visible sm:px-0 lg:grid-cols-4">
      {products.map((p, i) => (
        <Reveal as="li" key={p.id} delay={Math.min(i, 4) * 0.07} className="w-[68vw] shrink-0 snap-start sm:w-auto">
          <ProductCard product={p} locale={locale} dict={dict} rank={ranked ? p.rank : undefined} />
        </Reveal>
      ))}
    </ul>
  )
}

export function CategoryShowcase({ categories, locale, dict }: { categories: Category[]; locale: Locale; dict: Dictionary }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
      {categories.map((c, i) => (
        <Reveal as="li" key={c.id} delay={i * 0.06}>
          <Link href={href(locale, `/shop?category=${c.slug}`)} className="group relative flex h-full min-h-[300px] flex-col justify-between overflow-hidden rounded-[var(--radius-xl)] border border-line bg-surface p-6 transition-colors duration-500 hover:border-line-strong">
            <div className="relative z-10">
              <p className="num text-sm text-muted">{String(i + 1).padStart(2, '0')}</p>
              <h3 className="mt-2 font-display text-3xl">{pick(c, 'name', locale)}</h3>
              {pick(c, 'description', locale) && <p className="mt-2 max-w-[24ch] text-sm text-ink-soft">{pick(c, 'description', locale)}</p>}
            </div>
            <div className="relative z-10 flex items-center justify-between text-sm">
              <span className="text-muted">{fmt(dict.shop.productsCount, { n: c.product_count })}</span>
              <span className="grid h-10 w-10 place-items-center rounded-full bg-ink text-bg transition-transform duration-500 ease-[var(--ease-out-soft)] group-hover:scale-110 group-hover:-rotate-45 rtl:group-hover:rotate-45">
                {locale === 'ar' ? <ArrowLeft size={18} aria-hidden /> : <ArrowRight size={18} aria-hidden />}
              </span>
            </div>
            <div aria-hidden className={`absolute -bottom-10 -end-10 ${c.image_path ? 'h-48 w-48 lg:h-40 lg:w-40' : 'h-56 w-56'} opacity-90 transition-transform duration-700 ease-[var(--ease-out-soft)] group-hover:-translate-y-3 group-hover:scale-105`}>
              {c.image_path
                ? <div className="relative h-full w-full overflow-hidden rounded-full ring-1 ring-line"><ProductMedia image={c.image_path} visual={c.visual} alt="" sizes="224px" /></div>
                : <ProductVisual visual={c.visual} size="thumb" className="h-full w-full rounded-full" />}
            </div>
          </Link>
        </Reveal>
      ))}
    </ul>
  )
}

export function PromotionStrip({ promotions, locale, dict, currency }: { promotions: Promotion[]; locale: Locale; dict: Dictionary; currency: CurrencySettings }) {
  return (
    <section aria-labelledby="promo-title" className="container-x">
      <h2 id="promo-title" className="sr-only">{dict.home.promoTitle}</h2>
      <ul className="grid gap-4 md:grid-cols-2">
        {promotions.map((p) => (
          <Reveal as="li" key={p.code}>
            <div className="relative flex flex-col gap-3 overflow-hidden rounded-[var(--radius-xl)] bg-accent-soft p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-display text-xl">{pick(p, 'title', locale) || p.code}</p>
                <p className="mt-1 text-sm text-ink-soft">
                  {p.min_order > 0 && <>{dict.home.promoMin} {formatMoney(p.min_order, locale, currency)} · </>}
                  {p.expires_at && <>{dict.home.promoUntil} {formatDate(p.expires_at, locale)}</>}
                </p>
              </div>
              <p className="shrink-0 text-sm">{dict.home.promoCode} <span className="ltr ms-1 rounded-full border border-dashed border-accent-ink px-3 py-1.5 font-mono font-semibold tracking-wider text-accent-ink">{p.code}</span></p>
            </div>
          </Reveal>
        ))}
      </ul>
    </section>
  )
}

export function StoryBlock({ settings, locale, dict }: { settings: StoreSettings; locale: Locale; dict: Dictionary }) {
  const story = settings.story
  const since = settings.brand?.since
  if (!story) return null
  return (
    <section className="relative overflow-hidden bg-green-950 py-24 text-cream-100 md:py-32 dark:bg-[#0a1a10]">
      <div aria-hidden className="pointer-events-none absolute -end-[8vw] top-1/2 -translate-y-1/2 select-none font-display text-[38vw] leading-none text-white/[0.04] md:text-[26vw]">{since}</div>
      <div className="container-x relative grid gap-10 md:grid-cols-[auto_1fr] md:gap-20">
        <Reveal>
          <p className="eyebrow !text-honey-500">{dict.home.storyEyebrow}</p>
          {since && <p className="num mt-4 font-display text-7xl md:text-8xl">{since}</p>}
        </Reveal>
        <Reveal delay={0.1} className="max-w-3xl">
          <h2 className="font-display text-[length:var(--text-display-md)] leading-[1.1]">{locale === 'ar' ? story.title_ar : story.title_en}</h2>
          <p className="mt-6 text-lg leading-relaxed text-cream-100/80 md:text-xl">{locale === 'ar' ? story.body_ar : story.body_en}</p>
          <Link href={href(locale, '/about')} className="btn btn-accent mt-8">{dict.home.storyCta}</Link>
        </Reveal>
      </div>
    </section>
  )
}

export function HowItWorks({ dict }: { dict: Dictionary }) {
  return (
    <ol className="grid gap-px overflow-hidden rounded-[var(--radius-xl)] border border-line bg-line md:grid-cols-3">
      {dict.home.how.map((step, i) => (
        <Reveal as="li" key={step.title} delay={i * 0.08} className="bg-surface p-8">
          <span className="num font-display text-5xl text-accent">{i + 1}</span>
          <h3 className="mt-6 font-display text-2xl">{step.title}</h3>
          <p className="mt-2 text-ink-soft">{step.body}</p>
        </Reveal>
      ))}
    </ol>
  )
}

export function Values({ dict, cash }: { dict: Dictionary; cash: boolean }) {
  // The payment promise is only shown while cash on delivery is actually enabled.
  const values = dict.home.values.filter((_, i) => i !== 2 || cash)
  return (
    <ul className="grid gap-10 md:grid-cols-3">
      {values.map((v, i) => (
        <Reveal as="li" key={v.title} delay={i * 0.08} className="border-t border-line-strong pt-6">
          <h3 className="font-display text-xl">{v.title}</h3>
          <p className="mt-2 text-ink-soft">{v.body}</p>
        </Reveal>
      ))}
    </ul>
  )
}
