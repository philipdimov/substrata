import type { DataFile, Tombstone } from '@/lib/types'

/**
 * State-based merge of two copies of the data file.
 *
 * - Records are matched by ID; when both sides have one, the newer `updated_at` wins
 *   (ties prefer `a`, which callers pass as the local copy).
 * - Records only on one side are kept: nothing is dropped unless a tombstone says so.
 * - A tombstone removes a record unless the record was edited after the deletion.
 *
 * The merge is commutative (up to tie-breaking), associative and idempotent, so it is
 * safe to repeat on every save retry.
 */
export function mergeData(a: DataFile, b: DataFile): DataFile {
  const tombstones = mergeTombstones(a.tombstones, b.tombstones)
  const deleted = new Map(tombstones.map((t) => [`${t.kind}:${t.id}`, t.deleted_at]))

  const logs = mergeById(a.logs, b.logs).filter((l) => !isDeleted(deleted, 'log', l.id, l.updated_at))
  const substances = mergeById(a.substances, b.substances).filter(
    (s) => !isDeleted(deleted, 'substance', s.id, s.updated_at)
  )

  return { schemaVersion: 1, substances, logs, tombstones }
}

function mergeById<T extends { id: string; updated_at: string }>(a: T[], b: T[]): T[] {
  const out = new Map<string, T>()
  for (const item of b) out.set(item.id, item)
  for (const item of a) {
    const other = out.get(item.id)
    if (!other || item.updated_at >= other.updated_at) out.set(item.id, item)
  }
  return Array.from(out.values())
}

function mergeTombstones(a: Tombstone[], b: Tombstone[]): Tombstone[] {
  const out = new Map<string, Tombstone>()
  for (const t of [...a, ...b]) {
    const key = `${t.kind}:${t.id}`
    const existing = out.get(key)
    if (!existing || t.deleted_at > existing.deleted_at) out.set(key, t)
  }
  return Array.from(out.values())
}

function isDeleted(deleted: Map<string, string>, kind: Tombstone['kind'], id: string, updatedAt: string): boolean {
  const at = deleted.get(`${kind}:${id}`)
  return at !== undefined && at >= updatedAt
}

/** Counts how many records `next` would lose compared with `prev` without a matching tombstone. Used as a safety check. */
export function countUnexplainedLosses(prev: DataFile, next: DataFile): number {
  const kept = new Set(next.logs.map((l) => l.id))
  const tomb = new Set(next.tombstones.filter((t) => t.kind === 'log').map((t) => t.id))
  return prev.logs.filter((l) => !kept.has(l.id) && !tomb.has(l.id)).length
}
