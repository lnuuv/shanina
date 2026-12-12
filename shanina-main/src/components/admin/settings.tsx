'use client'
import { useState } from 'react'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import { useAdmin } from './provider'
import { useMutation } from './use-mutation'

type Field = { name: string; label: string; type?: 'text' | 'textarea' | 'number' | 'checkbox' | 'email' | 'url' | 'tel' | 'percent'
  dir?: 'ltr' | 'rtl'; hint?: string; disabled?: boolean; min?: number; max?: number; step?: string; wide?: boolean }
type Json = Record<string, unknown>

/**
 * One settings key, edited as a form. The saved object is the stored value with only these fields replaced,
 * so keys this form does not show (colors, prefixes, …) are preserved.
 */
export function SettingsSection({ settingKey, value, fields, note }: { settingKey: string; value: Json | null; fields: Field[]; note?: React.ReactNode }) {
  const { d } = useAdmin()
  const { run, busy } = useMutation()
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault()
      const f = new FormData(e.currentTarget)
      const next: Json = { ...(value ?? {}) }
      for (const fl of fields) {
        if (fl.disabled) continue
        const raw = f.get(fl.name)
        if (fl.type === 'checkbox') next[fl.name] = raw === 'on'
        else if (fl.type === 'number') next[fl.name] = raw === '' || raw == null ? null : Number(raw)
        else if (fl.type === 'percent') next[fl.name] = raw === '' || raw == null ? 0 : Math.round(Number(raw) * 1000) / 100000
        else next[fl.name] = String(raw ?? '').trim() || null
      }
      await run('saveSetting', { p_key: settingKey, p_value: next })
    }}>
      {note && <div className="sm:col-span-2">{note}</div>}
      {fields.map((fl) => {
        const v = value?.[fl.name]
        if (fl.type === 'checkbox') {
          return (
            <label key={fl.name} className={`flex items-start gap-2.5 text-sm sm:col-span-2 ${fl.disabled ? 'opacity-55' : ''}`}>
              <input name={fl.name} type="checkbox" defaultChecked={Boolean(v)} disabled={fl.disabled} className="mt-0.5 h-4 w-4 accent-[var(--brand)]" />
              <span>{fl.label}{fl.hint && <span className="block text-xs text-muted">{fl.hint}</span>}</span>
            </label>
          )
        }
        const common = { name: fl.name, dir: fl.dir, disabled: fl.disabled, className: 'input a-input' }
        return (
          <label key={fl.name} className={fl.type === 'textarea' || fl.wide ? 'sm:col-span-2' : ''}>
            <span className="a-label">{fl.label}</span>
            {fl.type === 'textarea'
              ? <textarea {...common} rows={4} defaultValue={v == null ? '' : String(v)} className="input a-input min-h-24 py-2" />
              : <input {...common} type={fl.type === 'percent' ? 'number' : fl.type ?? 'text'} min={fl.min} max={fl.type === 'percent' ? 100 : fl.max} step={fl.type === 'percent' ? '0.01' : fl.step}
                  defaultValue={v == null ? '' : fl.type === 'percent' ? String(Math.round(Number(v) * 10000) / 100) : String(v)}
                  className={`input a-input ${fl.type === 'number' || fl.type === 'percent' || fl.type === 'tel' ? 'num' : ''}`} />}
            {fl.hint && <span className="mt-1 block text-xs text-muted">{fl.hint}</span>}
          </label>
        )
      })}
      <div className="sm:col-span-2"><button className="btn btn-secondary btn-sm" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.common.save}</button></div>
    </form>
  )
}

const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'] as const
type Day = { open?: string; close?: string; closed?: boolean }

