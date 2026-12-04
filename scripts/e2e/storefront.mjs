// End-to-end storefront flow against a running app + database (see docs/TESTING.md).
// usage: node scripts/e2e/storefront.mjs [baseUrl] [screenshotDir]
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const BASE = process.argv[2] || 'http://localhost:3000'
const OUT = process.argv[3] || null
const results = []
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'ok    ' : 'FAIL  '} ${name}${detail ? ` — ${detail}` : ''}`) }

const browser = await chromium.launch()
try {
  // Routing (proxy): every page lives under /ar or /en.
  {
    const ctx = await browser.newContext({ locale: 'en-US' })
    const page = await ctx.newPage()
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
    check('root redirects to the visitor language (Accept-Language en → /en)', new URL(page.url()).pathname === '/en')
    await page.goto(`${BASE}/shop`, { waitUntil: 'domcontentloaded' })
    check('unprefixed path keeps its target (/shop → /en/shop)', new URL(page.url()).pathname === '/en/shop')
    check('locale cookie remembered', (await ctx.cookies()).some((c) => c.name === 'mad-locale' && c.value === 'en'))
    const res = await page.goto(`${BASE}/en/no-such-page`, { waitUntil: 'domcontentloaded' })
    check('unknown page → branded 404 with status 404', res.status() === 404 && /not found/i.test(await page.locator('h1').first().innerText()))
    await ctx.close()
    const ar = await browser.newContext({ locale: 'fr-FR' })
    const ap = await ar.newPage()
    await ap.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
    check('unsupported language falls back to Arabic (/ar)', new URL(ap.url()).pathname === '/ar')
    await ar.close()
  }

  for (const locale of ['en', 'ar']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => { if (m.type() === 'error' && !/hmr|WebSocket/i.test(m.text())) errors.push(m.text()) })

    // Shop search (bilingual)
    await page.goto(`${BASE}/${locale}/shop?q=${encodeURIComponent(locale === 'ar' ? 'لبنة' : 'labneh')}`, { waitUntil: 'networkidle' })
    const found = await page.locator('main article').count()
    check(`[${locale}] shop search returns labneh products`, found >= 1, `${found} cards`)

    // Product with sizes → choose 2 L, quantity 2
    await page.goto(`${BASE}/${locale}/product/fresh-milk`, { waitUntil: 'networkidle' })
    await page.locator('label').filter({ has: page.locator('input[name="variant"]') }).nth(1).click()
    check(`[${locale}] second size selected`, await page.locator('input[name="variant"]').nth(1).isChecked())
    await page.getByRole('button', { name: locale === 'ar' ? 'زيادة الكمية' : 'Increase quantity' }).first().click()
    await page.getByRole('button', { name: locale === 'ar' ? 'أضف إلى السلة' : 'Add to cart', exact: true }).click()
    await page.waitForTimeout(400)
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('mad-cart-v1') || '[]'))
    check(`[${locale}] variant added with quantity 2`, stored.length === 1 && stored[0].quantity === 2 && stored[0].variant_id)

    // Tamper with the client-side price: the server must ignore it.
    await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('mad-cart-v1')); c[0].price = 0.001; localStorage.setItem('mad-cart-v1', JSON.stringify(c)) })

    await page.goto(`${BASE}/${locale}/checkout`, { waitUntil: 'networkidle' })
    await page.locator('input[name="name"]').fill(locale === 'ar' ? 'عميل تجريبي' : 'Test Customer')
    await page.locator('input[name="phone"]').fill('0791234567')
    const zone = page.locator('select[name="zone_id"]')
    if (await zone.count()) await zone.selectOption({ index: 1 })
    await page.locator('input[name="area"]').fill('Test area')
    await page.locator('input[name="line1"]').fill('Test street 1')
    await page.waitForTimeout(1200)
    const totalText = await page.locator('aside dd.text-2xl').innerText()
    check(`[${locale}] checkout total computed by server, ignoring tampered client price (2 × 1.650 + 1.500)`, /4\.800/.test(totalText), totalText)
    const placeBtn = page.getByRole('button', { name: locale === 'ar' ? 'تأكيد الطلب' : 'Place order' })
    check(`[${locale}] below zone minimum: place order disabled`, await placeBtn.isDisabled())
    // raise to 4 bottles (6.600 ≥ 5.000 minimum)
    await page.goto(`${BASE}/${locale}/cart`, { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: locale === 'ar' ? 'زيادة الكمية' : 'Increase quantity' }).first().click()
    await page.getByRole('button', { name: locale === 'ar' ? 'زيادة الكمية' : 'Increase quantity' }).first().click()
    await page.waitForTimeout(300)
    await page.goto(`${BASE}/${locale}/checkout`, { waitUntil: 'networkidle' })
    await page.locator('input[name="name"]').fill(locale === 'ar' ? 'عميل تجريبي' : 'Test Customer')
    await page.locator('input[name="phone"]').fill('0791234567')
    if (await zone.count()) await zone.selectOption({ index: 1 })
    await page.locator('input[name="area"]').fill('Test area')
    await page.locator('input[name="line1"]').fill('Test street 1')
    await page.waitForTimeout(1200)
    const total2 = await page.locator('aside dd.text-2xl').innerText()
    check(`[${locale}] checkout total for 4 × 2 L (6.600 + 1.500)`, /8\.100/.test(total2), total2)
    if (OUT) await page.screenshot({ path: `${OUT}/e2e-checkout-${locale}.png`, fullPage: true })
    await placeBtn.click()
    await page.waitForURL(/\/order\/MAD-/, { timeout: 20000 })
    const ref = decodeURIComponent(page.url().split('/order/')[1].split('?')[0])
    check(`[${locale}] order placed and confirmation shown`, /^MAD-[0-9A-F]{8}$/.test(ref), ref)
    await page.waitForTimeout(600)
    const cartAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('mad-cart-v1') || '[]'))
    check(`[${locale}] cart cleared after order`, cartAfter.length === 0)
    const confirmTotal = await page.locator('dl dd.num').last().innerText().catch(() => '')
    check(`[${locale}] confirmation shows server total`, /8\.100/.test(confirmTotal), confirmTotal)
    if (OUT) await page.screenshot({ path: `${OUT}/e2e-confirmation-${locale}.png`, fullPage: true })

    // Tracking in a fresh context (no cookie): wrong phone, then right phone
    const ctx2 = await browser.newContext()
    const p2 = await ctx2.newPage()
    await p2.goto(`${BASE}/${locale}/track?ref=${ref}`, { waitUntil: 'networkidle' })
    await p2.locator('input[name="phone"]').fill('0790000000')
    await p2.locator('main form button').click()
    await p2.waitForSelector('[role="alert"]', { timeout: 10000 })
    check(`[${locale}] tracking refuses wrong phone`, (await p2.locator('[role="alert"]').count()) > 0)
    await p2.waitForTimeout(500)
    await p2.locator('input[name="phone"]').fill('+962 79 123 4567')
    await p2.locator('main form button').click()
    await p2.waitForSelector('ol li[aria-current="step"]', { timeout: 15000 }).catch(async (e) => {
      if (OUT) await p2.screenshot({ path: `${OUT}/e2e-track-fail-${locale}.png`, fullPage: true })
      console.log((await p2.locator('main').innerText()).slice(0, 400))
      throw e
    })
    check(`[${locale}] tracking shows timeline with reference + phone (any format)`, true)
    if (OUT) await p2.screenshot({ path: `${OUT}/e2e-track-${locale}.png`, fullPage: true })
    await ctx2.close()

    check(`[${locale}] no runtime errors in the browser`, errors.length === 0, errors.slice(0, 3).join(' | '))
    await ctx.close()
  }
} catch (e) {
  check('flow completed', false, e.message.split('\n')[0])
} finally {
  await browser.close()
}
const failed = results.filter((r) => !r.ok).length
console.log(`\n${results.length - failed}/${results.length} checks passed`)
process.exit(failed ? 1 : 0)
