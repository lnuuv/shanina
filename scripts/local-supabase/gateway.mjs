#!/usr/bin/env node
// =====================================================================
// Local Supabase gateway — DEVELOPMENT & TESTS ONLY.
//
// The official Supabase stack (Docker images, PostgREST/GoTrue binaries) cannot be downloaded in
// this environment, so this small server emulates the subset of the Supabase HTTP APIs the app
// uses, on top of the REAL local PostgreSQL database with the REAL migrations:
//   • /rest/v1/rpc/<fn>      PostgREST RPC: runs the function as the caller's role (anon /
//                            authenticated / service_role) with request.jwt.claims set — so RLS,
//                            grants and role checks behave exactly as in Supabase.
//   • /rest/v1/<table>       read-only selects (simple filters) for completeness.
//   • /auth/v1/*             GoTrue subset: password sign-in, sign-up, refresh, user, logout,
//                            admin create/delete user. HS256 JWTs signed with a local secret.
//   • /storage/v1/*          Storage subset: upload / public download / remove, authorised by
//                            the storage.objects RLS policies in the database.
// Realtime is not emulated (the dashboard falls back to polling).
//
//   node scripts/local-supabase/gateway.mjs [--write-env]
// =====================================================================
import http from 'node:http'
import { randomUUID, randomBytes } from 'node:crypto'
import { mkdir, readFile, writeFile, unlink, stat } from 'node:fs/promises'
import path from 'node:path'
import pg from 'pg'
import { SignJWT, jwtVerify } from 'jose'

const PORT = Number(process.env.GATEWAY_PORT || 54321)
const DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres@127.0.0.1:54329/marj'
const JWT_SECRET = process.env.LOCAL_JWT_SECRET || 'local-dev-jwt-secret-not-for-production-use-0001'
const STORAGE_DIR = path.resolve(process.env.LOCAL_STORAGE_DIR || '.local/storage')
const key = new TextEncoder().encode(JWT_SECRET)
const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 20 })
pool.on('error', (e) => console.error('[gateway] idle client error (database restarted?):', e.message))
const refreshTokens = new Map() // token -> user id

const sign = (claims, ttl = 3600) =>
  new SignJWT(claims).setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setIssuedAt().setIssuer('local-gateway')
    .setExpirationTime(Math.floor(Date.now() / 1000) + ttl).sign(key)

// API keys are deterministic (fixed iat/exp) so .env.local stays valid across restarts.
const apiKey = (role) => new SignJWT({ role, iss: 'local-gateway' }).setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
  .setIssuedAt(1764806400).setExpirationTime(2079993600).sign(key)
const ANON_KEY = await apiKey('anon')
const SERVICE_KEY = await apiKey('service_role')

// ---------------------------------------------------------------- helpers
function send(res, status, body, headers = {}) {
  const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*',
    'access-control-expose-headers': 'content-range', ...headers }
  if (body === undefined || status === 204) { res.writeHead(status, h); return res.end() }
  if (Buffer.isBuffer(body)) { res.writeHead(status, h); return res.end(body) }
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...h })
  res.end(typeof body === 'string' ? body : JSON.stringify(body))
}
async function readBody(req, limit = 6 * 1024 * 1024) {
  const chunks = []; let size = 0
  for await (const c of req) { size += c.length; if (size > limit) throw Object.assign(new Error('payload too large'), { status: 413 }); chunks.push(c) }
  return Buffer.concat(chunks)
}
async function json(req) { const b = await readBody(req); return b.length ? JSON.parse(b.toString()) : {} }

async function claimsFrom(req) {
  const auth = req.headers.authorization?.replace(/^Bearer\s+/i, '') || req.headers.apikey
  if (!auth) return { role: 'anon' }
  try { const { payload } = await jwtVerify(auth, key); return payload }
  catch { const e = new Error('JWT expired or invalid'); e.status = 401; e.code = 'PGRST301'; throw e }
}

/** Runs fn(client) in a transaction as the API role with the JWT claims, like PostgREST. */
async function asRole(claims, fn) {
  const client = await pool.connect()
  try {
    await client.query('begin')
    await client.query("select set_config('role', $1, true), set_config('request.jwt.claims', $2, true)", [claims.role || 'anon', JSON.stringify(claims)])
    const r = await fn(client)
    await client.query('commit')
    return r
  } catch (e) {
    await client.query('rollback').catch(() => {})
    throw e
  } finally { client.release() }
}

function pgError(res, e) {
  const status = e.status || (e.code === '42501' ? 403 : e.code === '42883' || e.code === 'PGRST202' ? 404 : 400)
  send(res, status, { code: e.code || 'P0001', message: e.message, details: e.detail ?? null, hint: e.hint ?? null })
}

