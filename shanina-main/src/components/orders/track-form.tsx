'use client'
import { useActionState } from 'react'
import { Loader2, Search } from 'lucide-react'
import { trackOrder, type TrackState } from '@/app/actions/store'
import { useLocale } from '@/components/providers/locale'
import { errorMessage } from '@/lib/i18n'
import { OrderView } from './order-view'

export function TrackForm({ initialRef }: { initialRef: string }) {
  const { locale, dict } = useLocale()
  const [state, action, pending] = useActionState<TrackState, FormData>(trackOrder, null)
  const error = state?.error === 'not_found' ? dict.track.notFound : state?.error === 'rate_limited' ? dict.track.limited : state?.error ? errorMessage(dict, state.error) : null
  return (
    <div className="space-y-12">
      <form action={action} className="card grid max-w-3xl gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end md:p-6">
        <div>
          <label htmlFor="t-ref" className="label mb-2 block">{dict.track.reference}</label>
          <input id="t-ref" name="reference" required maxLength={40} defaultValue={state?.reference ?? initialRef} placeholder={dict.track.referencePlaceholder}
            dir="ltr" autoCapitalize="characters" autoComplete="off" className="input num text-start uppercase rtl:text-end" />
        </div>
        <div>
          <label htmlFor="t-phone" className="label mb-2 block">{dict.track.phone}</label>
          <input id="t-phone" name="phone" type="tel" inputMode="tel" required maxLength={40} defaultValue={state?.phone ?? ''} autoComplete="tel"
            dir="ltr" placeholder="07X XXX XXXX" className="input num text-start rtl:text-end" />
        </div>
        <button className="btn btn-primary !min-h-12" disabled={pending}>
          {pending ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Search size={18} aria-hidden />}
          {dict.track.submit}
        </button>
        {error && <p role="alert" className="text-danger sm:col-span-3">{error}</p>}
      </form>
      {state?.order && (
        <div aria-live="polite">
          <p className="mb-6 text-sm text-muted">{dict.confirmation.reference} <span className="num ltr font-semibold text-ink">{state.order.reference}</span></p>
          <OrderView order={state.order} locale={locale} dict={dict} />
        </div>
      )}
    </div>
  )
}
