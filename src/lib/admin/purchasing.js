import { rpc } from './rpc';
/** Items that can be purchased: every tracked stock row (product or variant). */
export async function purchasableItems() {
    const inv = await rpc('admin_inventory', { p: { filter: 'tracked' } });
    return inv.items.filter((i) => !i.archived).map(({ inventory_id, name_en, name_ar, unit, sku, track_batches }) => ({ inventory_id, name_en, name_ar, unit, sku, track_batches }));
}
export const suppliers = () => rpc('admin_suppliers');
