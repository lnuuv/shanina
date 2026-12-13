'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { KeyRound, Loader2, Trash2, UserPlus } from 'lucide-react'
import { createTeamMember, deleteMember, setMemberPassword } from '@/app/actions/admin'
import { adminError } from '@/lib/i18n/admin'
import { useAdmin } from './provider'
import { useMutation } from './use-mutation'
import { Dialog } from './controls'

const ROLES = ['admin', 'staff', 'warehouse'] as const
type Role = (typeof ROLES)[number]

export function RoleEditor({ userId, roles, self }: { userId: string; roles: Role[]; self: boolean }) {
  const { d } = useAdmin()
  const { run, busy } = useMutation()
  const [sel, setSel] = useState<Role[]>(roles)
  const dirty = sel.slice().sort().join() !== roles.slice().sort().join()
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {ROLES.map((r) => (
        <label key={r} className="flex items-center gap-1.5 text-sm" title={d.team.roleHelp[r]}>
          <input type="checkbox" checked={sel.includes(r)} disabled={busy} className="h-4 w-4 accent-[var(--brand)]"
            onChange={(e) => setSel((s) => (e.target.checked ? [...s, r] : s.filter((x) => x !== r)))} />
          {d.roles[r]}
        </label>
      ))}
      <button type="button" disabled={!dirty || busy} className="btn btn-secondary btn-sm"
        onClick={() => {
          if (sel.length === 0 && !window.confirm(`${d.team.removeAccess}\n${d.common.areYouSure}`)) return
          if (self && roles.includes('admin') && !sel.includes('admin') && !window.confirm(d.common.areYouSure)) return
          run('setStaffRoles', { p_user_id: userId, p_roles: sel })
        }}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{sel.length === 0 ? d.team.removeAccess : d.common.save}</button>
    </div>
  )
}

export function AddMember({ serviceReady }: { serviceReady: boolean }) {
  const { d, toast } = useAdmin()
  const router = useRouter()
  const [pending, start] = useTransition()
  const [roles, setRoles] = useState<Role[]>(['staff'])
  if (!serviceReady) return <p className="max-w-md rounded-[var(--radius-sm)] bg-warning-soft px-3 py-2 text-xs text-warning">{d.team.serviceMissing}</p>
  return (
    <Dialog title={d.team.invite} trigger={(open) => <button type="button" onClick={open} className="btn btn-primary btn-sm"><UserPlus size={15} aria-hidden />{d.team.invite}</button>}>
      {(close) => (
        <form className="grid gap-4" onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          start(async () => {
            const res = await createTeamMember({ email: String(f.get('email')), password: String(f.get('password')), full_name: String(f.get('full_name')), roles })
            if (!res.ok) { toast(adminError(d, res.error), 'error'); return }
            toast(d.team.created); close(); router.refresh()
          })
        }}>
          <label><span className="a-label">{d.team.fullName}</span><input name="full_name" required maxLength={100} className="input a-input" /></label>
          <label><span className="a-label">{d.team.email}</span><input name="email" type="email" required dir="ltr" autoComplete="off" autoCapitalize="off" spellCheck={false} className="input a-input" /></label>
          <label><span className="a-label">{d.team.password}</span><input name="password" type="text" required minLength={10} maxLength={72} dir="ltr" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} data-1p-ignore data-lpignore="true" className="input a-input font-mono" /></label>
          <fieldset>
            <legend className="a-label">{d.team.roles}</legend>
            <div className="space-y-2">
              {ROLES.map((r) => (
                <label key={r} className="flex items-start gap-2.5 text-sm">
                  <input type="checkbox" checked={roles.includes(r)} onChange={(e) => setRoles((s) => (e.target.checked ? [...s, r] : s.filter((x) => x !== r)))} className="mt-0.5 h-4 w-4 accent-[var(--brand)]" />
                  <span>{d.roles[r]}<span className="block text-xs text-muted">{d.team.roleHelp[r]}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={close} className="btn btn-ghost btn-sm">{d.common.cancel}</button>
            <button className="btn btn-primary btn-sm" disabled={pending || roles.length === 0}>{pending && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.team.invite}</button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

/** Another member's login: set a new password, or delete the account (past orders and notes stay). */
export function MemberActions({ userId, name, serviceReady }: { userId: string; name: string; serviceReady: boolean }) {
  const { d, toast } = useAdmin()
  const router = useRouter()
  const [pending, start] = useTransition()
  if (!serviceReady) return null
  return (
    <Dialog title={`${d.team.manage} — ${name}`} trigger={(open) => <button type="button" onClick={open} className="btn btn-ghost btn-sm"><KeyRound size={15} aria-hidden />{d.team.manage}</button>}>
      {(close) => (
        <div className="grid gap-6">
          <form className="grid gap-3" onSubmit={(e) => {
            e.preventDefault()
            const password = String(new FormData(e.currentTarget).get('password') ?? '')
            start(async () => {
              const res = await setMemberPassword({ user_id: userId, password })
              if (!res.ok) { toast(adminError(d, res.error), 'error'); return }
              toast(d.team.passwordSet); close()
            })
          }}>
            <label><span className="a-label">{d.team.newPassword}</span>
              <input name="password" type="text" required minLength={10} maxLength={72} dir="ltr" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
                data-1p-ignore data-lpignore="true" className="input a-input font-mono" /></label>
            <div className="flex justify-end"><button className="btn btn-primary btn-sm" disabled={pending}>{pending && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.team.setPassword}</button></div>
          </form>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="max-w-xs text-xs text-muted">{d.team.deleteConfirm}</p>
            <button type="button" className="btn btn-ghost btn-sm text-danger" disabled={pending} onClick={() => {
              if (!window.confirm(`${d.team.deleteAccount} — ${name}\n${d.team.deleteConfirm}`)) return
              start(async () => {
                const res = await deleteMember({ user_id: userId })
                if (!res.ok) { toast(adminError(d, res.error), 'error'); return }
                toast(d.team.deleted); close(); router.refresh()
              })
            }}><Trash2 size={15} aria-hidden />{d.team.deleteAccount}</button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
