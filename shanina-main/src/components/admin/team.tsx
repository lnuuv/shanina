'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, UserPlus } from 'lucide-react'
import { createTeamMember } from '@/app/actions/admin'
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
          <label><span className="a-label">{d.team.email}</span><input name="email" type="email" required dir="ltr" autoComplete="off" className="input a-input" /></label>
          <label><span className="a-label">{d.team.password}</span><input name="password" type="text" required minLength={10} maxLength={72} dir="ltr" autoComplete="new-password" className="input a-input font-mono" /></label>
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
