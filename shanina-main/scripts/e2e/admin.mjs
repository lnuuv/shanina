// End-to-end dashboard flow against a running app + database (see docs/TESTING.md).
// Needs an admin login (scripts/create-admin.mjs) and, for the role test, SUPABASE_SERVICE_ROLE_KEY on the server.
// usage: ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/e2e/admin.mjs [baseUrl]
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const BASE = process.argv[2] || 'http://localhost:3000'
const EMAIL = process.env.ADMIN_EMAIL || 'admin@marj.local'
const PASSWORD = process.env.ADMIN_PASSWORD || 'local-admin-pass-1'
const results = []
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'ok    ' : 'FAIL  '} ${name}${detail ? ` — ${detail}` : ''}`) }
const stamp = Date.now().toString(36)

async function login(page, email, password, locale = 'en') {
  await page.goto(`${BASE}/${locale}/login?next=/${locale}/admin`, { waitUntil: 'networkidle' })
  await page.fill('input[name="email"]', email)
  await page.fill('input[name="password"]', password)
  await page.locator('main form button[type="submit"], main form button:not([type])').first().click()
  await page.waitForURL((u) => new URL(u).pathname.startsWith(`/${locale}/admin`), { timeout: 20000 })
}

/** Polls until fn() is truthy (UI re-renders after server refreshes). */
async function until(fn, timeout = 8000) {
  const end = Date.now() + timeout
  while (Date.now() < end) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 250)) }
  return false
}

const browser = await chromium.launch()
try {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !/hmr|WebSocket|status of 40[34]/i.test(m.text())) errors.push(m.text()) })
  page.on('dialog', (dlg) => dlg.type() === 'prompt' ? dlg.accept('e2e reason') : dlg.accept())

  // Unauthenticated access is redirected to login.
  await page.goto(`${BASE}/en/admin/orders`, { waitUntil: 'networkidle' })
  check('anonymous visitor is sent to login', new URL(page.url()).pathname === '/en/login')

  await login(page, EMAIL, PASSWORD)
  check('admin lands on Overview', /Welcome back|Good/i.test(await page.locator('h1').first().innerText()))

  // --- Orders: open the newest "New" order, confirm it, add an internal note.
  await page.goto(`${BASE}/en/admin/orders?status=new`, { waitUntil: 'networkidle' })
  const firstOrder = page.locator('table a[href*="/admin/orders/"]').first()
  const reference = (await firstOrder.innerText()).trim()
  await firstOrder.click()
  await page.waitForURL(/\/admin\/orders\/[0-9a-f-]{36}$/)
  const orderUrl = page.url()
  await page.getByRole('button', { name: /Move to Confirmed/ }).click()
  await page.getByText('Confirmed', { exact: true }).first().waitFor()
  await page.waitForTimeout(600)
  const historyText = await page.locator('section[aria-label="History"]').innerText()
  check('order status changed to Confirmed (with history)', /Confirmed/.test(historyText), reference)
  const secret = `internal-${stamp}`
  await page.fill('#note-body', secret)
  await page.getByRole('button', { name: 'Add note' }).click()
  // The list re-renders after the server refresh, so the retrying wait is the assertion.
  check('internal note saved', await page.getByText(secret).waitFor({ timeout: 8000 }).then(() => true, () => false))

  // The customer-facing tracking page never shows internal notes.
  const pub = await browser.newContext()
  const pp = await pub.newPage()
  await pp.goto(`${BASE}/en/track`, { waitUntil: 'networkidle' })
  const phone = (await page.locator('a[href^="tel:"]').first().getAttribute('href')).replace('tel:', '')
  await pp.fill('input[name="reference"]', reference)
  await pp.fill('input[name="phone"]', phone)
  await pp.locator('main form button').click()
  await pp.waitForTimeout(1500)
  const pubText = await pp.locator('main').innerText()
  check('tracking shows the order to its customer', pubText.includes(reference))
  check('tracking does not leak internal notes', !pubText.includes(secret))
  await pub.close()

  // --- Returns: a delivered order with units left to return → return 1 unit (resellable) → refund pending → mark refunded.
  // Earlier runs may have returned everything on some orders, so find one that still has returnable units.
  await page.goto(`${BASE}/en/admin/orders?status=delivered`, { waitUntil: 'networkidle' })
  const delivered = await page.locator('table a[href*="/admin/orders/"]').evaluateAll((as) => as.map((a) => a.href))
  let returnable = false
  for (const href of delivered) {
    await page.goto(href, { waitUntil: 'networkidle' })
    if (await page.locator('input[aria-label^="Qty to return"]').count()) { returnable = true; break }
  }
  const returnReason = `e2e return ${stamp}`
  if (returnable) {
    await page.locator('input[aria-label^="Qty to return"]').first().fill('1')
    await page.locator('section[aria-label="Return items"] input[minlength="2"]').fill(returnReason)
    await page.getByRole('button', { name: 'Process return' }).click()
    check('return processed and listed', await page.getByText(returnReason).first().waitFor({ timeout: 10000 }).then(() => true, () => false))
    const markRefunded = page.getByRole('button', { name: 'Mark refunded' })
    if (await markRefunded.count()) {
      const pending = await markRefunded.count()
      await markRefunded.first().click()
      check('refund marked as completed', await until(async () => (await markRefunded.count()) === pending - 1))
    } else check('refund marked as completed', false, 'no pending refund shown')
  } else {
    check('return processed and listed', false, 'no delivered order with returnable units')
    check('refund marked as completed', false, 'skipped')
  }

  // --- Inventory: write off 1 damaged unit from Fresh Milk 1 L (FEFO) and see the movement.
  await page.goto(`${BASE}/en/admin/inventory?q=fresh`, { waitUntil: 'networkidle' })
  await page.locator('table a[href*="/admin/inventory/"]').first().click()
  await page.waitForURL(/\/admin\/inventory\/[0-9a-f-]{36}$/)
  const before = (await page.locator('table').last().locator('tbody tr').count())
  await page.getByRole('button', { name: 'Write off / adjust' }).click()
  await page.locator('dialog[open] input[name="quantity"]').fill('1')
  await page.locator('dialog[open] input[name="reason"]').fill('e2e: dropped bottle')
  await page.locator('dialog[open] button:not([type="button"])').click()
  await page.getByText('e2e: dropped bottle').first().waitFor({ timeout: 10000 })
  check('damaged write-off recorded in the ledger', (await page.locator('table').last().locator('tbody tr').count()) >= before)

  // --- Products: create, then delete (no history → hard delete).
  await page.goto(`${BASE}/en/admin/products/new`, { waitUntil: 'networkidle' })
  await page.locator('label:has-text("Name (English)") input').fill(`E2E Cheese ${stamp}`)
  await page.locator('label:has-text("Name (Arabic)") input').fill('جبنة اختبار')
  await page.locator('label:has-text("Base price") input').fill('2.5')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.waitForURL(/\/admin\/products\/[0-9a-f-]{36}$/, { timeout: 15000 })
  check('product created', (await page.locator('h1').innerText()).includes(`E2E Cheese ${stamp}`))
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.waitForURL(/\/admin\/products$/, { timeout: 15000 })
  check('product without history deleted', !(await page.locator('main').innerText()).includes(`E2E Cheese ${stamp}`))

  // --- Settings: online payment cannot be switched on (no provider integrated).
  await page.goto(`${BASE}/en/admin/settings#payment`, { waitUntil: 'networkidle' })
  check('online payment toggle is disabled', await page.locator('input[name="online_enabled"]').isDisabled())

  // --- Roles: a warehouse-only member cannot reach staff/admin pages or change orders.
  await page.goto(`${BASE}/en/admin/settings/team`, { waitUntil: 'networkidle' })
  const add = page.getByRole('button', { name: 'Add team member' })
  if (await add.count()) {
    const email = `wh-${stamp}@example.test`
    await add.click()
    await page.locator('dialog[open] input[name="full_name"]').fill('E2E Warehouse')
    await page.locator('dialog[open] input[name="email"]').fill(email)
    await page.locator('dialog[open] input[name="password"]').fill('warehouse-pass-123')
    await page.locator('dialog[open] label:has-text("Staff") input').uncheck()
    await page.locator('dialog[open] label:has-text("Warehouse") input').check()
    await page.locator('dialog[open] button:not([type="button"])').click()
    await page.getByText(email).waitFor({ timeout: 10000 })
    check('warehouse member created', true)

    const wctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    const wp = await wctx.newPage()
    await login(wp, email, 'warehouse-pass-123')
    const nav = await wp.locator('aside nav, aside').first().innerText()
    check('warehouse nav hides Products/Customers/Settings', !/Products|Customers|Settings/.test(nav) && /Inventory/.test(nav))
    await wp.goto(`${BASE}/en/admin/products`, { waitUntil: 'networkidle' })
    check('warehouse is redirected away from Products', /denied=1/.test(wp.url()))
    await wp.goto(orderUrl, { waitUntil: 'networkidle' })
    check('warehouse sees no status controls on an order', (await wp.getByRole('button', { name: /Move to/ }).count()) === 0)
    await wp.goto(`${BASE}/en/admin/inventory`, { waitUntil: 'networkidle' })
    check('warehouse can open Inventory', (await wp.locator('h1').innerText()).includes('Inventory'))
    await wctx.close()
  } else check('warehouse member created', false, 'SUPABASE_SERVICE_ROLE_KEY not configured on the server — role test skipped')

  // --- Arabic + RTL renders without errors.
  await page.goto(`${BASE}/ar/admin/orders`, { waitUntil: 'networkidle' })
  check('[ar] dashboard renders right-to-left', (await page.locator('html').getAttribute('dir')) === 'rtl')

  check('no runtime errors in the browser', errors.length === 0, errors.slice(0, 3).join(' | '))
} finally {
  await browser.close()
}
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
process.exit(failed.length ? 1 : 0)
