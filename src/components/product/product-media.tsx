import Image from 'next/image'
import { mediaUrl } from '@/lib/env'
import type { Visual } from '@/lib/types'
import { ProductVisual } from './product-visual'

/** Real photo when uploaded, otherwise the art-directed illustration. */
export function ProductMedia({ image, visual, alt, sizes, priority, className = '', variant = 'card' }: {
  image: string | null | undefined; visual: Visual; alt: string; sizes: string; priority?: boolean; className?: string; variant?: 'card' | 'hero' | 'thumb'
}) {
  const src = mediaUrl(image)
  if (src) return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className={`object-cover ${className}`} />
  return <ProductVisual visual={visual} label={alt} size={variant} className={`absolute inset-0 h-full w-full ${className}`} />
}
