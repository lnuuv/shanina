export default function AdminLoading() {
  return (
    <div aria-busy="true" aria-live="polite" className="animate-pulse">
      <div className="mb-6 h-8 w-56 rounded-[var(--radius-sm)] bg-surface-2" />
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-28 rounded-[var(--radius-md)] bg-surface-2" />)}
      </div>
      <div className="h-80 rounded-[var(--radius-md)] bg-surface-2" />
    </div>
  )
}
