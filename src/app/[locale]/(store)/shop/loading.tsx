import { ProductCardSkeleton } from '@/components/product/product-card'

export default function Loading() {
  return (
    <div className="container-x pb-12 pt-10 md:pt-16" aria-busy="true">
      <div className="skeleton h-4 w-24" />
      <div className="skeleton mt-4 h-14 w-80 max-w-full" />
      <div className="mt-12 grid gap-10 lg:grid-cols-[280px_1fr]">
        <div className="skeleton h-12 rounded-full" />
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => <ProductCardSkeleton key={i} />)}
        </div>
      </div>
    </div>
  )
}
