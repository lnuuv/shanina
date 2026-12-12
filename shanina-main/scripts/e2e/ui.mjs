// Client behaviour that has no server-side effect: theme, announcement dismissal, hero mode,
// cart drawer vs. mobile toast, admin dialog close paths.
// usage: ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/e2e/ui.mjs [baseUrl]
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium, devices } = require('playwright')
const BASE = (process.argv[2] || process.env.E2E_BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const EMAIL = process.env.ADMIN_EMAIL || 'admin@marj.local'
const PASSWORD = process.env.ADMIN_PASSWORD
const results = []
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${info ? ' — ' + info : ''}`) }
const until = async (fn, t = 6000) => { const e = Date.now() + t; while (Date.now() < e) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 150)) } return false }
const browser = await chromium.launch()
const errors = []
try {
  // Desktop: theme, announcement, hero scene, cart drawer
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, colorScheme: 'light' })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto(`${BASE}/en`, { waitUntil: 'networkidle' })
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme)
  check('initial theme follows system (light)', (await theme()) === 'light')
  await page.getByRole('button', { name: /dark/i }).first().click()
  check('toggle → dark', await until(async () => (await theme()) === 'dark'))
  check('toggle label flips to "light"', await until(async () => (await page.getByRole('button', { name: /light/i }).count()) > 0))
  await page.reload({ waitUntil: 'networkidle' })
  check('dark persists after reload (cookie)', (await theme()) === 'dark')
  await page.getByRole('button', { name: /light/i }).first().click()
  check('toggle back → light', await until(async () => (await theme()) === 'light'))

  const bar = page.getByRole('region', { name: /announcement/i })
  check('announcement bar visible', await bar.isVisible())
  await bar.getByRole('button').click()
  check('announcement dismissed', await until(async () => (await bar.count()) === 0))
  await page.reload({ waitUntil: 'networkidle' })
  check('dismissal remembered after reload', await until(async () => (await page.getByRole('region', { name: /announcement/i }).count()) === 0))

  check('hero renders the WebGL scene on capable desktop', await until(async () => (await page.locator('#hero canvas').count()) > 0, 10000))
  check('hero has no 2D stand-in (no svg/img in the stage)', (await page.locator('#hero [role="img"] svg, #hero [role="img"] img').count()) === 0)
  check('hero loading indicator clears once the scene is ready', await until(async () => (await page.locator('#hero [data-hero-loading]').count()) === 0, 15000))

  await page.goto(`${BASE}/en/product/labneh`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /add to cart/i }).first().click()
  check('desktop: add opens the cart drawer', await until(async () => page.locator('dialog.cart-drawer').evaluate((d) => d.open)))
  await page.keyboard.press('Escape')
  check('desktop: Esc closes the drawer', await until(async () => !(await page.locator('dialog.cart-drawer').evaluate((d) => d.open))))
  await page.getByRole('button', { name: /^cart/i }).first().click()
  check('desktop: header button reopens the drawer', await until(async () => page.locator('dialog.cart-drawer').evaluate((d) => d.open)))
  await page.setViewportSize({ width: 600, height: 900 })
  check('shrinking to mobile closes the drawer', await until(async () => !(await page.locator('dialog.cart-drawer').evaluate((d) => d.open))))
  await page.setViewportSize({ width: 1360, height: 900 })
  await page.waitForTimeout(400)
  check('drawer stays closed when widening again', !(await page.locator('dialog.cart-drawer').evaluate((d) => d.open)))
  await ctx.close()

  // Mobile + reduced motion: the hero is still 3D (static); add-to-cart shows a toast, no drawer; toast auto-hides
  const m = await browser.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' })
  const mp = await m.newPage()
  mp.on('pageerror', (e) => errors.push(e.message))
  await mp.goto(`${BASE}/ar`, { waitUntil: 'networkidle' })
  check('mobile + reduced motion: hero renders the 3D scene', await until(async () => (await mp.locator('#hero canvas').count()) > 0, 15000))
  check('mobile: hero has no 2D stand-in', (await mp.locator('#hero [role="img"] svg, #hero [role="img"] img').count()) === 0)
  await mp.goto(`${BASE}/en/product/labneh`, { waitUntil: 'networkidle' })
  await mp.getByRole('button', { name: /add to cart/i }).first().click()
  const toast = mp.locator('[role="status"]').filter({ hasText: /added/i })
  check('mobile: toast shown after add', await until(async () => (await toast.count()) > 0))
  check('mobile: drawer not opened', !(await mp.locator('dialog.cart-drawer').evaluate((d) => d.open)))
  check('mobile: toast hides after ~3s', await until(async () => (await toast.count()) === 0, 6000))
  await mp.goto(`${BASE}/en/cart`, { waitUntil: 'networkidle' })
  check('mobile: cart page shows server-validated total', await until(async () => /JD\s?\d/.test(await mp.locator('main').innerText())))
  await m.close()

  // System dark preference with no saved choice → dark before paint (init script).
  const dk = await browser.newContext({ colorScheme: 'dark' })
  const dp = await dk.newPage()
  await dp.goto(`${BASE}/ar`, { waitUntil: 'domcontentloaded' })
  check('no cookie + system dark → dark theme (ar)', (await dp.evaluate(() => document.documentElement.dataset.theme)) === 'dark')
  await dk.close()

  // Admin dialog: trigger opens; Esc, close button and backdrop click all close; it reopens each time.
  if (!PASSWORD) check('admin dialog checks need ADMIN_PASSWORD', false)
  else {
    const a = await browser.newContext({ viewport: { width: 1360, height: 900 } })
    const ap = await a.newPage()
    ap.on('pageerror', (e) => errors.push(e.message))
    await ap.goto(`${BASE}/en/login?next=/en/admin/categories`, { waitUntil: 'networkidle' })
    await ap.fill('input[name="email"]', EMAIL)
    await ap.fill('input[name="password"]', PASSWORD)
    await ap.locator('main form button[type="submit"], main form button:not([type])').first().click()
    await ap.waitForURL((u) => new URL(u).pathname.startsWith('/en/admin'), { timeout: 20000 })
    await ap.goto(`${BASE}/en/admin/categories`, { waitUntil: 'networkidle' })
    const isOpen = async () => (await ap.locator('dialog[open]').count()) > 0
    const openIt = async () => { await ap.getByRole('button', { name: /new category/i }).first().click(); return until(isOpen) }
    check('admin dialog opens from its trigger', await openIt())
    check('dialog moves focus inside', await ap.evaluate(() => !!document.activeElement?.closest('dialog[open]')))
    await ap.keyboard.press('Escape')
    check('Esc closes the dialog', await until(async () => !(await isOpen())))
    check('reopens after Esc', await openIt())
    await ap.locator('dialog[open]').getByRole('button', { name: 'Close' }).click()
    check('close button closes the dialog', await until(async () => !(await isOpen())))
    check('reopens after close button', await openIt())
    await ap.mouse.click(8, 450) // outside the panel = the dialog's backdrop
    check('backdrop click closes the dialog', await until(async () => !(await isOpen())))
    check('content unmounts when closed', (await ap.locator('dialog.a-dialog:not([open]) form, dialog.a-drawer:not([open]) form').count()) === 0)
    await a.close()
  }
} finally {
  await browser.close()
}
check('no runtime errors', errors.length === 0, errors.slice(0, 3).join(' | '))
console.log(`${results.filter(Boolean).length}/${results.length} behaviour checks passed`)
process.exit(results.every(Boolean) ? 0 : 1)
