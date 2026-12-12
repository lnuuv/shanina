import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { purchasableItems, suppliers } from '@/lib/admin/purchasing'
import { PageHeader, Panel } from '@/components/admin/ui'
import { PoForm } from '@/components/admin/purchasing'

export default async function NewPoPage({ params }: PageProps<'/[locale]/admin/purchasing/new'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  await requireRole(locale, 'warehouse')
  const d = getAdminDictionary(locale)
  const [sups, items] = await Promise.all([suppliers(), purchasableItems()])
  return (
    <>
      <PageHeader title={d.purchasing.newPo} />
      <Panel className="max-w-5xl"><PoForm suppliers={sups} items={items} /></Panel>
    </>
  )
}
