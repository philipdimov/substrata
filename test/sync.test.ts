import { describe, expect, it } from 'vitest'
import { deriveKey, encryptJson, KeyMismatchError, type DerivedKey } from '@/lib/crypto'
import { GitHubError, type RemoteFile } from '@/lib/github'
import { loadRemote, saveWithRetry, type FileStore } from '@/lib/data/sync'
import { addLog, deleteLogs } from '@/lib/data/ops'
import { createEmptyData } from '@/lib/data/schema'
import type { DataFile, LogInput } from '@/lib/types'

/** In-memory stand-in for the GitHub Contents API, with SHA-based optimistic concurrency. */
class FakeRepo implements FileStore {
  file: RemoteFile | null = null
  private n = 0
  writes = 0
  calls = 0
  /** Runs once, just before the Nth call to writeFile (1-based). */
  hookAtCall?: { n: number; fn: () => Promise<void> }
  async readFile() {
    return this.file ? { ...this.file } : null
  }
  async writeFile(text: string, sha: string | null) {
    this.calls++
    const hook = this.hookAtCall
    if (hook && hook.n === this.calls) {
      this.hookAtCall = undefined
      await hook.fn()
    }
    const current = this.file?.sha ?? null
    if (current !== sha) throw new GitHubError('conflict', 'conflict', 409)
    this.writes++
    this.file = { text, sha: `sha${++this.n}` }
    return this.file.sha
  }
}

const input = (notes: string): LogInput => ({
  substance_id: 'x', logged_at: new Date().toISOString(), dose: null, dose_unit: null, doses: null, rating: null, notes, location: null,
})

async function setup(): Promise<{ repo: FakeRepo; dk: DerivedKey; base: DataFile; sha: string }> {
  const repo = new FakeRepo()
  const dk = await deriveKey('pw')
  const base = createEmptyData()
  const { sha } = await saveWithRetry(repo, dk, base, null)
  return { repo, dk, base, sha }
}

describe('saveWithRetry', () => {
  it('writes when there is no conflict', async () => {
    const { repo, dk, base, sha } = await setup()
    const { data: local } = addLog(base, input('one'))
    const r = await saveWithRetry(repo, dk, local, sha)
    expect(r.attempts).toBe(1)
    expect((await loadRemote(repo, dk))!.data.logs.map((l) => l.notes)).toEqual(['one'])
  })

  it('merges with a concurrent save from another device instead of overwriting it', async () => {
    const { repo, dk, base, sha } = await setup()
    // Device B saves first.
    const { data: b } = addLog(base, input('from B'))
    await saveWithRetry(repo, dk, b, sha)
    // Device A still has the old SHA.
    const { data: a } = addLog(base, input('from A'))
    const r = await saveWithRetry(repo, dk, a, sha, { backoffMs: 0 })
    expect(r.attempts).toBe(2)
    const remote = (await loadRemote(repo, dk))!.data
    expect(remote.logs.map((l) => l.notes).sort()).toEqual(['from A', 'from B'])
  })

  it('carries deletions through a conflict', async () => {
    const { repo, dk, base, sha } = await setup()
    const { data: withLog, log } = addLog(base, input('to delete'))
    const { sha: sha2 } = await saveWithRetry(repo, dk, withLog, sha)
    // B adds something; A (stale) deletes the log.
    const { data: b } = addLog(withLog, input('B'))
    await saveWithRetry(repo, dk, b, sha2)
    const a = deleteLogs(withLog, [log.id])
    await saveWithRetry(repo, dk, a, sha2, { backoffMs: 0 })
    const remote = (await loadRemote(repo, dk))!.data
    expect(remote.logs.map((l) => l.notes)).toEqual(['B'])
  })

  it('retries repeatedly while others keep writing', async () => {
    const { repo, dk, base, sha } = await setup()
    let other = base
    let otherSha = sha
    const otherWrites = async () => {
      other = addLog(other, input(`other ${Math.random()}`)).data
      otherSha = (await saveWithRetry(repo, dk, other, otherSha)).sha
    }
    await otherWrites()
    const { data: mine } = addLog(base, input('mine'))
    // Our first write conflicts; just before our retry, the other device writes again.
    repo.hookAtCall = { n: repo.calls + 2, fn: otherWrites }
    const r = await saveWithRetry(repo, dk, mine, sha, { backoffMs: 0 })
    expect(r.attempts).toBe(3)
    expect((await loadRemote(repo, dk))!.data.logs).toHaveLength(3)
  })

  it('never overwrites a file encrypted with a different password', async () => {
    const repo = new FakeRepo()
    const theirs = await deriveKey('their password')
    repo.file = { text: JSON.stringify(await encryptJson(theirs, createEmptyData(), 'data')), sha: 'existing' }
    const mine = await deriveKey('wrong password')
    await expect(saveWithRetry(repo, mine, createEmptyData(), null, { backoffMs: 0 })).rejects.toBeInstanceOf(KeyMismatchError)
    expect(repo.file.sha).toBe('existing')
    expect(repo.writes).toBe(0)
  })

  it('propagates non-conflict failures without retrying', async () => {
    const repo = new FakeRepo()
    repo.writeFile = async () => {
      throw new GitHubError('network', 'offline')
    }
    await expect(saveWithRetry(repo, await deriveKey('pw'), createEmptyData(), null)).rejects.toMatchObject({ kind: 'network' })
  })
})
