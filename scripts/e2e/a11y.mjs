// Automated accessibility audit (axe-core, WCAG 2.1 A + AA rules) of key storefront and dashboard pages,
// in both languages and both themes. Automated rules catch a subset of issues; see docs/TESTING.md.
// The theme is the visitor's saved choice (cookie): without it the store is dark, whatever the system prefers.
// Checkout needs a customer account: the first pass creates one, the others sign in with it.
// usage: ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/e2e/a11y.mjs [baseUrl]
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { launch, newCustomer, open, register, setTheme, signIn } from './lib.mjs'
const require = createRequire(import.meta.url)
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')

const BASE = (process.argv[2] || process.env.E2E_BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const EMAIL = process.env.ADMIN_EMAIL || 'admin@marj.local'
const PASSWORD = process.env.ADMIN_PASSWORD
const STORE = ['', '/shop', '/product/fresh-milk', '/categories', '/cart', '/track', '/about', '/contact', '/login', '/more', '/privacy', '/terms']
const CUSTOMER = ['/checkout']
const ADMIN = ['/admin', '/admin/orders', '/admin/products', '/admin/products/new', '/admin/inventory', '/admin/inventory/report',
  '/admin/delivery', '/admin/analytics', '/admin/settings', '/admin/customers', '/admin/purchasing', '/admin/promotions', '/admin/categories']

let total = 0
const failures = []
/** Audits the open page. `expect` guards against auditing the wrong thing: another theme, or the page a redirect led to. */
async function audit(page, label, expect) {
  await page.addScriptTag({ content: AXE })
  const res = await page.evaluate(async () => {
    const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} :: ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`), count: v.nodes.length }))
  })
  const theme = await page.evaluate(() => document.documentElement.dataset.theme)
  const path = new URL(page.url()).pathname
  if (expect.theme && theme !== expect.theme) res.unshift({ id: `audited-${theme}-theme`, impact: 'setup', nodes: [`expected ${expect.theme}`], count: 1 })
  if (expect.path && path !== expect.path) res.unshift({ id: 'redirected', impact: 'setup', nodes: [`expected ${expect.path}, got ${path}`], count: 1 })
  total++
  if (res.length) failures.push({ label, res })
  console.log(`${res.length ? 'FAIL' : 'ok  '}  ${label}${res.length ? ' — ' + res.map((v) => `${v.id}(${v.count})`).join(', ') : ''}`)
  if (process.env.A11Y_VERBOSE) for (const v of res) { console.log(`  ${v.id} [${v.impact}] ×${v.count}`); v.nodes.forEach((n) => console.log(`    - ${n}`)) }
}

const browser = await launch()
const customer = newCustomer('a11y')
let registered = false
try {
  for (const theme of ['light', 'dark']) {
    for (const locale of ['en', 'ar']) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })
      await setTheme(ctx, BASE, theme)
      const page = await ctx.newPage()
      const visit = async (p, label = p) => {
        const path = p.startsWith(`/${locale}/`) ? p : `/${locale}${p}`
        await open(page, `${BASE}${path}`)
        await page.waitForTimeout(300)
        await audit(page, `${theme} ${locale}${label.replace(`/${locale}`, '') || '/'}`, { theme, path })
      }
      // Put one item in the cart so the cart and checkout pages render their full forms.
      await open(page, `${BASE}/${locale}/product/labneh`)
      await page.locator('main button').filter({ hasText: locale === 'ar' ? /أضف|إضافة/ : /add to cart/i }).first().click()
      await page.keyboard.press('Escape')
      for (const p of STORE) await visit(p)

      // Signed in as a customer (created on the first pass).
      const checkout = `/${locale}/checkout`
      if (registered) await signIn(page, BASE, locale, customer, checkout)
      else await register(page, BASE, locale, customer, checkout)
      await page.waitForURL((u) => new URL(u).pathname === checkout, { timeout: 20000 })
      registered = true
      for (const p of CUSTOMER) await visit(p)
      await ctx.clearCookies({ name: /^sb-/ }) // sign out before the dashboard sign-in

      if (PASSWORD) {
        await signIn(page, BASE, locale, { email: EMAIL, password: PASSWORD }, `/${locale}/admin`)
        await page.waitForURL((u) => new URL(u).pathname.startsWith(`/${locale}/admin`), { timeout: 20000 })
        const firstOrder = async () => {
          await open(page, `${BASE}/${locale}/admin/orders`)
          return page.locator('table a[href*="/admin/orders/"]').first().getAttribute('href')
        }
        for (const p of [...ADMIN, await firstOrder()]) await visit(p)
      }
      await ctx.close()
    }
  }
  // Mobile layout (bottom navigation, cart page instead of drawer), in both themes.
  for (const theme of ['light', 'dark']) {
    for (const locale of ['en', 'ar']) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
      await setTheme(ctx, BASE, theme)
      const page = await ctx.newPage()
      for (const p of ['', '/shop', '/product/fresh-milk', '/cart', '/more']) {
        await open(page, `${BASE}/${locale}${p}`)
        await page.waitForTimeout(300)
        await audit(page, `mobile ${theme} ${locale}${p || '/'}`, { theme, path: `/${locale}${p}` })
      }
      await ctx.close()
    }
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
