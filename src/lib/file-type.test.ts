import { describe, expect, it } from 'vitest'
import { imageKind } from './file-type'

const bytes = (...v: number[]) => new Uint8Array(v)
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0))

describe('imageKind', () => {
  it('recognises real images by their first bytes', () => {
    expect(imageKind(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('jpg')
    expect(imageKind(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe('png')
    expect(imageKind(bytes(...ascii('RIFF'), 1, 2, 3, 4, ...ascii('WEBP')))).toBe('webp')
  })
  it('rejects anything else, whatever its name or declared type', () => {
    expect(imageKind(bytes(...ascii('<svg onload=alert(1)>')))).toBeNull()
    expect(imageKind(bytes(...ascii('<html><script>')))).toBeNull()
    expect(imageKind(bytes(...ascii('GIF89a')))).toBeNull()
    expect(imageKind(bytes(0x25, 0x50, 0x44, 0x46))).toBeNull()
    expect(imageKind(bytes())).toBeNull()
  })
})
