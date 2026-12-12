import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc } from '@/lib/admin/rpc'
import { PageHeader } from '@/components/admin/ui'
import { ProductForm } from '@/components/admin/product-form'

export default async function NewProductPage({ params }: PageProps<'/[locale]/admin/products/new'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  await requireRole(locale, 'admin')
  const d = getAdminDictionary(locale)
  const cats = await rpc<{ id: string; name_en: string; name_ar: string }[]>('admin_categories')
  return (
    <>
      <PageHeader title={d.products.new} />
      <ProductForm categories={cats} />
    </>
  )
}
