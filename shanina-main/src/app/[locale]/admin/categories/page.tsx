import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc } from '@/lib/admin/rpc'
import { Empty, PageHeader, Panel } from '@/components/admin/ui'
import { CategoryDialog, CategoryList, type Category } from '@/components/admin/categories'

export default async function CategoriesPage({ params }: PageProps<'/[locale]/admin/categories'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const s = await requireRole(locale, 'team')
  const d = getAdminDictionary(locale)
  const items = await rpc<Category[]>('admin_categories')
  return (
    <>
      <PageHeader title={d.categories.title} subtitle={d.categories.deleteHint} actions={s.can.admin ? <CategoryDialog /> : undefined} />
      <Panel pad={false} className="max-w-4xl">
        {items.length === 0 ? <Empty text={d.categories.empty} /> : <CategoryList items={items} canEdit={s.can.admin} />}
      </Panel>
    </>
  )
}
