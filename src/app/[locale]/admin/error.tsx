'use client'
import { useEffect } from 'react'
import { RotateCcw } from 'lucide-react'
import { useAdmin } from '@/components/admin/provider'

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  const { d } = useAdmin()
  useEffect(() => { console.error(error) }, [error])
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined
  const forbidden = error instanceof Error && /forbidden/.test(error.message)
  return (
    <div role="alert" className="grid min-h-[50dvh] place-items-center text-center">
      <div className="max-w-md">
        <h1 className="text-xl font-semibold">{forbidden ? d.errors.forbidden : d.common.error}</h1>
        {digest && <p className="num mt-2 text-xs text-muted">#{digest}</p>}
        <button type="button" className="btn btn-secondary btn-sm mt-6" onClick={() => retry()}><RotateCcw size={15} aria-hidden />{d.common.refresh}</button>
      </div>
    </div>
  )
}
