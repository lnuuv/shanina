// Runs every end-to-end suite against a running app (default http://localhost:3000). See docs/TESTING.md.
//   node scripts/e2e/run.mjs [baseUrl] [--reset]
// The suites place real orders and consume real stock, so repeated runs drain the demo inventory.
// --reset (local apps only) first rebuilds the local database (migrations + demo seed) and recreates
// the admin from ADMIN_EMAIL / ADMIN_PASSWORD, giving every run the same starting state.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const dir = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(dir, '../..')
const args = process.argv.slice(2)
const base = args.find((a) => !a.startsWith('--')) || process.env.E2E_BASE_URL || 'http://localhost:3000'

if (args.includes('--reset')) {
  if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) {
    console.error('--reset only runs against a local app and the local database.')
    process.exit(2)
  }
  const email = process.env.ADMIN_EMAIL || 'admin@marj.local'
  const password = process.env.ADMIN_PASSWORD
  if (!password) { console.error('--reset needs ADMIN_PASSWORD to recreate the admin.'); process.exit(2) }
  const port = process.env.PGPORT || '54329'
  console.log('=== resetting the local database (migrations + demo seed) ===')
  const up = spawnSync('bash', [path.join(root, 'scripts/db/local-up.sh'), '--seed'], { stdio: ['ignore', 'inherit', 'pipe'] })
  if (up.status !== 0) { console.error(String(up.stderr)); process.exit(1) }
  const admin = spawnSync(process.execPath, [path.join(root, 'scripts/create-admin.mjs'), email, password, 'Local Admin'],
    { stdio: 'inherit', env: { ...process.env, DATABASE_URL: `postgres://postgres@127.0.0.1:${port}/marj` } })
  if (admin.status !== 0) process.exit(1)
}

let failed = 0
for (const suite of ['storefront.mjs', 'admin.mjs', 'ui.mjs', 'a11y.mjs']) {
  console.log(`\n=== ${suite} (${base}) ===`)
  const r = spawnSync(process.execPath, [path.join(dir, suite), base], { stdio: 'inherit' })
  if (r.status !== 0) failed++
}
process.exit(failed ? 1 : 0)
