// Shapes returned by the database API (supabase/migrations/*_catalog_api.sql, *_orders.sql).
export type Visual = { form?: 'bottle' | 'carton' | 'tub' | 'jar' | 'block' | string; tone?: string } | null

export type Named = { name_en: string; name_ar: string }

export type StockState = { in_stock: boolean; low_stock: boolean; available?: number | null }

export type ProductCard = Named & {
  id: string; slug: string; description_en: string | null; description_ar: string | null
  image_path: string | null; visual: Visual; size_en: string | null; size_ar: string | null
  /** Priced per kilo; the customer picks the grams. */
  sell_by_weight?: boolean
  price: number; price_from: number; compare_at_price: number | null
  has_variants: boolean; has_options: boolean; default_variant_id: string | null
  is_featured: boolean; is_available: boolean; created_at: string
  category: Named & { slug: string }
  stock: StockState
  rank?: number
}

export type Variant = Named & { id: string; price: number; is_default: boolean; in_stock: boolean; image_path?: string | null }
export type Option = Named & { id: string; price_delta: number; is_default: boolean }
export type OptionGroup = Named & { id: string; key: string; min_select: number; max_select: number | null; options: Option[] }

export type ProductDetail = ProductCard & {
  gallery: string[] | null; attributes: Record<string, unknown>; sku: string | null; updated_at: string
  variants: Variant[]; option_groups: OptionGroup[]; related: ProductCard[]
}

export type Category = Named & {
  id: string; slug: string; description_en: string | null; description_ar: string | null
  image_path: string | null; visual: Visual; product_count: number
}

export type Promotion = { code: string; type: 'percent' | 'fixed'; value: number; min_order: number; title_en: string | null; title_ar: string | null; expires_at: string | null }

export type HomeData = {
  categories: Category[]; featured: ProductCard[]; best_sellers: ProductCard[]; on_sale: ProductCard[]
  new_arrivals: ProductCard[]; promotions: Promotion[]
  /** A product with batch (expiry) tracking has actually received a batch. Missing until the migration that adds it. */
  batch_tracking?: boolean
}

export type CatalogPage = { items: ProductCard[]; total: number; limit: number; offset: number; price_range: { min: number | null; max: number | null } }

export type Zone = Named & { id: string; areas: string[] | null; fee: number; min_order: number; free_delivery_over: number | null; estimated_minutes: number | null }
export type OrderType = Named & { key: string; needs_address: boolean; fee: number; min_order: number; allows_schedule: boolean }

export type Announcement = { id: string; active: boolean; text_en: string; text_ar: string; href?: string | null }

export type StoreSettings = {
  brand?: { name_en: string; name_ar: string; since?: number; tagline_en?: string; tagline_ar?: string; schema_type?: string; logo_path?: string }
  contact?: { phone: string | null; whatsapp: string | null; email: string | null; address_en: string | null; address_ar: string | null; map_url: string | null
    map_name?: string | null; map_lat?: number | null; map_lng?: number | null }
  social?: Record<string, string | null>
  hours?: { timezone?: string; days?: Record<string, { open?: string; close?: string; closed?: boolean }> }
  currency?: { code: string; decimals: number; symbol_en: string; symbol_ar: string }
  tax?: { rate: number; inclusive: boolean; confirmed?: boolean }
  payment?: { cash_enabled: boolean; online_enabled: boolean; provider: string | null }
  orders?: { accepting: boolean; enforce_hours?: boolean; paused_message_en?: string; paused_message_ar?: string; max_quantity?: number; max_items?: number }
  story?: { confirmed: boolean; title_en: string; title_ar: string; body_en: string; body_ar: string }
  announcements?: Announcement[]
  seo?: { title_en: string; title_ar: string; description_en: string; description_ar: string }
  [k: string]: unknown
}

export type StoreConfig = { settings: StoreSettings; order_types: OrderType[]; zones: Zone[]; open_now: boolean }

export type QuoteLine = {
  index: number; ok: boolean; error?: string; available?: number
  product_id: string; variant_id: string | null; quantity: number; weight_grams?: number | null; unit_price?: number; line_total: number
  name_en?: string; name_ar?: string; variant_name_en?: string | null; variant_name_ar?: string | null
  slug?: string; image_path?: string | null; visual?: Visual; option_ids?: string[]
  options?: (Named & { id: string; price_delta: number })[]
}

export type Quote = {
  lines: QuoteLine[]; subtotal: number; fee: number; total: number; currency: string
  discount: { code: string | null; amount: number; error: string | null }
  fulfilment: { order_type?: string; zone_id?: string | null; zone_required?: boolean; min_order?: number; free_delivery_over?: number | null; estimated_minutes?: number | null; fee?: number }
  fulfilment_error: string | null; below_min_order: boolean
  tax: { rate: number; inclusive: boolean; amount: number }
  accepting: boolean; can_checkout: boolean
}

export type PublicOrder = {
  reference: string; created_at: string; updated_at: string; status: string; status_name_en: string; status_name_ar: string
  is_final: boolean; is_cancelled: boolean; order_type: string; order_type_name_en: string; order_type_name_ar: string
  customer_name: string
  delivery: { area: string | null; address: string | null; directions: string | null; notes: string | null; zone_name_en: string | null; zone_name_ar: string | null; estimated_minutes: number | null }
  totals: { subtotal: number; discount: number; fee: number; tax: number; total: number; returned: number }
  tax_inclusive: boolean; currency: string; delivered_at: string | null; cancelled_at: string | null
  payment: { method: string; status: string } | null
  items: (Named & { variant_name_en: string | null; variant_name_ar: string | null; quantity: number; weight_grams?: number | null; returned_quantity: number; unit_price: number; line_total: number; slug: string | null; image_path: string | null; visual: Visual; options: Named[] })[]
  timeline: (Named & { status: string; at: string })[]
  steps: (Named & { key: string })[]
}

export type CartItem = { key: string; product_id: string; variant_id: string | null; option_ids: string[]; quantity: number
  /** Grams per unit, for products sold by weight. */
  weight_grams?: number | null
  // display snapshot (never trusted for pricing)
  slug: string; name_en: string; name_ar: string; variant_name_en?: string | null; variant_name_ar?: string | null
  image_path: string | null; visual: Visual; price: number }
