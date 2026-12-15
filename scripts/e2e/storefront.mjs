// End-to-end storefront flow against a running app + database (see docs/TESTING.md).
// Orders need a customer account: the English pass creates one at checkout, the Arabic pass signs in with it.
// usage: node scripts/e2e/storefront.mjs [baseUrl] [screenshotDir]
import { launch, newCustomer, open, register, signIn } from './lib.mjs'

const BASE = (process.argv[2] || process.env.E2E_BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const OUT = process.argv[3] || null
const results = []
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'ok    ' : 'FAIL  '} ${name}${detail ? ` — ${detail}` : ''}`) }
const pathOf = (page) => new URL(page.url()).pathname
const until = async (fn, t = 8000) => { const e = Date.now() + t; while (Date.now() < e) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 200)) } return false }

const browser = await launch()
try {
  // Routing (proxy): every page lives under /ar or /en; Arabic unless the visitor chose English.
  {
    const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 900 } })
    const page = await ctx.newPage()
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
    check('root opens in Arabic whatever the browser language (Accept-Language en → /ar)', pathOf(page) === '/ar')
    await page.goto(`${BASE}/shop`, { waitUntil: 'domcontentloaded' })
    check('unprefixed path keeps its target (/shop → /ar/shop)', pathOf(page) === '/ar/shop')
    await open(page, `${BASE}/ar/shop`)
    await page.locator('header a[hreflang="en"]:visible').first().click()
    check('language link opens the same page in English', await page.waitForURL((u) => new URL(u).pathname === '/en/shop').then(() => true, () => false))
    check('choice of English remembered (cookie)', await until(async () => (await ctx.cookies()).some((c) => c.name === 'mad-locale' && c.value === 'en')))
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
    check('after choosing English, / opens in English', pathOf(page) === '/en')
    const res = await page.goto(`${BASE}/en/no-such-page`, { waitUntil: 'domcontentloaded' })
    check('unknown page → branded 404 with status 404', res.status() === 404 && /not found/i.test(await page.locator('h1').first().innerText()))
    await ctx.close()
    const other = await browser.newContext()
    await other.addCookies([{ name: 'mad-locale', value: 'fr', url: BASE }])
    const op = await other.newPage()
    await op.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
    check('an unsupported saved language falls back to Arabic (/ar)', pathOf(op) === '/ar')
    await other.close()
  }

  const customer = newCustomer('shop')
  for (const locale of ['en', 'ar']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => { if (m.type() === 'error' && !/hmr|WebSocket/i.test(m.text())) errors.push(m.text()) })

    // Shop search (bilingual)
    await open(page, `${BASE}/${locale}/shop?q=${encodeURIComponent(locale === 'ar' ? 'لبنة' : 'labneh')}`)
    const found = await page.locator('main article').count()
    check(`[${locale}] shop search returns labneh products`, found >= 1, `${found} cards`)

    // Product with sizes → choose 2 L, quantity 2 (still signed out: browsing and the cart need no account)
    await open(page, `${BASE}/${locale}/product/fresh-milk`)
    await page.locator('label').filter({ has: page.locator('input[name="variant"]') }).nth(1).click()
    check(`[${locale}] second size selected`, await page.locator('input[name="variant"]').nth(1).isChecked())
    await page.getByRole('button', { name: locale === 'ar' ? 'زيادة الكمية' : 'Increase quantity' }).first().click()
    await page.getByRole('button', { name: locale === 'ar' ? 'أضف إلى السلة' : 'Add to cart', exact: true }).click()
    await page.waitForTimeout(400)
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('mad-cart-v1') || '[]'))
    check(`[${locale}] variant added with quantity 2`, stored.length === 1 && stored[0].quantity === 2 && stored[0].variant_id)

    // Tamper with the client-side price: the server must ignore it.
    await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('mad-cart-v1')); c[0].price = 0.001; localStorage.setItem('mad-cart-v1', JSON.stringify(c)) })

    // Checkout needs an account: a signed-out visitor is sent to sign in, then brought back.
    const checkout = `/${locale}/checkout`
    await open(page, `${BASE}${checkout}`)
    const toLogin = await page.waitForURL((u) => new URL(u).pathname === `/${locale}/login`, { timeout: 15000 }).then(() => true, () => false)
    check(`[${locale}] signed-out checkout asks to sign in (→ /${locale}/login?next=${checkout})`, toLogin && new URL(page.url()).searchParams.get('next') === checkout, page.url())
    if (locale === 'en') await register(page, BASE, locale, customer, checkout)
    else await signIn(page, BASE, locale, customer, checkout)
    const back = await page.waitForURL((u) => new URL(u).pathname === checkout, { timeout: 20000 }).then(() => true, () => false)
    check(`[${locale}] ${locale === 'en' ? 'account created' : 'signed in'} and back at checkout`, back, page.url())
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
    const name = page.locator('input[name="name"]')
    await name.waitFor({ timeout: 15000 })
    // The profile keeps the mobile in international form (+962…), so compare the subscriber digits.
    const filled = { name: await name.inputValue(), phone: await page.locator('input[name="phone"]').inputValue() }
    check(`[${locale}] checkout fills in the account's name and mobile`,
      filled.name === customer.name && filled.phone.replace(/\D/g, '').endsWith(customer.phone.replace(/\D/g, '').slice(1)), JSON.stringify(filled))
    await name.fill(locale === 'ar' ? 'عميل تجريبي' : 'Test Customer')
    // Pickup only: no zone or address fields, no delivery fee.
    check(`[${locale}] checkout shows no delivery zone or address fields`, (await page.locator('select[name="zone_id"], input[name="line1"]').count()) === 0)
    await page.waitForTimeout(1200)
    const totalText = await page.locator('aside dd.text-2xl').innerText()
    check(`[${locale}] checkout total computed by server, ignoring tampered client price (2 × 1.650)`, /3\.300/.test(totalText), totalText)
    const placeBtn = page.getByRole('button', { name: locale === 'ar' ? 'تأكيد الطلب' : 'Place order' })
    // raise to 4 bottles
    await open(page, `${BASE}/${locale}/cart`)
    await page.getByRole('button', { name: locale === 'ar' ? 'زيادة الكمية' : 'Increase quantity' }).first().click()
    await page.getByRole('button', { name: locale === 'ar' ? 'زيادة الكمية' : 'Increase quantity' }).first().click()
    await page.waitForTimeout(300)
    await open(page, `${BASE}${checkout}`)
    await page.locator('input[name="name"]').fill(locale === 'ar' ? 'عميل تجريبي' : 'Test Customer')
    await page.locator('input[name="phone"]').fill('0791234567')
    await page.waitForTimeout(1200)
    const total2 = await page.locator('aside dd.text-2xl').innerText()
    check(`[${locale}] checkout total for 4 × 2 L (6.600, no delivery fee)`, /6\.600/.test(total2), total2)
    if (OUT) await page.screenshot({ path: `${OUT}/e2e-checkout-${locale}.png`, fullPage: true })
    await placeBtn.click()
    await page.waitForURL(/\/order\/MAD-/, { timeout: 20000 })
    const ref = decodeURIComponent(page.url().split('/order/')[1].split('?')[0])
    check(`[${locale}] order placed and confirmation shown`, /^MAD-[0-9A-F]{8}$/.test(ref), ref)
    await page.waitForTimeout(600)
    const cartAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('mad-cart-v1') || '[]'))
    check(`[${locale}] cart cleared after order`, cartAfter.length === 0)
    const confirmTotal = await page.locator('dl dd.num').last().innerText().catch(() => '')
    check(`[${locale}] confirmation shows server total`, /6\.600/.test(confirmTotal), confirmTotal)
    if (OUT) await page.screenshot({ path: `${OUT}/e2e-confirmation-${locale}.png`, fullPage: true })

    // The account lists its orders on the tracking page (no reference or phone needed).
    await open(page, `${BASE}/${locale}/track`)
    check(`[${locale}] the order is listed on the customer's tracking page`, (await page.locator('main').innerText()).includes(ref))

    // Tracking in a fresh context (signed out, no cookie): wrong phone, then right phone
    const ctx2 = await browser.newContext()
    const p2 = await ctx2.newPage()
    await open(p2, `${BASE}/${locale}/track?ref=${ref}`)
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