export function HoursForm({ value, dayNames }: { value: { timezone?: string; days?: Record<string, Day> } | null; dayNames: Record<string, string> }) {
  const { d } = useAdmin()
  const { run, busy } = useMutation()
  const [days, setDays] = useState<Record<string, Day>>(value?.days ?? {})
  const upd = (k: string, patch: Day) => setDays((s) => ({ ...s, [k]: { ...s[k], ...patch } }))
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault()
      const clean: Record<string, Day> = {}
      for (const k of DAYS) {
        const x = days[k]
        if (x?.closed) clean[k] = { closed: true }
        else if (x?.open && x?.close) clean[k] = { open: x.open, close: x.close }
      }
      await run('saveSetting', { p_key: 'hours', p_value: { ...(value ?? {}), timezone: value?.timezone ?? 'Asia/Amman', days: clean } })
    }}>
      <p className="text-sm text-muted">{d.settings.hoursHint}</p>
      <div className="divide-y divide-line rounded-[var(--radius-sm)] border border-line">
        {DAYS.map((k) => {
          const x = days[k] ?? {}
          return (
            <div key={k} className="grid grid-cols-[6rem_1fr] items-center gap-3 px-4 py-2.5 sm:grid-cols-[8rem_1fr_1fr_auto]">
              <span className="text-sm font-medium">{dayNames[k] ?? k}</span>
              <label className="flex items-center gap-2 text-xs text-muted">{d.settings.open}
                <input type="time" value={x.open ?? ''} disabled={x.closed} onChange={(e) => upd(k, { open: e.target.value })} className="input a-input num !min-h-9 flex-1" /></label>
              <label className="flex items-center gap-2 text-xs text-muted max-sm:col-start-2">{d.settings.close}
                <input type="time" value={x.close ?? ''} disabled={x.closed} onChange={(e) => upd(k, { close: e.target.value })} className="input a-input num !min-h-9 flex-1" /></label>
              <label className="flex items-center gap-2 text-sm max-sm:col-start-2"><input type="checkbox" checked={Boolean(x.closed)} onChange={(e) => upd(k, { closed: e.target.checked })} className="h-4 w-4 accent-[var(--brand)]" />{d.settings.closed}</label>
            </div>
          )
        })}
      </div>
      <button className="btn btn-secondary btn-sm" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.common.save}</button>
    </form>
  )
}

type Ann = { id: string; text_en: string; text_ar: string; href?: string | null; active: boolean }
export function AnnouncementsForm({ value }: { value: Ann[] | null }) {
  const { d } = useAdmin()
  const { run, busy } = useMutation()
  const [items, setItems] = useState<Ann[]>(value ?? [])
  const upd = (id: string, patch: Partial<Ann>) => setItems((s) => s.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault()
      await run('saveSetting', { p_key: 'announcements', p_value: items.filter((x) => x.text_en.trim() || x.text_ar.trim()).map((x) => ({ ...x, href: x.href?.trim() || null })) })
    }}>
      {items.map((x) => (
        <fieldset key={x.id} className="grid gap-3 rounded-[var(--radius-sm)] border border-line p-3 sm:grid-cols-2">
          <legend className="sr-only">{d.settings.announcement}</legend>
          <input aria-label={`${d.settings.announcement} (EN)`} placeholder={`${d.settings.announcement} (EN)`} dir="ltr" value={x.text_en} onChange={(e) => upd(x.id, { text_en: e.target.value })} className="input a-input" />
          <input aria-label={`${d.settings.announcement} (ع)`} placeholder={`${d.settings.announcement} (ع)`} dir="rtl" value={x.text_ar} onChange={(e) => upd(x.id, { text_ar: e.target.value })} className="input a-input" />
          <input aria-label={d.settings.link} placeholder={d.settings.link} dir="ltr" value={x.href ?? ''} onChange={(e) => upd(x.id, { href: e.target.value })} className="input a-input" />
          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={x.active} onChange={(e) => upd(x.id, { active: e.target.checked })} className="h-4 w-4 accent-[var(--brand)]" />{d.common.active}</label>
            <button type="button" onClick={() => setItems((s) => s.filter((y) => y.id !== x.id))} className="icon-btn h-8 w-8 text-danger" aria-label={d.common.remove}><Trash2 size={15} aria-hidden /></button>
          </div>
        </fieldset>
      ))}
      <div className="flex gap-2">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setItems((s) => [...s, { id: `a${Date.now().toString(36)}`, text_en: '', text_ar: '', href: '', active: true }])}><Plus size={14} aria-hidden />{d.settings.addAnnouncement}</button>
        <button className="btn btn-secondary btn-sm" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.common.save}</button>
      </div>
    </form>
  )
}

export function PurgeButton() {
  const { d, toast } = useAdmin()
  const { run, busy } = useMutation()
  return (
    <button type="button" className="btn btn-secondary btn-sm text-danger" disabled={busy}
      onClick={async () => {
        if (!window.confirm(`${d.settings.purge}\n${d.settings.purgeHint}\n${d.common.irreversible}`)) return
        const res = await run('purgeDemoData', {}, { success: false })
        const r = res?.data as { orders?: number; products?: number } | undefined
        if (r) toast(d.settings.purged.replace('{orders}', String(r.orders ?? 0)).replace('{products}', String(r.products ?? 0)))
      }}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.settings.purge}</button>
  )
}
