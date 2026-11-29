import type { DataFile } from '@/lib/types'
import { decryptJson, encryptJson, parseEnvelope, type DerivedKey, type Envelope } from '@/lib/crypto'
import { GitHubError, type RemoteFile } from '@/lib/github'
import { parseDataFile } from './schema'
import { countUnexplainedLosses, mergeData } from './merge'

export interface FileStore {
  readFile(): Promise<RemoteFile | null>
  writeFile(text: string, sha: string | null, message?: string): Promise<string>
}

export interface RemoteState {
  data: DataFile
  sha: string
  envelope: Envelope
}

/** Reads and decrypts the remote data file. Returns null only if GitHub confirms it doesn't exist. */
export async function loadRemote(store: FileStore, dk: DerivedKey): Promise<RemoteState | null> {
  const file = await store.readFile()
  if (!file) return null
  const envelope = parseEnvelope(file.text)
  const raw = await decryptJson(dk, envelope, 'data')
  return { data: parseDataFile(raw), sha: file.sha, envelope }
}

/** Reads the remote envelope without decrypting it (to learn its salt before deriving a key). */
export async function peekRemote(store: FileStore): Promise<{ envelope: Envelope; sha: string } | null> {
  const file = await store.readFile()
  if (!file) return null
  return { envelope: parseEnvelope(file.text), sha: file.sha }
}

export interface SaveResult {
  data: DataFile
  sha: string
  attempts: number
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Writes `local` to GitHub. If another device saved first (SHA conflict), fetches the
 * remote copy, merges by ID (including deletions) and retries. Never writes a version
 * that silently drops a record present remotely.
 *
 * `knownSha` is the SHA of the remote version `local` was last merged with, or null if
 * the file does not exist yet.
 */
export async function saveWithRetry(
  store: FileStore,
  dk: DerivedKey,
  local: DataFile,
  knownSha: string | null,
  opts: { maxAttempts?: number; backoffMs?: number; readKey?: DerivedKey } = {}
): Promise<SaveResult> {
  const maxAttempts = opts.maxAttempts ?? 5
  const backoffMs = opts.backoffMs ?? 400
  // When changing password, other devices may still write with the old key.
  const readKey = opts.readKey ?? dk
  let data = local
  let sha = knownSha

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const text = JSON.stringify(await encryptJson(dk, data, 'data'))
    try {
      const newSha = await store.writeFile(text, sha)
      return { data, sha: newSha, attempts: attempt }
    } catch (err) {
      if (!(err instanceof GitHubError) || err.kind !== 'conflict' || attempt === maxAttempts) throw err
    }

    // Conflict: someone else wrote. Re-fetch, merge, retry.
    await sleep(backoffMs * attempt)
    const remote = await loadRemote(store, readKey)
    if (remote) {
      const merged = mergeData(data, remote.data)
      if (countUnexplainedLosses(remote.data, merged) > 0 || countUnexplainedLosses(data, merged) > 0) {
        throw new Error('Merge would lose entries; refusing to save.')
      }
      data = merged
      sha = remote.sha
    } else {
      sha = null
    }
  }
  throw new Error('Could not save after several attempts')
}