// ---------------------------------------------------------------- PostgREST: RPC
const fnCache = new Map()
async function fnSignature(name) {
  if (fnCache.has(name)) return fnCache.get(name)
  const { rows } = await pool.query(
    `select p.proargnames as names, array(select format_type(t, null) from unnest(p.proargtypes) t) as types,
            p.pronargdefaults as ndefaults, format_type(p.prorettype, null) as rettype, p.proretset as retset
       from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = $1`, [name])
  const sig = rows[0] || null
  fnCache.set(name, sig)
  return sig
}

async function rpc(req, res, name) {
  const claims = await claimsFrom(req)
  const sig = await fnSignature(name)
  if (!sig) return send(res, 404, { code: 'PGRST202', message: `Could not find the function public.${name}`, details: null, hint: null })
  const args = req.method === 'GET' ? Object.fromEntries(new URL(req.url, 'http://x').searchParams) : await json(req)
  const parts = []; const values = []
  for (const [i, n] of (sig.names || []).entries()) {
    if (!(n in args)) continue
    const type = sig.types[i]
    let v = args[n]
    if (v !== null && (type === 'jsonb' || type === 'json')) v = JSON.stringify(v)
    values.push(v)
    parts.push(`${n} => $${values.length}::${type}`)
  }
  const call = `public.${name}(${parts.join(', ')})`
  const sql = sig.retset ? `select * from ${call} as r` : `select ${call} as r`
  try {
    const rows = await asRole(claims, (c) => c.query(sql, values).then((r) => r.rows))
    if (sig.rettype === 'void') return send(res, 204)
    if (sig.retset) return send(res, 200, rows.map((r) => (Object.keys(r).length === 1 ? r[Object.keys(r)[0]] : r)))
    return send(res, 200, JSON.stringify(rows[0]?.r ?? null))
  } catch (e) { pgError(res, e) }
}

// ---------------------------------------------------------------- PostgREST: simple reads
const ident = (s) => { if (!/^[a-z_][a-z0-9_]*$/i.test(s)) throw Object.assign(new Error('bad identifier'), { status: 400 }); return `"${s}"` }
async function select(req, res, table) {
  const claims = await claimsFrom(req)
  const url = new URL(req.url, 'http://x')
  const cols = (url.searchParams.get('select') || '*').split(',').map((c) => (c.trim() === '*' ? '*' : ident(c.trim()))).join(', ')
  const where = []; const values = []
  for (const [k, v] of url.searchParams) {
    if (['select', 'order', 'limit', 'offset'].includes(k)) continue
    const m = /^(eq|neq|gt|gte|lt|lte|is|in)\.(.*)$/.exec(v)
    if (!m) continue
    const op = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' }[m[1]]
    if (m[1] === 'is') where.push(`${ident(k)} is ${m[2] === 'null' ? 'null' : m[2] === 'true' ? 'true' : 'false'}`)
    else if (m[1] === 'in') { values.push(m[2].replace(/^\(|\)$/g, '').split(',')); where.push(`${ident(k)}::text = any($${values.length})`) }
    else { values.push(m[2]); where.push(`${ident(k)}::text ${op} $${values.length}`) }
  }
  const order = url.searchParams.get('order')?.split(',').map((o) => { const [c, d] = o.split('.'); return `${ident(c)} ${d === 'desc' ? 'desc' : 'asc'}` }).join(', ')
  const limit = Math.min(Number(url.searchParams.get('limit') || 1000), 1000)
  const offset = Number(url.searchParams.get('offset') || 0)
  const sql = `select ${cols} from public.${ident(table)}${where.length ? ` where ${where.join(' and ')}` : ''}${order ? ` order by ${order}` : ''} limit ${limit} offset ${offset}`
  try {
    const rows = await asRole(claims, (c) => c.query(sql, values).then((r) => r.rows))
    const single = (req.headers.accept || '').includes('vnd.pgrst.object')
    send(res, 200, single ? rows[0] ?? null : rows)
  } catch (e) { pgError(res, e) }
}

// ---------------------------------------------------------------- GoTrue subset
function userJson(u) {
  return {
    id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, phone: '',
    email_confirmed_at: u.email_confirmed_at, confirmed_at: u.email_confirmed_at, last_sign_in_at: u.last_sign_in_at,
    app_metadata: { provider: 'email', providers: ['email'], ...(u.raw_app_meta_data || {}) },
    user_metadata: u.raw_user_meta_data || {}, identities: [], created_at: u.created_at, updated_at: u.updated_at, is_anonymous: false,
  }
}
async function session(u) {
  const now = Math.floor(Date.now() / 1000)
  const access_token = await sign({ sub: u.id, role: 'authenticated', aud: 'authenticated', email: u.email, session_id: randomUUID(),
    app_metadata: { provider: 'email' }, user_metadata: u.raw_user_meta_data || {}, is_anonymous: false })
  const refresh_token = randomBytes(24).toString('base64url')
  refreshTokens.set(refresh_token, u.id)
  return { access_token, token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token, user: userJson(u) }
}
const authError = (res, status, code, msg) => send(res, status, { code: status, error_code: code, msg, error: code, error_description: msg })

