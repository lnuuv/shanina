// Builds web assets from the official logo (public/brand/logo-original.webp). The logo artwork
// itself is never redrawn or recoloured — only resized and placed on brand-colour grounds.
import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'

const SRC = 'public/brand/logo-original.webp'
await mkdir('public/brand', { recursive: true })
await mkdir('src/app', { recursive: true })

await sharp(SRC).resize(512, 512).webp({ quality: 90 }).toFile('public/brand/logo.webp')
await sharp(SRC).resize(256, 256).webp({ quality: 90 }).toFile('public/brand/logo-256.webp')
await sharp(SRC).resize(192, 192).png().toFile('public/brand/icon-192.png')
await sharp(SRC).resize(512, 512).png().toFile('public/brand/icon-512.png')
// Maskable icon: logo inside the safe zone on cream.
const inner = await sharp(SRC).resize(380, 380).png().toBuffer()
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#FBF8F1' } })
  .composite([{ input: inner, gravity: 'center' }]).png().toFile('public/brand/icon-maskable-512.png')
// App Router file conventions
await sharp(SRC).resize(64, 64).png().toFile('src/app/icon.png')
const apple = await sharp(SRC).resize(150, 150).png().toBuffer()
await sharp({ create: { width: 180, height: 180, channels: 4, background: '#FBF8F1' } })
  .composite([{ input: apple, gravity: 'center' }]).png().toFile('src/app/apple-icon.png')

// Open Graph: logo on the deep pasture green with a soft cream halo (1200×630).
const og = await sharp(SRC).resize(420, 420).png().toBuffer()
const halo = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <defs><radialGradient id="g" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FBF8F1" stop-opacity=".95"/>
  <stop offset=".55" stop-color="#F4EEDF" stop-opacity=".35"/><stop offset="1" stop-color="#F4EEDF" stop-opacity="0"/></radialGradient></defs>
  <rect width="1200" height="630" fill="#023A1A"/><circle cx="600" cy="315" r="330" fill="url(#g)"/></svg>`)
await sharp(halo).composite([{ input: og, gravity: 'center' }]).png().toFile('public/brand/og.png')
console.log('brand assets written')
