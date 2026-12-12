'use client'
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { CheckCircle2, AlertCircle, X } from 'lucide-react'
import type { AdminDictionary } from '@/lib/i18n/admin'
import type { Locale } from '@/lib/i18n/config'
import type { CurrencySettings } from '@/lib/format'

type Can = { team: boolean; staff: boolean; warehouse: boolean; admin: boolean }
type Toast = { id: number; text: string; tone: 'ok' | 'error' }
type Ctx = { locale: Locale; d: AdminDictionary; can: Can; currency: CurrencySettings; userId: string; toast: (text: string, tone?: Toast['tone']) => void }

const AdminContext = createContext<Ctx | null>(null)

export function AdminProvider({ value, children }: { value: Omit<Ctx, 'toast'>; children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)
  const toast = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = ++seq.current
    setToasts((t) => [...t.slice(-2), { id, text, tone }])
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'error' ? 6000 : 3200)
  }, [])
  const ctx = useMemo(() => ({ ...value, toast }), [value, toast])
  return (
    <AdminContext.Provider value={ctx}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[var(--z-toast)] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} role={t.tone === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-[var(--radius-md)] px-4 py-3 text-sm shadow-lg animate-[rise_0.3s_var(--ease-out-soft)] ${t.tone === 'error' ? 'bg-danger text-on-danger' : 'bg-ink text-bg'}`}>
            {t.tone === 'error' ? <AlertCircle size={17} aria-hidden /> : <CheckCircle2 size={17} aria-hidden />}
            <span className="flex-1">{t.text}</span>
            <button type="button" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} aria-label={value.d.common.close} className="opacity-70 hover:opacity-100"><X size={15} aria-hidden /></button>
          </div>
        ))}
      </div>
    </AdminContext.Provider>
  )
}

export function useAdmin() {
  const v = useContext(AdminContext)
  if (!v) throw new Error('useAdmin outside AdminProvider')
  return v
}