async function auth(req, res, sub) {
  const url = new URL(req.url, 'http://x')
  if (sub === 'token' && req.method === 'POST') {
    const body = await json(req)
    const grant = url.searchParams.get('grant_type')
    if (grant === 'password') {
      const { rows } = await pool.query(
        `update auth.users set last_sign_in_at = now() where lower(email) = lower($1) and encrypted_password = crypt($2, encrypted_password) returning *`,
        [String(body.email || ''), String(body.password || '')])
      if (!rows[0]) return authError(res, 400, 'invalid_credentials', 'Invalid login credentials')
      return send(res, 200, await session(rows[0]))
    }
    if (grant === 'refresh_token') {
      const id = refreshTokens.get(body.refresh_token)
      if (!id) return authError(res, 400, 'refresh_token_not_found', 'Invalid Refresh Token')
      refreshTokens.delete(body.refresh_token)
      const { rows } = await pool.query('select * from auth.users where id = $1', [id])
      if (!rows[0]) return authError(res, 400, 'user_not_found', 'User not found')
      return send(res, 200, await session(rows[0]))
    }
    return authError(res, 400, 'unsupported_grant_type', 'unsupported grant type')
  }
  if (sub === 'signup' && req.method === 'POST') {
    const body = await json(req)
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email || '') || String(body.password || '').length < 8) return authError(res, 422, 'validation_failed', 'Invalid email or weak password')
    try {
      const { rows } = await pool.query(
        `insert into auth.users (email, encrypted_password, raw_user_meta_data, email_confirmed_at) values (lower($1), crypt($2, gen_salt('bf')), $3, now()) returning *`,
        [body.email, body.password, JSON.stringify(body.data || {})])
      return send(res, 200, await session(rows[0]))
    } catch (e) {
      if (e.code === '23505') return authError(res, 422, 'user_already_exists', 'User already registered')
      throw e
    }
  }
  if (sub === 'user' && req.method === 'GET') {
    const claims = await claimsFrom(req).catch(() => null)
    if (!claims?.sub) return authError(res, 401, 'no_authorization', 'This endpoint requires a valid Bearer token')
    const { rows } = await pool.query('select * from auth.users where id = $1', [claims.sub])
    if (!rows[0]) return authError(res, 404, 'user_not_found', 'User not found')
    return send(res, 200, userJson(rows[0]))
  }
  if (sub === 'logout') return send(res, 204)
  if (sub.startsWith('admin/users')) {
    const claims = await claimsFrom(req)
    if (claims.role !== 'service_role') return authError(res, 403, 'not_admin', 'User not allowed')
    const id = sub.split('/')[2]
    if (req.method === 'POST' && !id) {
      const body = await json(req)
      try {
        const { rows } = await pool.query(
          `insert into auth.users (email, encrypted_password, raw_user_meta_data, email_confirmed_at)
           values (lower($1), case when $2::text is null then null else crypt($2, gen_salt('bf')) end, $3, case when $4 then now() end) returning *`,
          [body.email, body.password ?? null, JSON.stringify(body.user_metadata || {}), body.email_confirm !== false])
        return send(res, 200, userJson(rows[0]))
      } catch (e) {
        if (e.code === '23505') return authError(res, 422, 'email_exists', 'A user with this email address has already been registered')
        throw e
      }
    }
    if (req.method === 'DELETE' && id) {
      await pool.query('delete from auth.users where id = $1', [id]).catch((e) => { throw Object.assign(e, { status: 400 }) })
      return send(res, 200, {})
    }
    if (req.method === 'GET' && id) {
      const { rows } = await pool.query('select * from auth.users where id = $1', [id])
      return rows[0] ? send(res, 200, userJson(rows[0])) : authError(res, 404, 'user_not_found', 'User not found')
    }
  }
  if (sub === 'settings') return send(res, 200, { external: { email: true }, disable_signup: false, mailer_autoconfirm: true })
  return authError(res, 404, 'not_found', 'Not found')
}

