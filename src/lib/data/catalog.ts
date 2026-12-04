import 'server-only'
import { cache } from 'react'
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

export const EMPTY_CONFIG: StoreConfig = { settings: {}, order_types: [], zones: [], open_now: true }

/** Store configuration; null when the database is not configured / reachable. */
export const getStoreConfig = cache(async (): Promise<StoreConfig | null> => {
  if (!isSupabaseConfigured()) return null
  try { return await rpc<StoreConfig>('store_config') } catch (e) { console.error('store_config', e); return null }
})

export const getHome = cache(async (): Promise<HomeData | null> => {
  if (!isSupabaseConfigured()) return null
  return rpc<HomeData>('catalog_home')
})

export const getCategories = cache(async (): Promise<Category[]> => {
  if (!isSupabaseConfigured()) return []
  return rpc<Category[]>('catalog_categories')
})

export type CatalogQuery = { q?: string; category?: string; availability?: string; price_min?: string; price_max?: string; sort?: string; limit?: number; offset?: number }

export const getProducts = cache(async (p: CatalogQuery): Promise<CatalogPage | null> => {
  if (!isSupabaseConfigured()) return null
  return rpc<CatalogPage>('catalog_products', { p })
})

export const getProduct = cache(async (slug: string): Promise<ProductDetail | null> => {
  if (!isSupabaseConfigured()) return null
  return rpc<ProductDetail | null>('catalog_product', { p_slug: slug })
})

export const getSitemapData = cache(async (): Promise<{ products: { slug: string; updated_at: string }[]; categories: { slug: string }[] }> => {
  if (!isSupabaseConfigured()) return { products: [], categories: [] }
  try { return await rpc('catalog_sitemap') } catch { return { products: [], categories: [] } }
})
