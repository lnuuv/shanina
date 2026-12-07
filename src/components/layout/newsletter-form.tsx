'use client'
import { useActionState, useState } from 'react'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { subscribeNewsletter, type NewsletterState } from '@/app/actions/store'
import { useLocale } from '@/components/providers/locale'
import { errorMessage } from '@/lib/i18n'

export function NewsletterForm({ tone = 'default' }: { tone?: 'default' | 'inverse' }) {
  const { locale, dict } = useLocale()
  const [state, action, pending] = useActionState<NewsletterState, FormData>(subscribeNewsletter, null)
  // Checked here, not by the browser, so the message is in the page's language.
  const [invalid, setInvalid] = useState(false)
  const Arrow = locale === 'ar' ? ArrowLeft : ArrowRight
  const error = invalid ? 'invalid_email' : state?.error
  if (state?.ok) {
    return <p className="flex items-center gap-2 text-sm font-medium" role="status"><Check size={18} aria-hidden /> {dict.home.newsletterOk}</p>
  }
  return (
    <form action={action} noValidate className="w-full max-w-md" onSubmit={(e) => {
      const email = String(new FormData(e.currentTarget).get('email') ?? '').trim()
      const bad = !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)
      setInvalid(bad)
      if (bad) e.preventDefault()
    }}>
      <input type="hidden" name="locale" value={locale} />
      <label htmlFor={`nl-${tone}`} className="sr-only">{dict.home.newsletterPlaceholder}</label>
      <div className={`flex items-center gap-2 rounded-full border p-1.5 ps-5 ${tone === 'inverse' ? 'border-white/20 bg-white/5' : 'border-line-strong bg-surface'}`}>
        <input id={`nl-${tone}`} name="email" type="email" required autoComplete="email" inputMode="email" dir="ltr"
          placeholder={dict.home.newsletterPlaceholder} className="min-w-0 flex-1 bg-transparent py-2 text-[0.95rem] outline-none placeholder:opacity-60 rtl:text-right"
          onInput={() => invalid && setInvalid(false)}
          aria-invalid={error ? true : undefined} aria-describedby={error ? `nl-err-${tone}` : undefined} />
        <button type="submit" disabled={pending} className="btn btn-accent btn-sm shrink-0 !min-h-11" aria-label={dict.actions.subscribe}>
          <span className="max-sm:sr-only">{dict.actions.subscribe}</span><Arrow size={16} aria-hidden />
        </button>
      </div>
      {error && <p id={`nl-err-${tone}`} className="mt-2 text-sm text-danger" role="alert">{error === 'invalid_email' ? dict.home.newsletterInvalid : errorMessage(dict, error)}</p>}
    </form>
  )
}
