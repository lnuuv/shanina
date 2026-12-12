import 'server-only'
import { rpc } from './rpc'
import type { StockOption, Supplier } from '@/components/admin/purchasing'

/** Items that can be purchased: every tracked stock row (product or variant). */
export async function purchasableItems(): Promise<StockOption[]> {
  const inv = await rpc<{ items: (StockOption & { track_stock: boolean; archived: boolean })[] }>('admin_inventory', { p: { filter: 'tracked' } })
  return inv.items.filter((i) => !i.archived).map(({ inventory_id, name_en, name_ar, unit, sku, track_batches }) => ({ inventory_id, name_en, name_ar, unit, sku, track_batches }))
}
export const suppliers = () => rpc<Supplier[]>('admin_suppliers')
