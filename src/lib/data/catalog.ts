import 'server-only'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { createClient as createSupabase } from '@supabase/supabase-js'
import { isSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env'
import type { CatalogPage, Category, HomeData, ProductDetail, StoreConfig } from '@/lib/types'

// Catalog reads are public: a cookie-less anon client (no session, cache-friendly).
const anon = cache(() => createSupabase(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } }))

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await anon().rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}

export type CatalogQuery = { q?: string; category?: string; availability?: string; price_min?: string; price_max?: string; sort?: string; limit?: number; offset?: number }

/**
 * Catalog reads are shared by every visitor, so they are kept in the data cache: pages render from memory
 * instead of waiting on the database each time. Entries refresh after CATALOG_TTL seconds, and at once
 * when the dashboard saves anything (it calls updateTag(CATALOG_TAG)). Errors are never cached.
 */
export const CATALOG_TAG = 'catalog'
const CATALOG_TTL = 60
function shared<A extends unknown[], R>(name: string, fn: (...args: A) => Promise<R>) {
  return unstable_cache(fn, [CATALOG_TAG, name], { revalidate: CATALOG_TTL, tags: [CATALOG_TAG] })
}
const storeConfig = shared('store_config', () => rpc<StoreConfig>('store_config'))
const home = shared('catalog_home', () => rpc<HomeData>('catalog_home'))
const categories = shared('catalog_categories', () => rpc<Category[]>('catalog_categories'))
const products = shared('catalog_products', (p: CatalogQuery) => rpc<CatalogPage>('catalog_products', { p }))
const product = shared('catalog_product', (slug: string) => rpc<ProductDetail | null>('catalog_product', { p_slug: slug }))

export const EMPTY_CONFIG: StoreConfig = { settings: {}, order_types: [], zones: [], open_now: true }

/** Store configuration; null when the database is not configured / reachable. */
export const getStoreConfig = cache(async (): Promise<StoreConfig | null> => {
  if (!isSupabaseConfigured()) return null
  try { return await storeConfig() } catch (e) { console.error('store_config', e); return null }
})

export const getHome = cache(async (): Promise<HomeData | null> => {
  if (!isSupabaseConfigured()) return null
  return home()
})

export const getCategories = cache(async (): Promise<Category[]> => {
  if (!isSupabaseConfigured()) return []
  return categories()
})

export const getProducts = cache(async (p: CatalogQuery): Promise<CatalogPage | null> => {
  if (!isSupabaseConfigured()) return null
  return products(p)
})

export const getProduct = cache(async (slug: string): Promise<ProductDetail | null> => {
  if (!isSupabaseConfigured()) return null
  return product(slug)
})

export const getSitemapData = cache(async (): Promise<{ products: { slug: string; updated_at: string }[]; categories: { slug: string }[] }> => {
  if (!isSupabaseConfigured()) return { products: [], categories: [] }
  try { return await rpc('catalog_sitemap') } catch { return { products: [], categories: [] } }
})

/** Live database check for the health endpoint (bypasses the cache). */
export async function databaseReachable(): Promise<boolean> {
  if (!isSupabaseConfigured()) return false
  try { await rpc('store_config'); return true } catch { return false }
}
