'use server'
import { revalidatePath, updateTag } from 'next/cache'
import { CATALOG_TAG } from '@/lib/data/catalog'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient, isServiceConfigured } from '@/lib/supabase/service'
import { dbErrorKey } from '@/lib/request'

export type MutationResult = { ok: true; data?: unknown } | { ok: false; error: string }

/**
 * The dashboard's write operations. Each entry maps to ONE database function, called with the
 * signed-in user's session: the function re-checks the caller's role and validates the input,
 * so this list is a whitelist of endpoints, not a security boundary on its own.
 * `paths` are revalidated after a successful write.
 */
const OPS = {
  changeOrderStatus: { fn: 'change_order_status', paths: ['/admin', '/admin/orders', '/admin/delivery'] },
  addOrderNote: { fn: 'add_order_note', paths: ['/admin/orders'] },
  markCashPaid: { fn: 'mark_cash_paid', paths: ['/admin/orders'] },
  processReturn: { fn: 'process_return', paths: ['/admin', '/admin/orders', '/admin/inventory'] },
  completeRefund: { fn: 'complete_refund', paths: ['/admin/orders'] },
  saveProduct: { fn: 'save_product', paths: ['/admin/products', '/admin/inventory', '/'] },
  archiveProduct: { fn: 'archive_product', paths: ['/admin/products', '/'] },
  deleteProduct: { fn: 'delete_product', paths: ['/admin/products', '/'] },
  saveCategory: { fn: 'save_category', paths: ['/admin/categories', '/'] },
  reorderCategories: { fn: 'reorder_categories', paths: ['/admin/categories', '/'] },
  deleteCategory: { fn: 'delete_category', paths: ['/admin/categories', '/'] },
  saveDiscount: { fn: 'save_discount', paths: ['/admin/promotions', '/'] },
  addStockBatch: { fn: 'add_stock_batch', paths: ['/admin', '/admin/inventory'] },
  adjustStock: { fn: 'adjust_stock', paths: ['/admin', '/admin/inventory'] },
  countStock: { fn: 'count_stock', paths: ['/admin', '/admin/inventory'] },
  setBatchBlock: { fn: 'set_batch_block', paths: ['/admin', '/admin/inventory'] },
  updateInventorySettings: { fn: 'update_inventory_settings', paths: ['/admin/inventory'] },
  writeOffExpired: { fn: 'write_off_expired', paths: ['/admin', '/admin/inventory'] },
  saveSupplier: { fn: 'save_supplier', paths: ['/admin/purchasing'] },
  savePurchaseOrder: { fn: 'save_purchase_order', paths: ['/admin/purchasing'] },
  setPurchaseOrderStatus: { fn: 'set_purchase_order_status', paths: ['/admin/purchasing'] },
  receivePurchase: { fn: 'receive_purchase', paths: ['/admin/purchasing', '/admin/inventory', '/admin'] },
  anonymizeCustomer: { fn: 'anonymize_customer', paths: ['/admin/customers'] },
  saveSetting: { fn: 'save_setting', paths: ['/admin/settings', '/admin', '/'] },
  setStaffRoles: { fn: 'set_staff_roles', paths: ['/admin/settings/team'] },
  purgeDemoData: { fn: 'purge_demo_data', paths: ['/admin', '/'] },
} as const
export type Op = keyof typeof OPS

function revalidate(paths: readonly string[]) {
  // Store pages are cached and read the catalog from the data cache. Every dashboard write can change what
  // customers see (products, prices, stock, settings, the story), so it refreshes the data and all pages at once.
  updateTag(CATALOG_TAG)
  revalidatePath('/[locale]', 'layout')
  for (const p of paths) if (p !== '/') revalidatePath(`/[locale]${p}`, 'layout')
}

export async function mutate(op: Op, args: Record<string, unknown> = {}): Promise<MutationResult> {
  const entry = OPS[op]
  if (!entry) return { ok: false, error: 'invalid_request' }
  const supabase = await createClient()
  const { data, error } = await supabase.rpc(entry.fn, args)
  if (error) return { ok: false, error: dbErrorKey(error) }
  revalidate(entry.paths)
  return { ok: true, data }
}

/**
 * Creates a team member's login (needs the service-role key, server-side only) after verifying —
 * with the caller's own session — that the caller is an admin. Roles are then granted with the
 * caller's session through set_staff_roles, so the database audits who granted them.
 */
