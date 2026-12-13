/** Dashboard list pages (orders, products, customers…): header, filter bar and table rows while the data loads. */
export function TableSkeleton({ rows = 8, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div aria-busy="true" aria-live="polite" className="animate-pulse">
      <div className="mb-2 h-8 w-56 rounded-[var(--radius-sm)] bg-surface-2" />
      <div className="mb-6 h-4 w-80 max-w-full rounded-[var(--radius-sm)] bg-surface-2" />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="h-10 w-64 rounded-[var(--radius-sm)] bg-surface-2" />
        <div className="h-10 w-36 rounded-[var(--radius-sm)] bg-surface-2" />
      </div>
      <div className="card overflow-hidden">
        <div className="flex gap-4 border-b border-line px-5 py-3.5">
          {Array.from({ length: cols }, (_, i) => <div key={i} className="h-3 flex-1 rounded bg-surface-2" />)}
        </div>
        {Array.from({ length: rows }, (_, r) => (
          <div key={r} className="flex items-center gap-4 border-b border-line px-5 py-4 last:border-0">
            {Array.from({ length: cols }, (_, i) => <div key={i} className={`h-3.5 flex-1 rounded bg-surface-2 ${i === 0 ? 'max-w-32' : ''}`} />)}
          </div>
        ))}
      </div>
    </div>
  )
}
