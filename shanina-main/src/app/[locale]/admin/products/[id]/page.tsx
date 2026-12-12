import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ExternalLink } from 'lucide-react'
import { isLocale, pick } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc, RpcError } from '@/lib/admin/rpc'
import { PageHeader } from '@/components/admin/ui'
import { ProductForm, type ProductDetail } from '@/components/admin/product-form'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function EditProductPage({ params }: PageProps<'/[locale]/admin/products/[id]'>) {
  const { locale, id } = await params
  if (!isLocale(locale) || !UUID.test(id)) notFound()
  await requireRole(locale, 'admin')
  const d = getAdminDictionary(locale)
  let product: ProductDetail
  try { product = await rpc<ProductDetail>('admin_product', { p_id: id }) } catch (e) {
    if (e instanceof RpcError && e.key !== 'forbidden') notFound()
    throw e
  }
  const cats = await rpc<{ id: string; name_en: string; name_ar: string }[]>('admin_categories')
  return (
    <>
      <PageHeader title={pick(product, 'name', locale)} subtitle={product.is_active ? undefined : d.products.stateArchived}
        actions={product.is_active ? <Link href={`/${locale}/product/${product.slug}`} target="_blank" className="btn btn-ghost btn-sm"><ExternalLink size={14} aria-hidden />{d.products.viewLive}</Link> : undefined} />
      <ProductForm key={product.id + String(product.is_active)} product={product} categories={cats} />
    </>
  )
}
