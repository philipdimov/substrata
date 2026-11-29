import { describe, expect, it } from 'vitest'
import {
  PBKDF2_ITERATIONS,
  KeyMismatchError,
  WrongPasswordError,
  InvalidEnvelopeError,
  decryptJson,
  deriveKey,
  deriveKeyFor,
  encryptJson,
  parseEnvelope,
} from '@/lib/crypto'

describe('crypto', () => {
  it('round-trips JSON and records salt, IV and parameters in the envelope', async () => {
    const dk = await deriveKey('correct horse battery staple')
    const value = { hello: 'world', n: [1, 2, 3], unicode: 'μg — ✓' }
    const env = await encryptJson(dk, value, 'data')
    expect(env.kdf).toMatchObject({ name: 'PBKDF2', hash: 'SHA-256', iterations: PBKDF2_ITERATIONS })
    expect(env.cipher.name).toBe('AES-GCM')
    expect(atob(env.kdf.salt).length).toBe(16)
    expect(atob(env.cipher.iv).length).toBe(12)
    expect(JSON.stringify(env)).not.toContain('world')

    // Another "device" re-derives from the envelope with the same password.
    const again = await deriveKeyFor('correct horse battery staple', parseEnvelope(JSON.stringify(env)))
    expect(await decryptJson(again, env, 'data')).toEqual(value)
  })

  it('uses at least 600,000 iterations and refuses fewer', async () => {
    expect(PBKDF2_ITERATIONS).toBeGreaterThanOrEqual(600_000)
    await expect(deriveKey('pw', undefined, 1000)).rejects.toBeInstanceOf(InvalidEnvelopeError)
  })

  it('uses a fresh IV for every encryption and a fresh salt for every new key', async () => {
    const dk = await deriveKey('pw')
    const a = await encryptJson(dk, { x: 1 }, 'data')
    const b = await encryptJson(dk, { x: 1 }, 'data')
    expect(a.cipher.iv).not.toBe(b.cipher.iv)
    expect(a.ciphertext).not.toBe(b.ciphertext)
    const dk2 = await deriveKey('pw')
    expect(dk2.salt).not.toBe(dk.salt)
  })

  it('rejects a wrong password', async () => {
    const env = await encryptJson(await deriveKey('right'), { secret: 1 }, 'data')
    const wrong = await deriveKeyFor('wrong', env)
    await expect(decryptJson(wrong, env, 'data')).rejects.toBeInstanceOf(WrongPasswordError)
  })

  it('detects a key made with a different salt', async () => {
    const env = await encryptJson(await deriveKey('pw'), {}, 'data')
    await expect(decryptJson(await deriveKey('pw'), env, 'data')).rejects.toBeInstanceOf(KeyMismatchError)
  })

  it('detects tampering', async () => {
    const dk = await deriveKey('pw')
    const env = await encryptJson(dk, { a: 1 }, 'data')
    const bytes = Uint8Array.from(atob(env.ciphertext), (c) => c.charCodeAt(0))
    bytes[0] ^= 1
    const tampered = { ...env, ciphertext: btoa(String.fromCharCode(...bytes)) }
    await expect(decryptJson(dk, tampered, 'data')).rejects.toBeInstanceOf(WrongPasswordError)
  })

  it('will not decrypt a device blob as data', async () => {
    const dk = await deriveKey('pw')
    const env = await encryptJson(dk, { token: 't' }, 'device')
    await expect(decryptJson(dk, env, 'data')).rejects.toBeInstanceOf(InvalidEnvelopeError)
    await expect(decryptJson(dk, { ...env, purpose: 'data' }, 'data')).rejects.toBeInstanceOf(WrongPasswordError)
  })

  it('handles payloads well over 1 MB', async () => {
    const dk = await deriveKey('pw')
    const big = { notes: Array.from({ length: 20_000 }, (_, i) => `entry ${i} ${Math.random()}`.repeat(4)) }
    const env = await encryptJson(dk, big, 'data')
    expect(await decryptJson(dk, env, 'data')).toEqual(big)
  })

  it('rejects things that are not envelopes', () => {
    expect(() => parseEnvelope('not json')).toThrow(InvalidEnvelopeError)
    expect(() => parseEnvelope('{"format":"other"}')).toThrow(InvalidEnvelopeError)
  })
})
