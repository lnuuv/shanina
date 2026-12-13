'use client'
import { useActionState } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { requestPasswordReset, updatePassword, type ResetState } from '@/app/actions/auth'
import { useLocale } from '@/components/providers/locale'
import { errorMessage } from '@/lib/i18n'
import { href } from '@/lib/i18n/config'

/** Step 1: ask for the email the reset link goes to. */
export function ForgotPasswordForm() {
  const { locale, dict } = useLocale()
  const [state, action, pending] = useActionState<ResetState, FormData>(requestPasswordReset, null)
  const r = dict.account.reset
  if (state?.sent) {
    return (
      <div className="space-y-5">
        <p role="status" className="rounded-[var(--radius-md)] bg-success-soft p-3 text-sm text-success">{r.sent}</p>
        <Link href={href(locale, '/login')} className="btn btn-secondary w-full">{r.back}</Link>
      </div>
    )
  }
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="locale" value={locale} />
      <div><label htmlFor="r-email" className="label mb-2 block">{dict.account.email}</label>
        <input id="r-email" name="email" type="email" required maxLength={254} autoComplete="email" dir="ltr" defaultValue={state?.email} className="input text-start rtl:text-end" /></div>
      {state?.error && <p role="alert" className="rounded-[var(--radius-md)] bg-danger-soft p-3 text-sm text-danger">{state.error === 'invalid_email' ? dict.account.emailInvalid : errorMessage(dict, state.error)}</p>}
      <button className="btn btn-primary btn-lg w-full" disabled={pending}>
        {pending && <Loader2 size={18} className="animate-spin" aria-hidden />}{r.send}
      </button>
      <p className="text-center text-sm"><Link className="font-semibold text-ink underline underline-offset-4" href={href(locale, '/login')}>{r.back}</Link></p>
    </form>
  )
}

/** Step 2 (opened from the emailed link, which signs the customer in): choose the new password. */
export function NewPasswordForm() {
  const { locale, dict } = useLocale()
  const [state, action, pending] = useActionState<ResetState, FormData>(updatePassword, null)
  const a = dict.account
  const r = a.reset
  const error = !state?.error ? null
    : state.error === 'password' ? a.passwordHint
    : state.error === 'mismatch' ? r.mismatch
    : state.error === 'same' ? r.same
    : state.error === 'expired' ? r.expired
    : errorMessage(dict, state.error)
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="locale" value={locale} />
      <div><label htmlFor="r-pass" className="label mb-2 block">{r.newPassword}</label>
        <input id="r-pass" name="password" type="password" required minLength={10} maxLength={72} autoComplete="new-password" dir="ltr" aria-describedby="r-pass-h" className="input text-start rtl:text-end" />
        <p id="r-pass-h" className="hint mt-1.5">{a.passwordHint}</p></div>
      <div><label htmlFor="r-confirm" className="label mb-2 block">{r.confirm}</label>
        <input id="r-confirm" name="confirm" type="password" required minLength={10} maxLength={72} autoComplete="new-password" dir="ltr" className="input text-start rtl:text-end" /></div>
      {error && <p role="alert" className="rounded-[var(--radius-md)] bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      {state?.error === 'expired' && <Link href={href(locale, '/forgot-password')} className="btn btn-secondary w-full">{r.requestNew}</Link>}
      <button className="btn btn-primary btn-lg w-full" disabled={pending}>
        {pending && <Loader2 size={18} className="animate-spin" aria-hidden />}{r.save}
      </button>
    </form>
  )
}
