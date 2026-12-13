import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Download, Users } from 'lucide-react'
import { isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc } from '@/lib/admin/rpc'
import { onlinePaymentOperational } from '@/lib/payments'
import { PageHeader, Panel } from '@/components/admin/ui'
import { AnnouncementsForm, HoursForm, PurgeButton, SettingsSection } from '@/components/admin/settings'

type J = Record<string, unknown>
type Res = { settings: Record<string, J | null> & { announcements: { id: string; text_en: string; text_ar: string; href?: string | null; active: boolean }[] | null } }

export default async function SettingsPage({ params }: PageProps<'/[locale]/admin/settings'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  await requireRole(locale, 'admin')
  const d = getAdminDictionary(locale)
  const days = getDictionary(locale).contact.days
  const [{ settings: s }, subs] = await Promise.all([rpc<Res>('admin_settings'), rpc<{ unsubscribed_at: string | null }[]>('admin_newsletter')])
  const t = d.settings
  const sec = t.sections
  const online = onlinePaymentOperational()
  const nav: [string, string][] = [['business', sec.business], ['contact', sec.contact], ['hours', sec.hours], ['ordering', sec.ordering], ['payment', sec.payment],
    ['tax', sec.tax], ['story', sec.story], ['seo', sec.seo], ['announcements', sec.announcements], ['inventory', sec.inventory], ['danger', sec.danger]]

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} actions={<Link href={`/${locale}/admin/settings/team`} className="btn btn-secondary btn-sm"><Users size={15} aria-hidden />{d.nav.team}</Link>} />
      <div className="grid gap-8 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <nav aria-label={t.title} className="hidden lg:block">
          <ul className="sticky top-20 space-y-0.5 text-sm">
            {nav.map(([id, label]) => <li key={id}><a href={`#${id}`} className="block rounded-[var(--radius-sm)] px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink">{label}</a></li>)}
          </ul>
        </nav>
        <div className="max-w-3xl space-y-6 [&>section]:scroll-mt-20">
          <Panel id="business" title={sec.business}>
            <SettingsSection settingKey="brand" value={s.brand} fields={[
              { name: 'name_en', label: t.nameEn, dir: 'ltr' }, { name: 'name_ar', label: t.nameAr, dir: 'rtl' },
              { name: 'tagline_en', label: t.taglineEn, dir: 'ltr' }, { name: 'tagline_ar', label: t.taglineAr, dir: 'rtl' },
              { name: 'since', label: t.since, type: 'number', min: 1900, max: 2100 },
            ]} />
          </Panel>
          <Panel id="contact" title={sec.contact}>
            <SettingsSection settingKey="contact" value={s.contact} fields={[
              { name: 'phone', label: t.phone, type: 'tel', dir: 'ltr' }, { name: 'whatsapp', label: t.whatsapp, type: 'tel', dir: 'ltr' },
              { name: 'email', label: t.email, type: 'email', dir: 'ltr' }, { name: 'map_url', label: t.mapUrl, type: 'url', dir: 'ltr' },
              { name: 'address_en', label: t.addressEn, dir: 'ltr' }, { name: 'address_ar', label: t.addressAr, dir: 'rtl' },
              { name: 'map_name', label: t.mapName, dir: 'ltr', wide: true },
              { name: 'map_lat', label: t.mapLat, type: 'number', step: 'any', min: -90, max: 90 }, { name: 'map_lng', label: t.mapLng, type: 'number', step: 'any', min: -180, max: 180 },
            ]} />
            <div className="mt-6 border-t border-line pt-5">
              <p className="mb-3 text-sm font-medium">{t.social}</p>
              <SettingsSection settingKey="social" value={s.social} fields={[
                { name: 'instagram', label: 'Instagram', type: 'url', dir: 'ltr' }, { name: 'facebook', label: 'Facebook', type: 'url', dir: 'ltr' },
                { name: 'tiktok', label: 'TikTok', type: 'url', dir: 'ltr' }, { name: 'x', label: 'X', type: 'url', dir: 'ltr' },
              ]} />
            </div>
          </Panel>
          <Panel id="hours" title={sec.hours}><HoursForm value={s.hours as never} dayNames={days} /></Panel>
          <Panel id="ordering" title={sec.ordering}>
            <SettingsSection settingKey="orders" value={s.orders} fields={[
              { name: 'accepting', label: t.accepting, type: 'checkbox' }, { name: 'enforce_hours', label: t.enforceHours, type: 'checkbox' },
              { name: 'paused_message_en', label: t.pausedEn, dir: 'ltr', wide: true }, { name: 'paused_message_ar', label: t.pausedAr, dir: 'rtl', wide: true },
              { name: 'max_quantity', label: t.maxQty, type: 'number', min: 1 }, { name: 'max_items', label: t.maxItems, type: 'number', min: 1 },
            ]} />
          </Panel>
          <Panel id="payment" title={sec.payment}>
            <SettingsSection settingKey="payment" value={s.payment}
              note={!online ? <p className="rounded-[var(--radius-sm)] bg-warning-soft px-3 py-2 text-sm text-warning">{t.onlineUnavailable}</p> : undefined}
              fields={[{ name: 'cash_enabled', label: t.cash, type: 'checkbox' }, { name: 'online_enabled', label: t.online, type: 'checkbox', disabled: !online }]} />
          </Panel>
          <Panel id="tax" title={sec.tax}>
            <SettingsSection settingKey="tax" value={s.tax} fields={[
              { name: 'rate', label: t.taxRate, type: 'percent', min: 0 }, { name: 'inclusive', label: t.taxInclusive, type: 'checkbox' },
              { name: 'apply_to_fee', label: t.taxApplyFee, type: 'checkbox' }, { name: 'confirmed', label: t.taxConfirmed, type: 'checkbox' },
            ]} />
          </Panel>
          <Panel id="story" title={sec.story}>
            <SettingsSection settingKey="story" value={s.story} fields={[
              { name: 'title_en', label: t.titleEn, dir: 'ltr', wide: true }, { name: 'title_ar', label: t.titleAr, dir: 'rtl', wide: true },
              { name: 'body_en', label: t.bodyEn, type: 'textarea', dir: 'ltr' }, { name: 'body_ar', label: t.bodyAr, type: 'textarea', dir: 'rtl' },
              { name: 'confirmed', label: t.storyConfirmed, type: 'checkbox' },
            ]} />
          </Panel>
          <Panel id="seo" title={sec.seo}>
            <SettingsSection settingKey="seo" value={s.seo} fields={[
              { name: 'title_en', label: t.seoTitleEn, dir: 'ltr', wide: true }, { name: 'title_ar', label: t.seoTitleAr, dir: 'rtl', wide: true },
              { name: 'description_en', label: t.seoDescEn, type: 'textarea', dir: 'ltr' }, { name: 'description_ar', label: t.seoDescAr, type: 'textarea', dir: 'rtl' },
            ]} />
          </Panel>
          <Panel id="announcements" title={sec.announcements}><AnnouncementsForm value={s.announcements} /></Panel>
          <Panel id="inventory" title={sec.inventory}>
            <SettingsSection settingKey="inventory" value={s.inventory} fields={[{ name: 'expiry_alert_days', label: t.expiryAlertDays, type: 'number', min: 0 }]} />
          </Panel>
          <Panel id="danger" title={sec.danger}>
            <p className="mb-4 text-sm text-muted">{t.purgeHint}</p>
            <PurgeButton />
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-sm">
              <span>{t.newsletter}: <span className="num font-medium">{subs.filter((x) => !x.unsubscribed_at).length}</span></span>
              <a href="/api/admin/newsletter" className="btn btn-ghost btn-sm" download><Download size={15} aria-hidden />{t.exportCsv}</a>
            </div>
          </Panel>
        </div>
      </div>
    </>
  )
}