const newMember = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(10).max(72),
  full_name: z.string().trim().min(1).max(100),
  roles: z.array(z.enum(['admin', 'staff', 'warehouse'])).min(1),
})
export async function createTeamMember(input: z.input<typeof newMember>): Promise<MutationResult> {
  const parsed = newMember.safeParse(input)
  if (!parsed.success) {
    const f = String(parsed.error.issues[0]?.path[0] ?? '')
    return { ok: false, error: f === 'password' ? 'weak_password' : f === 'email' ? 'invalid_email' : 'invalid_request' }
  }
  const supabase = await createClient()
  const { data: isAdmin } = await supabase.rpc('is_admin')
  if (!isAdmin) return { ok: false, error: 'forbidden' }
  if (!isServiceConfigured()) return { ok: false, error: 'service_unavailable' }
  const { data, error } = await createServiceClient().auth.admin.createUser({
    email: parsed.data.email, password: parsed.data.password, email_confirm: true,
    user_metadata: { full_name: parsed.data.full_name },
  })
  if (error || !data.user) {
    console.warn('create team member failed:', error?.status, error?.code)
    const code = error?.code ?? ''
    return { ok: false, error: code === 'email_exists' || code === 'user_already_exists' || /already|exists/i.test(error?.message ?? '') ? 'user_exists'
      : code === 'email_address_invalid' ? 'email_rejected' : code === 'weak_password' ? 'weak_password' : 'generic' }
  }
  const { error: roleErr } = await supabase.rpc('set_staff_roles', { p_user_id: data.user.id, p_roles: parsed.data.roles })
  if (roleErr) return { ok: false, error: dbErrorKey(roleErr) }
  revalidatePath('/[locale]/admin/settings/team', 'page')
  return { ok: true }
}

/** Uploads a catalog image to the public "media" bucket as the signed-in user (storage RLS: admins only). */
const MAX_BYTES = 5 * 1024 * 1024
export async function uploadMedia(form: FormData): Promise<MutationResult> {
  const file = form.get('file')
  const folder = String(form.get('folder') ?? 'products').replace(/[^a-z-]/g, '') || 'products'
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_BYTES || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    return { ok: false, error: 'upload_failed' }
  }
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${folder}/${crypto.randomUUID()}.${ext}`
  const supabase = await createClient()
  const { error } = await supabase.storage.from('media').upload(path, file, { contentType: file.type, upsert: false, cacheControl: '31536000' })
  if (error) return { ok: false, error: /row-level|policy|unauthor|403/i.test(error.message) ? 'forbidden' : 'upload_failed' }
  return { ok: true, data: path }
}

/**
 * Team member accounts (admins only, service-role key server-side): set a new password, or delete the login.
 * Both act only on current team members, never on the caller, so a customer's account can't be touched from here.
 */
const memberId = z.string().uuid()
async function teamMemberTarget(userId: unknown): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const parsed = memberId.safeParse(userId)
  if (!parsed.success) return { ok: false, error: 'invalid_request' }
  const supabase = await createClient()
  const [{ data: isAdmin }, { data: { user } }] = await Promise.all([supabase.rpc('is_admin'), supabase.auth.getUser()])
  if (!isAdmin || !user) return { ok: false, error: 'forbidden' }
  if (user.id === parsed.data) return { ok: false, error: 'not_self' }
  if (!isServiceConfigured()) return { ok: false, error: 'service_unavailable' }
  const { data: staff } = await supabase.rpc('admin_staff')
  if (!(staff as { user_id: string }[] | null)?.some((m) => m.user_id === parsed.data)) return { ok: false, error: 'not_found' }
  return { ok: true, id: parsed.data }
}

export async function setMemberPassword(input: { user_id: string; password: string }): Promise<MutationResult> {
  if (!newMember.shape.password.safeParse(input.password).success) return { ok: false, error: 'weak_password' }
  const target = await teamMemberTarget(input.user_id)
  if (!target.ok) return target
  const { error } = await createServiceClient().auth.admin.updateUserById(target.id, { password: input.password })
  if (error) {
    console.warn('set member password failed:', error.status, error.code)
    return { ok: false, error: error.code === 'weak_password' ? 'weak_password' : 'generic' }
  }
  return { ok: true }
}

export async function deleteMember(input: { user_id: string }): Promise<MutationResult> {
  const target = await teamMemberTarget(input.user_id)
  if (!target.ok) return target
  // Roles go first, with the caller's session: the database audits it and refuses to remove the last admin.
  const supabase = await createClient()
  const { error: roleErr } = await supabase.rpc('set_staff_roles', { p_user_id: target.id, p_roles: [] })
  if (roleErr) return { ok: false, error: dbErrorKey(roleErr) }
  // Orders, notes and purchases keep their rows (their user link becomes empty); the login, profile and saved addresses go.
  const { error } = await createServiceClient().auth.admin.deleteUser(target.id)
  if (error) {
    console.warn('delete member failed:', error.status, error.code)
    return { ok: false, error: 'generic' }
  }
  revalidatePath('/[locale]/admin/settings/team', 'page')
  return { ok: true }
}
