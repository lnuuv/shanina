#!/usr/bin/env node
// Creates (or reuses) a login and grants it the admin role — for the very first admin only.
// Later team members are added from Dashboard → Settings → Team.
//
//   node scripts/create-admin.mjs owner@example.com 'a-long-temporary-password' "Owner Name"
//
// Needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (to create the login) and
// DATABASE_URL (the Postgres connection string, to grant the role). Without DATABASE_URL the
// script prints the one SQL line to run in the Supabase SQL editor instead.
import { readFileSync, existsSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

for (const f of ['.env.local', '.env']) {
  if (!existsSync(f)) continue
  for (const line of readFileSync(f, 'utf8').split('\n')) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim())
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
}

const [email, password, fullName = 'Store admin'] = process.argv.slice(2)
if (!email || !password || password.length < 10) {
  console.error('usage: node scripts/create-admin.mjs <email> <password (10+ chars)> [full name]')
  process.exit(1)
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) { console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'); process.exit(1) }

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } })
if (error && !/already|exists/i.test(error.message)) { console.error('Could not create the login:', error.message); process.exit(1) }
console.log(data?.user ? `Login created for ${email}.` : `Login for ${email} already exists — reusing it.`)

const sql = `select internal.bootstrap_admin('${email.replace(/'/g, "''")}');`
if (!process.env.DATABASE_URL) {
  console.log(`\nNow grant the admin role — run this once in the Supabase SQL editor:\n\n  ${sql}\n`)
  process.exit(0)
}
const { default: pg } = await import('pg')
const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()
try {
  await client.query('select internal.bootstrap_admin($1)', [email])
  console.log(`Admin role granted to ${email}.`)
} finally {
  await client.end()
}
