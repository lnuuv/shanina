/** Shown at once while a page that needs the server (account, checkout, tracking…) is on its way. */
export default function Loading() {
  return (
    <div className="container-x pb-16 pt-10 md:pt-16" aria-busy="true">
      <div className="skeleton h-4 w-24" />
      <div className="skeleton mt-4 h-14 w-96 max-w-full" />
      <div className="skeleton mt-6 h-5 w-[36rem] max-w-full" />
      <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => <div key={i} className="skeleton h-48 rounded-[var(--radius-xl)]" />)}
      </div>
    </div>
  )
}
