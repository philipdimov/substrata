/**
 * Password-based encryption using only the Web Crypto API.
 *
 *   key  = PBKDF2-SHA-256(password, random 16-byte salt, ≥600,000 iterations) → AES-256-GCM
 *   blob = AES-GCM(key, fresh random 12-byte IV, gzip(plaintext), additionalData = purpose)
 *
 * The salt, IV, iteration count and purpose are stored in the envelope next to the
 * ciphertext. The password itself is never stored; derived keys are non-extractable.
 */

export const PBKDF2_ITERATIONS = 600_000
const MAX_ITERATIONS = 10_000_000
const SALT_BYTES = 16
const IV_BYTES = 12

export type Purpose = 'data' | 'device'

export interface Envelope {
  format: 'substrata-encrypted'
  v: 1
  purpose: Purpose
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string }
  cipher: { name: 'AES-GCM'; iv: string }
  compression: 'gzip' | 'none'
  ciphertext: string
}

export interface DerivedKey {
  key: CryptoKey
  salt: string // base64
  iterations: number
}

/** Thrown when decryption fails authentication — almost always a wrong password. */
export class WrongPasswordError extends Error {
  constructor() {
    super('Wrong password, or the file was encrypted with a different password.')
    this.name = 'WrongPasswordError'
  }
}

/** Thrown when an envelope was made with a different salt than the key in hand (e.g. password changed elsewhere). */
export class KeyMismatchError extends Error {
  constructor() {
    super('This file was encrypted with a different key. Enter the password again.')
    this.name = 'KeyMismatchError'
  }
}

export class InvalidEnvelopeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidEnvelopeError'
  }
}

// ── base64 ───────────────────────────────────────────────────────────────────

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)))
  }
  return btoa(binary)
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64.replace(/\s/g, ''))
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n))
}

// ── compression ──────────────────────────────────────────────────────────────

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream))
  return new Uint8Array(await out.arrayBuffer())
}

const gzip = (b: Uint8Array) => pipe(b, new CompressionStream('gzip'))
const gunzip = (b: Uint8Array) => pipe(b, new DecompressionStream('gzip'))

// ── keys ─────────────────────────────────────────────────────────────────────

export async function deriveKey(
  password: string,
  salt?: string,
  iterations: number = PBKDF2_ITERATIONS
): Promise<DerivedKey> {
  if (!password) throw new Error('Password is required')
  if (iterations < PBKDF2_ITERATIONS || iterations > MAX_ITERATIONS) {
    throw new InvalidEnvelopeError(`Refusing to use ${iterations} PBKDF2 iterations`)
  }
  const saltB64 = salt ?? bytesToBase64(randomBytes(SALT_BYTES))
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  )
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: base64ToBytes(saltB64) as BufferSource, iterations },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
  return { key, salt: saltB64, iterations }
}

/** Derives the key matching an existing envelope's salt and iteration count. */
export function deriveKeyFor(password: string, env: Envelope): Promise<DerivedKey> {
  return deriveKey(password, env.kdf.salt, env.kdf.iterations)
}

// ── encrypt / decrypt ────────────────────────────────────────────────────────

const aad = (purpose: Purpose) => new TextEncoder().encode(`substrata:${purpose}:v1`)

export async function encryptBytes(dk: DerivedKey, plaintext: Uint8Array, purpose: Purpose): Promise<Envelope> {
  const iv = randomBytes(IV_BYTES)
  const compressed = await gzip(plaintext)
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource, additionalData: aad(purpose) as BufferSource },
    dk.key,
    compressed as BufferSource
  )
  return {
    format: 'substrata-encrypted',
    v: 1,
    purpose,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: dk.iterations, salt: dk.salt },
    cipher: { name: 'AES-GCM', iv: bytesToBase64(iv) },
    compression: 'gzip',
    ciphertext: bytesToBase64(new Uint8Array(ct)),
  }
}

export async function decryptBytes(dk: DerivedKey, env: Envelope, purpose: Purpose): Promise<Uint8Array> {
  assertEnvelope(env)
  if (env.purpose !== purpose) throw new InvalidEnvelopeError(`Expected a ${purpose} envelope, got ${env.purpose}`)
  if (env.kdf.salt !== dk.salt || env.kdf.iterations !== dk.iterations) throw new KeyMismatchError()
  let pt: ArrayBuffer
  try {
    pt = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: base64ToBytes(env.cipher.iv) as BufferSource,
        additionalData: aad(purpose) as BufferSource,
      },
      dk.key,
      base64ToBytes(env.ciphertext) as BufferSource
    )
  } catch {
    throw new WrongPasswordError()
  }
  const bytes = new Uint8Array(pt)
  return env.compression === 'gzip' ? gunzip(bytes) : bytes
}

export async function encryptJson(dk: DerivedKey, value: unknown, purpose: Purpose): Promise<Envelope> {
  return encryptBytes(dk, new TextEncoder().encode(JSON.stringify(value)), purpose)
}

export async function decryptJson<T = unknown>(dk: DerivedKey, env: Envelope, purpose: Purpose): Promise<T> {
  const bytes = await decryptBytes(dk, env, purpose)
  return JSON.parse(new TextDecoder().decode(bytes)) as T
}

export function assertEnvelope(v: unknown): asserts v is Envelope {
  const e = v as Envelope
  if (
    !e ||
    e.format !== 'substrata-encrypted' ||
    e.v !== 1 ||
    (e.purpose !== 'data' && e.purpose !== 'device') ||
    e.kdf?.name !== 'PBKDF2' ||
    e.kdf?.hash !== 'SHA-256' ||
    typeof e.kdf?.iterations !== 'number' ||
    typeof e.kdf?.salt !== 'string' ||
    e.cipher?.name !== 'AES-GCM' ||
    typeof e.cipher?.iv !== 'string' ||
    (e.compression !== 'gzip' && e.compression !== 'none') ||
    typeof e.ciphertext !== 'string'
  ) {
    throw new InvalidEnvelopeError('Not a Substrata encrypted file')
  }
}

export function parseEnvelope(text: string): Envelope {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new InvalidEnvelopeError('Encrypted file is not valid JSON')
  }
  assertEnvelope(parsed)
  return parsed
}
