'use client'
import { useActionState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { updateProfile, type ProfileState } from '@/app/actions/auth'
import { useLocale } from '@/components/providers/locale'
import { errorMessage } from '@/lib/i18n'
import { LocationPicker } from './location-picker'

/** Name, mobile number and where the customer lives; the customer can change them any time. */
export function ProfileForm({ name, phone, governorate, area, street }: { name: string; phone: string; governorate?: string | null; area?: string | null; street?: string | null }) {
  const { dict } = useLocale()
  const a = dict.account
  const [state, action, pending] = useActionState<ProfileState, FormData>(updateProfile, null)
  return (
    <form action={action} className="card grid gap-5 p-5 sm:grid-cols-2 sm:items-end md:p-6">
      <div>
        <label htmlFor="p-name" className="label mb-2 block">{a.fullName}</label>
        <input id="p-name" name="full_name" required maxLength={100} autoComplete="name" defaultValue={name} className="input" />
      </div>
      <div>
        <label htmlFor="p-phone" className="label mb-2 block">{a.phone}</label>
        <input id="p-phone" name="phone" type="tel" inputMode="tel" required minLength={9} maxLength={40} autoComplete="tel" dir="ltr"
          placeholder="07X XXX XXXX" defaultValue={phone} className="input num text-start rtl:text-end" />
      </div>
      <div className="sm:col-span-2"><LocationPicker defaultGovernorate={governorate} defaultArea={area} defaultStreet={street} /></div>
      <button className="btn btn-primary !min-h-12 sm:col-span-2 sm:justify-self-start" disabled={pending}>
        {pending ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Check size={18} aria-hidden />}
        {a.save}
      </button>
      {state?.error && <p role="alert" className="text-sm text-danger sm:col-span-2">{errorMessage(dict, state.error)}</p>}
      {state?.ok && <p role="status" className="text-sm text-success sm:col-span-2">{a.saved}</p>}
    </form>
  )
}
