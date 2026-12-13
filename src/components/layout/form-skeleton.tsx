/** Shown at once while a sign-in or sign-up page (rendered per request) is on its way: the same shape as the form. */
export function FormSkeleton({ fields = 2 }: { fields?: number }) {
  return (
    <div className="container-x grid min-h-[70dvh] place-items-center py-16" aria-busy="true">
      <div className="w-full max-w-md">
        <div className="skeleton h-10 w-48" />
        <div className="skeleton mt-3 mb-8 h-5 w-72 max-w-full" />
        <div className="card space-y-5 p-6 md:p-8">
          {Array.from({ length: fields }, (_, i) => (
            <div key={i}>
              <div className="skeleton h-4 w-28" />
              <div className="skeleton mt-2 h-12 rounded-[var(--radius-sm)]" />
            </div>
          ))}
          <div className="skeleton h-12 rounded-full" />
        </div>
      </div>
    </div>
  )
}