// ---------------------------------------------------------------- Storage subset
async function storage(req, res, sub) {
  const pub = /^object\/public\/([^/]+)\/(.+)$/.exec(sub)
  if (pub && (req.method === 'GET' || req.method === 'HEAD')) {
    const [, bucket, name] = pub
    const { rows } = await pool.query('select public from storage.buckets where id = $1', [bucket])
    if (!rows[0]?.public) return send(res, 404, { error: 'not_found' })
    const file = path.join(STORAGE_DIR, bucket, path.normalize(decodeURIComponent(name)).replace(/^(\.\.[/\\])+/, ''))
    try {
      const data = await readFile(file)
      const meta = JSON.parse(await readFile(`${file}.meta.json`, 'utf8').catch(() => '{}'))
      return send(res, 200, data, { 'content-type': meta.mimetype || 'application/octet-stream', 'cache-control': 'public, max-age=3600' })
    } catch { return send(res, 404, { error: 'not_found', message: 'Object not found' }) }
  }
  const up = /^object\/([^/]+)\/(.+)$/.exec(sub)
  if (up && (req.method === 'POST' || req.method === 'PUT')) {
    const [, bucket, rawName] = up
    const name = decodeURIComponent(rawName)
    if (name.includes('..')) return send(res, 400, { error: 'invalid_key' })
    const claims = await claimsFrom(req)
    const data = await readBody(req)
    const mimetype = (req.headers['content-type'] || 'application/octet-stream').split(';')[0]
    const { rows: b } = await pool.query('select file_size_limit, allowed_mime_types from storage.buckets where id = $1', [bucket])
    if (!b[0]) return send(res, 404, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' })
    if (b[0].file_size_limit && data.length > Number(b[0].file_size_limit)) return send(res, 413, { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' })
    if (b[0].allowed_mime_types && !b[0].allowed_mime_types.includes(mimetype)) return send(res, 415, { statusCode: '415', error: 'invalid_mime_type', message: `mime type ${mimetype} is not supported` })
    try {
      await asRole(claims, (c) => c.query('insert into storage.objects (bucket_id, name, owner, metadata) values ($1, $2, $3, $4)',
        [bucket, name, claims.sub || null, JSON.stringify({ mimetype, size: data.length })]))
    } catch {
      return send(res, 403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' })
    }
    const file = path.join(STORAGE_DIR, bucket, name)
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, data)
    await writeFile(`${file}.meta.json`, JSON.stringify({ mimetype }))
    return send(res, 200, { Key: `${bucket}/${name}`, Id: randomUUID() })
  }
  const del = /^object\/([^/]+)$/.exec(sub)
  if (del && req.method === 'DELETE') {
    const claims = await claimsFrom(req)
    const { prefixes = [] } = await json(req)
    const removed = await asRole(claims, (c) => c.query('delete from storage.objects where bucket_id = $1 and name = any($2) returning name', [del[1], prefixes]).then((r) => r.rows))
    for (const r of removed) {
      const f = path.join(STORAGE_DIR, del[1], r.name)
      await unlink(f).catch(() => {}); await unlink(`${f}.meta.json`).catch(() => {})
    }
    return send(res, 200, removed.map((r) => ({ name: r.name })))
  }
  return send(res, 404, { error: 'not_found' })
}

// ---------------------------------------------------------------- server
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204)
  const { pathname } = new URL(req.url, 'http://x')
  try {
    let m
    if ((m = /^\/rest\/v1\/rpc\/([a-z_][a-z0-9_]*)$/.exec(pathname))) return await rpc(req, res, m[1])
    if ((m = /^\/rest\/v1\/([a-z_][a-z0-9_]*)$/.exec(pathname)) && req.method === 'GET') return await select(req, res, m[1])
    if ((m = /^\/auth\/v1\/(.+)$/.exec(pathname))) return await auth(req, res, m[1])
    if ((m = /^\/storage\/v1\/(.+)$/.exec(pathname))) return await storage(req, res, m[1])
    if (pathname === '/health') return send(res, 200, { ok: true })
    send(res, 404, { message: 'not found' })
  } catch (e) {
    if (!res.headersSent) pgError(res, e)
  }
})

await mkdir(STORAGE_DIR, { recursive: true })
await stat(STORAGE_DIR)
server.listen(PORT, '127.0.0.1', async () => {
  console.log(`local supabase gateway on http://127.0.0.1:${PORT} → ${DATABASE_URL}`)
  if (process.argv.includes('--write-env')) {
    const cookieSecret = randomBytes(32).toString('base64url')
    await writeFile('.env.local', [
      '# Generated by scripts/local-supabase/gateway.mjs --write-env (LOCAL DEVELOPMENT ONLY)',
      'NEXT_PUBLIC_SITE_URL=http://localhost:3000',
      `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:${PORT}`,
      `NEXT_PUBLIC_SUPABASE_ANON_KEY=${ANON_KEY}`,
      `SUPABASE_SERVICE_ROLE_KEY=${SERVICE_KEY}`,
      `ORDER_COOKIE_SECRET=${cookieSecret}`,
      'CLIENT_IP_HEADER=x-forwarded-for',
      '# The emulator has no Realtime: dashboards poll instead.',
      'NEXT_PUBLIC_REALTIME=off', '',
    ].join('\n'))
    console.log('.env.local written')
  }
})
