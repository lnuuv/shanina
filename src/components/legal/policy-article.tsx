import type { ReactNode } from 'react'
import { formatDate } from '@/lib/format'
import type { Locale } from '@/lib/i18n/config'
import type { Policy } from '@/lib/legal/privacy'

/** Layout shared by the legal pages (privacy, terms). `fill` puts the store's details into the text. */
export function PolicyArticle({ policy: p, updated, locale, fill, notice }: { policy: Policy; updated: string; locale: Locale; fill: (t: string) => string; notice?: ReactNode }) {
  return (
    <article className="container-x pb-20 pt-10 md:pt-16">
      <header className="mb-12 max-w-3xl">
        <h1 className="font-display text-[length:var(--text-display-lg)] leading-[1.02]">{p.title}</h1>
        <p className="mt-4 text-lg text-ink-soft">{fill(p.lede)}</p>
        <p className="mt-4 text-sm text-muted">{p.updated}: <time dateTime={updated} className="num">{formatDate(updated, locale, { dateStyle: 'long' })}</time></p>
        {notice}
      </header>
      <div className="max-w-3xl space-y-10">
        {p.sections.map((sec) => (
          <section key={sec.id} id={sec.id} aria-labelledby={`${sec.id}-title`} className="scroll-mt-[calc(var(--header-h)+16px)]">
            <h2 id={`${sec.id}-title`} className="mb-3 font-display text-2xl">{sec.title}</h2>
            {sec.body?.map((b) => <p key={b} className="mt-3 leading-relaxed text-ink-soft">{fill(b)}</p>)}
            {sec.list && (
              <ul className="mt-3 list-disc space-y-2 ps-6 leading-relaxed text-ink-soft marker:text-brand">
                {sec.list.map((li) => <li key={li}>{fill(li)}</li>)}
              </ul>
            )}
          </section>
        ))}
      </div>
    </article>
  )
}
