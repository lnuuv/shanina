// Automated accessibility audit (axe-core, WCAG 2.1 A + AA rules) of key storefront and dashboard pages,
// in both languages and both themes. Automated rules catch a subset of issues; see docs/TESTING.md.
// usage: ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/e2e/a11y.mjs [baseUrl]
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')

const BASE = (process.argv[2] || process.env.E2E_BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const EMAIL = process.env.ADMIN_EMAIL || 'admin@marj.local'
const PASSWORD = process.env.ADMIN_PASSWORD
const STORE = ['', '/shop', '/product/fresh-milk', '/categories', '/cart', '/checkout', '/track', '/about', '/contact', '/login', '/more']
const ADMIN = ['/admin', '/admin/orders', '/admin/products', '/admin/products/new', '/admin/inventory', '/admin/inventory/report',
  '/admin/delivery', '/admin/analytics', '/admin/settings', '/admin/customers', '/admin/purchasing', '/admin/promotions', '/admin/categories']

let total = 0
const failures = []
async function audit(page, label) {
  await page.addScriptTag({ content: AXE })
  const res = await page.evaluate(async () => {
    const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} :: ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`), count: v.nodes.length }))
  })
  total++
  if (res.length) failures.push({ label, res })
  console.log(`${res.length ? 'FAIL' : 'ok  '}  ${label}${res.length ? ' — ' + res.map((v) => `${v.id}(${v.count})`).join(', ') : ''}`)
  if (process.env.A11Y_VERBOSE) for (const v of res) { console.log(`  ${v.id} [${v.impact}] ×${v.count}`); v.nodes.forEach((n) => console.log(`    - ${n}`)) }
}

const browser = await chromium.launch()
try {
  for (const theme of ['light', 'dark']) {
    for (const locale of ['en', 'ar']) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: theme, reducedMotion: 'reduce' })
      const page = await ctx.newPage()
      // Put one item in the cart so the cart and checkout pages render their full forms.
      await page.goto(`${BASE}/${locale}/product/labneh`, { waitUntil: 'networkidle' })
      await page.locator('main button').filter({ hasText: locale === 'ar' ? /أضف|إضافة/ : /add to cart/i }).first().click()
      await page.keyboard.press('Escape')
      for (const p of STORE) {
        await page.goto(`${BASE}/${locale}${p}`, { waitUntil: 'networkidle' })
        await page.waitForTimeout(300)
        await audit(page, `${theme} ${locale}${p || '/'}`)
      }
      if (PASSWORD) {
        await page.goto(`${BASE}/${locale}/login?next=/${locale}/admin`, { waitUntil: 'networkidle' })
        await page.fill('input[name="email"]', EMAIL)
        await page.fill('input[name="password"]', PASSWORD)
        await page.locator('main form button[type="submit"], main form button:not([type])').first().click()
        await page.waitForURL((u) => new URL(u).pathname.startsWith(`/${locale}/admin`), { timeout: 20000 })
        const firstOrder = async () => {
          await page.goto(`${BASE}/${locale}/admin/orders`, { waitUntil: 'networkidle' })
          return page.locator('table a[href*="/admin/orders/"]').first().getAttribute('href')
        }
        for (const p of [...ADMIN, await firstOrder()]) {
          await page.goto(p.startsWith('/') && !p.startsWith(`/${locale}/`) ? `${BASE}/${locale}${p}` : `${BASE}${p}`, { waitUntil: 'networkidle' })
          await page.waitForTimeout(300)
          await audit(page, `${theme} ${locale}${p.replace(`/${locale}`, '')}`)
        }
      }
      await ctx.close()
    }
  }
  // Mobile layout (bottom navigation, cart page instead of drawer).
  for (const locale of ['en', 'ar']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    for (const p of ['', '/shop', '/product/fresh-milk', '/cart', '/more']) {
      await page.goto(`${BASE}/${locale}${p}`, { waitUntil: 'networkidle' })
      await page.waitForTimeout(300)
      await audit(page, `mobile ${locale}${p || '/'}`)
    }
    await ctx.close()
  }
} finally {
  await browser.close()
}
for (const f of failures) {
  console.log(`\n# ${f.label}`)
  for (const v of f.res) { console.log(`  ${v.id} [${v.impact}] ×${v.count}`); v.nodes.forEach((n) => console.log(`    - ${n}`)) }
}
console.log(`\n${total - failures.length}/${total} pages without WCAG A/AA violations`)
process.exit(failures.length ? 1 : 0)
