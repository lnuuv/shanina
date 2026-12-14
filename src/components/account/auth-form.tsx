'use client'
import { useActionState } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { signIn, signUp, type AuthState } from '@/app/actions/auth'
import { useLocale } from '@/components/providers/locale'
import { errorMessage } from '@/lib/i18n'
import { href } from '@/lib/i18n/config'
import { LocationPicker } from './location-picker'

export function AuthForm({ mode, next }: { mode: 'login' | 'register'; next?: string }) {
  const { locale, dict } = useLocale()
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === 'login' ? signIn : signUp, null)
  const a = dict.account
  const error = !state?.error ? null
    : state.error === 'invalid' ? a.invalid
    : state.error === 'not_confirmed' ? a.notConfirmed
    : state.error === 'invalid_email' || state.error === 'email_rejected' ? a.emailInvalid
    : state.error === 'password' ? a.passwordHint
    : state.error === 'signup_failed' ? a.signupFailed
    : errorMessage(dict, state.error)
  const q = next ? `?next=${encodeURIComponent(next)}` : ''
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="locale" value={locale} />
      {next && <input type="hidden" name="next" value={next} />}
      {mode === 'register' && (
        <>
          <div><label htmlFor="a-name" className="label mb-2 block">{a.fullName}</label><input id="a-name" name="full_name" required maxLength={100} autoComplete="name" defaultValue={state?.full_name} className="input" /></div>
          <div><label htmlFor="a-phone" className="label mb-2 block">{a.phone}</label>
            <input id="a-phone" name="phone" type="tel" inputMode="tel" required minLength={9} maxLength={40} autoComplete="tel" dir="ltr" placeholder="07X XXX XXXX"
              defaultValue={state?.phone} className="input num text-start rtl:text-end" /></div>
          <LocationPicker key={`${state?.governorate}-${state?.area}`} defaultGovernorate={state?.governorate} defaultArea={state?.area} defaultStreet={state?.street} />
        </>
      )}
      <div><label htmlFor="a-email" className="label mb-2 block">{a.email}</label>
        <input id="a-email" name="email" type="email" required maxLength={254} autoComplete="email" dir="ltr" defaultValue={state?.email} className="input text-start rtl:text-end" /></div>
      <div>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <label htmlFor="a-pass" className="label block">{a.password}</label>
          {mode === 'login' && <Link href={href(locale, '/forgot-password')} className="text-sm text-ink-soft underline underline-offset-4 hover:text-ink">{a.reset.forgot}</Link>}
        </div>
        <input id="a-pass" name="password" type="password" required minLength={mode === 'login' ? 8 : 10} maxLength={72} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} dir="ltr" className="input text-start rtl:text-end" aria-describedby={mode === 'register' ? 'a-pass-h' : undefined} />
        {mode === 'register' && <p id="a-pass-h" className="hint mt-1.5">{a.passwordHint}</p>}</div>
      {error && <p role="alert" className="rounded-[var(--radius-md)] bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      {state?.info === 'check_email' && <p role="status" className="rounded-[var(--radius-md)] bg-success-soft p-3 text-sm text-success">{a.checkEmail}</p>}
      {mode === 'register' && (
        <p className="text-sm text-muted">{a.privacyNote}{' '}
          <Link className="underline underline-offset-4 hover:text-ink" href={href(locale, '/privacy')}>{dict.nav.privacy}</Link>.</p>
      )}
      <button className="btn btn-primary btn-lg w-full" disabled={pending}>
        {pending && <Loader2 size={18} className="animate-spin" aria-hidden />}
        {mode === 'login' ? a.signIn : a.signUp}
      </button>
      <p className="text-center text-sm text-muted">
        {mode === 'login' ? a.noAccount : a.haveAccount}{' '}
        <Link className="font-semibold text-ink underline underline-offset-4" href={href(locale, `${mode === 'login' ? '/register' : '/login'}${q}`)}>{mode === 'login' ? a.signUp : a.signIn}</Link>
      </p>
    </form>
  )
}
