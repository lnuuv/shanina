'use client'
import { useState } from 'react'
import { ProductMedia } from './product-media'
import { useVariantImage } from './variant-image'
import type { Visual } from '@/lib/types'

export function ProductGallery({ images, visual, alt, label }: { images: string[]; visual: Visual; alt: string; label: string }) {
  // The chosen size's own photo (if it has one) leads; picking another size starts from it again.
  const variantImage = useVariantImage()?.image ?? null
  const [sel, setSel] = useState<{ for: string | null; i: number }>({ for: variantImage, i: 0 })
  const i = sel.for === variantImage ? sel.i : 0
  const setI = (n: number) => setSel({ for: variantImage, i: n })
  const ordered = variantImage ? [variantImage, ...images.filter((x) => x !== variantImage)] : images
  const list = ordered.length ? ordered : [null]
  return (
    <div className="space-y-3" role="group" aria-label={label}>
      <div className="relative aspect-square max-h-[52svh] w-full overflow-hidden rounded-[var(--radius-xl)] bg-surface-2 md:max-h-none">
        <ProductMedia image={list[i]} visual={visual} alt={alt} sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 520px" priority variant="hero" />
      </div>
      {list.length > 1 && (
        <div className="flex gap-3 overflow-x-auto scrollbar-none">
          {list.map((src, n) => (
            <button key={n} type="button" onClick={() => setI(n)} aria-current={n === i} aria-label={`${alt} ${n + 1}`}
              className={`relative h-20 w-16 shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-surface-2 ring-offset-2 ring-offset-bg transition ${n === i ? 'ring-2 ring-brand' : 'opacity-70 hover:opacity-100'}`}>
              <ProductMedia image={src} visual={visual} alt="" sizes="64px" variant="thumb" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
