import type { Metadata } from 'next'
import { NotFoundView } from '@/components/layout/not-found-view'

// A 404 never reuses the home page's title; it has no canonical and is kept out of the index.
export const metadata: Metadata = { title: '404 — الصفحة غير موجودة · Page not found', robots: { index: false, follow: true } }

export default function NotFound() {
  return <NotFoundView />
}
