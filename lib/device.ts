/**
 * What this device remembers between visits, in localStorage. Everything sensitive is
 * encrypted with a key derived from the password (purpose "device", its own salt):
 *
 *   substrata.device  → { repo, envelope(token) }
 *   substrata.pending → envelope(unsaved local copy of the data) — only while a save is outstanding
 *   substrata.prefs   → { autoLockMinutes } (not sensitive)
 */
import { assertEnvelope, decryptJson, encryptJson, type DerivedKey, type Envelope } from './crypto'
import type { RepoRef } from './github'
import type { DataFile } from './types'

const DEVICE_KEY = 'substrata.device'
const PENDING_KEY = 'substrata.pending'
const PREFS_KEY = 'substrata.prefs'

export interface DeviceRecord {
  v: 1
  repo: RepoRef
  token: Envelope
}

export interface Prefs {
  autoLockMinutes: number
}

const DEFAULT_PREFS: Prefs = { autoLockMinutes: 10 }

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function loadDevice(): DeviceRecord | null {
  const rec = read<DeviceRecord>(DEVICE_KEY)
  if (!rec || rec.v !== 1 || !rec.repo?.owner || !rec.repo?.repo) return null
  try {
    assertEnvelope(rec.token)
  } catch {
    return null
  }
  return rec
}

export async function saveDevice(dk: DerivedKey, repo: RepoRef, token: string): Promise<void> {
  const rec: DeviceRecord = { v: 1, repo, token: await encryptJson(dk, { token }, 'device') }
  localStorage.setItem(DEVICE_KEY, JSON.stringify(rec))
}

export async function decryptToken(dk: DerivedKey, rec: DeviceRecord): Promise<string> {
  const { token } = await decryptJson<{ token: string }>(dk, rec.token, 'device')
  return token
}

export async function savePending(dk: DerivedKey, data: DataFile): Promise<void> {
  localStorage.setItem(PENDING_KEY, JSON.stringify(await encryptJson(dk, data, 'device')))
}

export async function loadPending(dk: DerivedKey): Promise<DataFile | null> {
  const env = read<Envelope>(PENDING_KEY)
  if (!env) return null
  try {
    assertEnvelope(env)
    if (env.kdf.salt !== dk.salt) return null
    return await decryptJson<DataFile>(dk, env, 'device')
  } catch {
    return null
  }
}

export function hasPending(): boolean {
  return localStorage.getItem(PENDING_KEY) !== null
}

export function clearPending(): void {
  localStorage.removeItem(PENDING_KEY)
}

export function loadPrefs(): Prefs {
  return { ...DEFAULT_PREFS, ...(read<Partial<Prefs>>(PREFS_KEY) ?? {}) }
}

export function savePrefs(p: Prefs): void {
  localStorage.setItem(PREFS_KEY, JSON.stringify(p))
}

export function forgetDevice(): void {
  localStorage.removeItem(DEVICE_KEY)
  localStorage.removeItem(PENDING_KEY)
  localStorage.removeItem(PREFS_KEY)
}
