// Shared by the end-to-end suites (see docs/TESTING.md): the browser, waiting for a page, and a customer account.
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const playwright = require('playwright')

export const { devices } = playwright

/** Playwright's own Chromium, or an installed browser with E2E_CHANNEL=msedge (or chrome). */
export const launch = () => playwright.chromium.launch({ channel: process.env.E2E_CHANNEL || undefined })

/**
 * Opens a page and waits for the network to go quiet, so the page has hydrated before anything is clicked.
 * Next.js keeps prefetching linked pages in the background, which on a slow machine can keep the network busy
 * for a long time; after `quiet` ms the page counts as ready anyway.
 */
export async function open(page, url, quiet = 15000) {
  const res = await page.goto(url, { waitUntil: 'load', timeout: 60000 })
  await page.waitForLoadState('networkidle', { timeout: quiet }).catch(() => {})
  return res
}

/** The visitor's own theme choice, as the theme toggle saves it (without it the store is dark). */
export const setTheme = (ctx, base, theme) => ctx.addCookies([{ name: 'mad-theme', value: theme, url: base }])

let made = 0
/** A new customer for this run: orders need an account. The address is reserved for tests (example.test). */
export function newCustomer(tag) {
  const id = `${Date.now().toString(36)}${(made++).toString(36)}`
  return { email: `e2e-${tag}-${id}@example.test`, password: `e2e-pass-${id}-9`, name: 'E2E Customer', phone: '0791234567' }
}

const query = (next) => (next ? `?next=${encodeURIComponent(next)}` : '')

/** Fills in the sign-up form, location included, and submits it. The caller waits for where it leads. */
export async function register(page, base, locale, customer, next) {
  await open(page, `${base}/${locale}/register${query(next)}`)
  const form = page.locator('main form')
  await form.locator('input[name="full_name"]').fill(customer.name)
  await form.locator('input[name="phone"]').fill(customer.phone)
  await form.locator('button[aria-haspopup="listbox"]').click()
  await form.getByRole('option').first().click() // the first governorate (Amman)
  const area = form.getByRole('combobox')
  await area.click()
  await form.getByRole('option').first().click()
  await form.locator('input[name="street"]').fill('E2E Street')
  await form.locator('input[name="email"]').fill(customer.email)
  await form.locator('input[name="password"]').fill(customer.password)
  await form.locator('button:not([type])').click()
}

/** Fills in the sign-in form and submits it. The caller waits for where it leads. */
export async function signIn(page, base, locale, { email, password }, next) {
  await open(page, `${base}/${locale}/login${query(next)}`)
  await page.fill('input[name="email"]', email)
  await page.fill('input[name="password"]', password)
  await page.locator('main form button[type="submit"], main form button:not([type])').first().click()
}
