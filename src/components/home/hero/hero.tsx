'use client'
import Link from 'next/link'
import { ArrowDown, ArrowLeft, ArrowRight } from 'lucide-react'
import { useLocale } from '@/components/providers/locale'
import { href } from '@/lib/i18n/config'
import { HeroStage } from './hero-stage'

export function Hero({ since, cashOnDelivery }: { since?: number; cashOnDelivery: boolean }) {
  const { locale, dict } = useLocale()
  const Arrow = locale === 'ar' ? ArrowLeft : ArrowRight
  const lines = dict.hero.title.split('\n')
  // Stagger index for the CSS entrance (.hero-rise in globals.css).
  const rise = (i: number) => ({ style: { '--i': i } as React.CSSProperties })

  return (
    <section id="hero" className="relative isolate -mt-[var(--header-h)] overflow-hidden pt-[var(--header-h)]">
      {/* light: morning glow · dark: moonlit pasture */}
      <div aria-hidden className="absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(60%_55%_at_70%_40%,var(--hero-glow),transparent_70%)] rtl:bg-[radial-gradient(60%_55%_at_30%_40%,var(--hero-glow),transparent_70%)]" />
        <svg viewBox="0 0 1440 220" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[22vh] w-full text-bg-deep">
          <path d="M0 140c160-40 320-60 520-40s360 70 560 50 260-60 360-70v140H0z" fill="currentColor" opacity="0.7" />
          <path d="M0 180c200-30 420-40 640-20s420 40 800 0v60H0z" fill="currentColor" />
        </svg>
      </div>

      <div className="container-x grid min-h-[calc(100svh-var(--header-h)-var(--announce-h))] items-center gap-6 pb-10 pt-6 md:grid-cols-[1.05fr_1fr] md:gap-10 md:pb-16">
        <div className="relative z-10 max-w-2xl">
          <p {...rise(0)} className="hero-rise eyebrow mb-5">{dict.hero.eyebrow}</p>
          <h1 className="font-display text-[length:var(--text-display-xl)] font-medium leading-[0.98] rtl:leading-[1.2]">
            {lines.map((line, i) => (
              <span key={i} className="block overflow-hidden pb-[0.08em]">
                <span {...rise(i + 1)} className={`hero-rise block ${i === 1 ? 'italic text-brand rtl:not-italic' : ''}`}>{line}</span>
              </span>
            ))}
          </h1>
          <p {...rise(3)} className="hero-rise mt-6 max-w-lg text-lg text-ink-soft md:text-xl">{dict.hero.lede}</p>
          <div {...rise(4)} className="hero-rise mt-9 flex flex-wrap items-center gap-3">
            <Link href={href(locale, '/shop')} className="btn btn-primary btn-lg group">
              {dict.actions.shopNow}
              <Arrow size={18} aria-hidden className="transition-transform duration-300 group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
            </Link>
            <Link href={href(locale, '/about')} className="btn btn-secondary btn-lg">{dict.hero.secondary}</Link>
          </div>
          <dl {...rise(5)} className="hero-rise mt-12 hidden gap-10 sm:flex">
            {since && (
              <div>
                <dt className="text-xs uppercase tracking-[0.18em] text-muted rtl:tracking-normal">{dict.about.since}</dt>
                <dd className="num font-display text-3xl">{since}</dd>
              </div>
            )}
            {cashOnDelivery && (
              <div>
                <dt className="text-xs uppercase tracking-[0.18em] text-muted rtl:tracking-normal">{dict.checkout.payment}</dt>
                <dd className="font-display text-xl leading-9">{dict.footer.payment}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="relative -mx-4 h-[52svh] min-h-[340px] md:mx-0 md:h-[min(78svh,760px)]">
          <HeroStage label={dict.hero.sceneLabel} sectionId="hero" />
        </div>
      </div>

      <a href="#after-hero" className="absolute bottom-6 start-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted md:flex rtl:translate-x-1/2 rtl:tracking-normal">
        {dict.hero.scroll}
        <ArrowDown size={16} aria-hidden className="motion-safe:animate-bounce" />
      </a>
    </section>
  )
}
